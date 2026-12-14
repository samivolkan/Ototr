-- Only the authenticated SEO edge handler may read or change these records.
create table public.seo_branch_links (
 id uuid primary key default gen_random_uuid(),
 label text not null check(char_length(label) between 2 and 80),
 url text unique not null check(url like 'https://%' and char_length(url)<=500),
 property text not null,
 source_version uuid not null default gen_random_uuid(),
 snapshot jsonb, last_error text,
 updated_at timestamptz not null default now()
);
alter table public.seo_branch_links enable row level security;
revoke all on public.seo_branch_links from public, anon, authenticated;
grant select,insert,update,delete on public.seo_branch_links to service_role;
create table public.seo_work_items (
 fingerprint text primary key check(char_length(fingerprint) between 3 and 720),
 stage text not null check(stage in ('open','doing','review','done')),
 updated_at timestamptz not null default now()
);
alter table public.seo_work_items enable row level security;
revoke all on public.seo_work_items from public, anon, authenticated;
grant select,insert,update on public.seo_work_items to service_role;
alter table public.seo_search_private add column seo_ai_attempt timestamptz,
 add column seo_ai_note jsonb;

