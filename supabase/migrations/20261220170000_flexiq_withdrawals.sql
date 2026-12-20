-- Withdraw to a Flexiq Verve account: auto-credited about 5 minutes after the
-- user finishes the code steps. A cron job calls the process-flexiq-withdrawals
-- edge function every minute; it credits Flexiq and then settles the row here.
-- Safe to run more than once.

alter table public.transactions
  add column if not exists credit_at timestamptz,
  add column if not exists bridge_state text,
  add column if not exists bridge_attempts int not null default 0;

create index if not exists transactions_bridge_due_idx
  on public.transactions (credit_at)
  where method = 'Flexiq Verve' and bridge_state is null;

-- Private settings for the cron job (no policies: only the service role / postgres can read).
create table if not exists public.bridge_config (key text primary key, value text not null);
alter table public.bridge_config enable row level security;

-- 1. Verification: same as before, plus the 5 minute timer for Flexiq withdrawals.
create or replace function public.complete_withdrawal_verification(_tx_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  _uid uuid := auth.uid();
  _tx  public.transactions%rowtype;
  _bal numeric;
begin
  if _uid is null then raise exception 'Not authenticated'; end if;

  select * into _tx from public.transactions where id = _tx_id for update;
  if not found or _tx.user_id <> _uid or _tx.type <> 'withdrawal' then
    raise exception 'Withdrawal not found';
  end if;
  if _tx.status not in ('awaiting_code', 'cancelled') then
    raise exception 'This withdrawal is no longer awaiting verification';
  end if;
  if _tx.amount_usd is null or _tx.amount_usd <= 0 then
    raise exception 'Invalid withdrawal amount';
  end if;

  select total_balance into _bal from public.profiles where user_id = _uid for update;
  if not found then raise exception 'Profile not found'; end if;

  if not _tx.balance_debited then
    if _tx.amount_usd > _bal then raise exception 'Insufficient balance'; end if;
    perform set_config('app.balance_writer', '1', true);
    update public.profiles set total_balance = total_balance - _tx.amount_usd
     where user_id = _uid returning total_balance into _bal;
  end if;

  update public.transactions
     set status = 'pending', auth_code_verified = true, balance_debited = true,
         credit_at = case when _tx.method = 'Flexiq Verve' then now() + interval '5 minutes' else credit_at end
   where id = _tx_id;

  return _bal;
end $$;

-- 2. Stop admin/status changes racing with a credit that is in flight or done.
create or replace function public.guard_bridge_status()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('app.bridge_writer', true), '') <> '1' then
    if old.bridge_state = 'sending' then
      raise exception 'This withdrawal is being sent to Flexiq Verve right now. Try again in a minute.';
    end if;
    if old.bridge_state = 'done' and new.status <> 'approved' then
      raise exception 'This withdrawal was already credited to Flexiq Verve.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_bridge_status on public.transactions;
create trigger guard_bridge_status
  before update on public.transactions
  for each row execute function public.guard_bridge_status();

-- 3. Service role only: pick up due withdrawals (each one is claimed exactly once).
create or replace function public.claim_due_flexiq_withdrawals()
returns table (id uuid, amount numeric, currency text, flexiq_account text, sender text)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select t.id from public.transactions t
     where t.type = 'withdrawal' and t.method = 'Flexiq Verve'
       and t.status = 'pending' and t.balance_debited
       and t.bridge_state is null and t.credit_at <= now()
     order by t.credit_at
     limit 20
     for update skip locked
  ), claimed as (
    update public.transactions t set bridge_state = 'sending'
      from due where t.id = due.id
    returning t.id, t.user_id, t.amount_usd, t.bank_details
  )
  select c.id, c.amount_usd, coalesce(p.currency, 'USD'),
         c.bank_details->>'flexiq_account',
         coalesce(p.full_name, 'Tesla Equity user')
    from claimed c left join public.profiles p on p.user_id = c.user_id;
end $$;

-- 4. Service role only: settle one withdrawal after the credit attempt.
--    p_ok = true  -> approved
--    p_ok = false -> failed + refund to the Tesla balance (once)
create or replace function public.finish_flexiq_withdrawal(p_id uuid, p_ok boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare t public.transactions%rowtype;
begin
  select * into t from public.transactions where id = p_id for update;
  if not found or t.bridge_state is distinct from 'sending' then return; end if;

  perform set_config('app.bridge_writer', '1', true);
  if p_ok then
    update public.transactions set status = 'approved', bridge_state = 'done' where id = p_id;
  else
    if t.balance_debited then
      perform set_config('app.balance_writer', '1', true);
      update public.profiles set total_balance = total_balance + t.amount_usd where user_id = t.user_id;
    end if;
    update public.transactions
       set status = 'failed', balance_debited = false, bridge_state = 'failed'
     where id = p_id;
  end if;
end $$;

-- 5. Service role only: a temporary error (network etc). Try again next minute;
--    after 10 tries give up and refund.
create or replace function public.release_flexiq_withdrawal(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.transactions
     set bridge_state = null, bridge_attempts = bridge_attempts + 1
   where id = p_id and bridge_state = 'sending'
   returning bridge_attempts into n;
  if n is not null and n >= 10 then
    update public.transactions set bridge_state = 'sending' where id = p_id;
    perform public.finish_flexiq_withdrawal(p_id, false, 'too many attempts');
  end if;
end $$;

revoke all on function public.claim_due_flexiq_withdrawals() from public, anon, authenticated;
revoke all on function public.finish_flexiq_withdrawal(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.release_flexiq_withdrawal(uuid) from public, anon, authenticated;
grant execute on function public.claim_due_flexiq_withdrawals() to service_role;
grant execute on function public.finish_flexiq_withdrawal(uuid, boolean, text) to service_role;
grant execute on function public.release_flexiq_withdrawal(uuid) to service_role;
grant execute on function public.complete_withdrawal_verification(uuid) to authenticated;

-- 6. Run the processor every minute.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('process-flexiq-withdrawals')
 where exists (select 1 from cron.job where jobname = 'process-flexiq-withdrawals');

select cron.schedule('process-flexiq-withdrawals', '* * * * *', $cron$
  select net.http_post(
    url := (select value from public.bridge_config where key = 'process_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from public.bridge_config where key = 'cron_secret')),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.bridge_config where key = 'process_url')
    and exists (select 1 from public.transactions
                 where method = 'Flexiq Verve' and status = 'pending' and bridge_state is null and credit_at <= now());
$cron$);
