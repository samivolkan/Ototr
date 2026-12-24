create table public.seo_mcp_sync_state (
 id boolean primary key default true check(id),
 lease_until timestamptz, last_attempt timestamptz, last_success timestamptz,
 last_error text, payload jsonb
);
insert into public.seo_mcp_sync_state(id) values(true);
create table public.seo_mcp_changes (
 id uuid primary key default gen_random_uuid(), page text not null,
 note text not null check(length(note) between 1 and 500),
 applied_at timestamptz not null default now(), baseline jsonb,
 measured_at timestamptz, measurement jsonb
);
alter table public.seo_mcp_sync_state enable row level security;
alter table public.seo_mcp_changes enable row level security;
revoke all on public.seo_mcp_sync_state,public.seo_mcp_changes from anon,authenticated;
grant all on public.seo_mcp_sync_state,public.seo_mcp_changes to service_role;
create function public.seo_mcp_claim() returns boolean language plpgsql security definer
set search_path=public,pg_temp as $$
begin
 update public.seo_mcp_sync_state set lease_until=now()+interval '5 minutes',last_attempt=now()
 where id=true and (lease_until is null or lease_until<now());
 return found;
end $$;
create function public.seo_mcp_cron_authorized(p_secret text) returns boolean
language sql security definer set search_path=public,pg_temp as $$
 select coalesce((select decrypted_secret=p_secret from vault.decrypted_secrets
 where name='ototr_seo_mcp_cron' limit 1),false)
$$;
revoke all on function public.seo_mcp_claim(),public.seo_mcp_cron_authorized(text) from public,anon,authenticated;
grant execute on function public.seo_mcp_claim(),public.seo_mcp_cron_authorized(text) to service_role;
do $$ begin
 if not exists(select 1 from vault.secrets where name='ototr_seo_mcp_cron') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'ototr_seo_mcp_cron');
 end if;
end $$;
