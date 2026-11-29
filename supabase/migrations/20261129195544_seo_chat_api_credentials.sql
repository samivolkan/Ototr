create table public.seo_api_credentials (
 id text primary key check (id = 'openai'),
 encrypted_value text not null,
 updated_at timestamptz not null default now(),
 updated_by uuid not null references auth.users(id)
);
alter table public.seo_api_credentials enable row level security;
revoke all on public.seo_api_credentials from public, anon, authenticated;
grant select, insert, update, delete on public.seo_api_credentials to service_role;
comment on table public.seo_api_credentials is 'Server-only encrypted API credentials; no client read policies. Does not enable advertising reporting.';
