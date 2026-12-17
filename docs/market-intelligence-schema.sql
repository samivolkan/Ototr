-- Staging review only. No data included. Apply only after approval and role tests.
begin;
create table if not exists public.market_intelligence_snapshots (
 province text primary key,
 payload jsonb not null check (jsonb_typeof(payload)='object' and jsonb_typeof(payload->'records')='array' and jsonb_typeof(payload->'coverage')='array'),
 updated_at timestamptz not null default now()
);
alter table public.market_intelligence_snapshots enable row level security;
revoke all on public.market_intelligence_snapshots from public, anon, authenticated;
grant select, insert, update on public.market_intelligence_snapshots to service_role;
create table if not exists public.market_intelligence_quota (
 scope text primary key,
 window_start timestamptz not null,
 count integer not null check(count>=0)
);
alter table public.market_intelligence_quota enable row level security;
revoke all on public.market_intelligence_quota from public, anon, authenticated;
grant select, insert, update on public.market_intelligence_quota to service_role;
create or replace function public.market_intelligence_consume(actor_uid uuid)
returns boolean
language plpgsql
security invoker set search_path=''
as $$
declare
 t_min timestamptz:=date_trunc('minute',clock_timestamp());
 t_day timestamptz:=date_trunc('day',clock_timestamp());
 user_n integer; daily_n integer;
begin
 if actor_uid is null then return false; end if;
 -- Serialize quota consumption across callers and instances, not in browser.
 perform pg_advisory_xact_lock(73829164);
 insert into public.market_intelligence_quota as q(scope,window_start,count)
 values ('user:'||actor_uid::text,t_min,0),('global:day',t_day,0)
 on conflict(scope) do update set
 count=case when q.window_start=excluded.window_start then q.count else 0 end,
 window_start=excluded.window_start;
 select count into user_n from public.market_intelligence_quota where scope='user:'||actor_uid::text;
 select count into daily_n from public.market_intelligence_quota where scope='global:day';
 if user_n>=12 or daily_n>=500 then return false; end if;
 update public.market_intelligence_quota set count=count+1 where scope in ('user:'||actor_uid::text,'global:day');
 return true;
end $$;
revoke all on function public.market_intelligence_consume(uuid) from public,anon,authenticated;
grant execute on function public.market_intelligence_consume(uuid) to service_role;
-- Explicit, revocable module-level read grant. No user IDs are shipped with code.
create table if not exists public.market_intelligence_access (
 auth_user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default true,
 reason text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.market_intelligence_access enable row level security;
revoke all on public.market_intelligence_access from public, anon, authenticated;
grant select, insert, update, delete on public.market_intelligence_access to service_role;
commit;
