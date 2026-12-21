-- Flexiq Verve withdrawals are now credited 1 minute after verification (was 5),
-- and the processor also needs the sender's user id to email them once credited.
-- Safe to run more than once.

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
         credit_at = case when _tx.method = 'Flexiq Verve' then now() + interval '1 minute' else credit_at end
   where id = _tx_id;

  return _bal;
end $$;

drop function if exists public.claim_due_flexiq_withdrawals();
create function public.claim_due_flexiq_withdrawals()
returns table (id uuid, amount numeric, currency text, flexiq_account text, sender text, user_id uuid)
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
         coalesce(p.full_name, 'Tesla Equity user'),
         c.user_id
    from claimed c left join public.profiles p on p.user_id = c.user_id;
end $$;

revoke all on function public.claim_due_flexiq_withdrawals() from public, anon, authenticated;
grant execute on function public.claim_due_flexiq_withdrawals() to service_role;
