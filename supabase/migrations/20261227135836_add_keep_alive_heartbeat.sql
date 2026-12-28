create table if not exists public.keep_alive (
  id smallint primary key default 1 check (id = 1),
  last_ping timestamptz not null default now(),
  pings bigint not null default 0
);
alter table public.keep_alive enable row level security;
revoke all on public.keep_alive from anon, authenticated;

create or replace function public.keep_alive()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  insert into public.keep_alive as k (id, last_ping, pings)
  values (1, now(), 1)
  on conflict (id) do update set last_ping = now(), pings = k.pings + 1
  returning k.last_ping;
$$;

revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon;
