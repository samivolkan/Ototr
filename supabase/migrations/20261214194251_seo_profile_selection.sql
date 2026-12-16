-- Same service-only ACL as the existing branch report. Optimistic revision prevents lost selections.
alter table public.seo_search_private
 add column seo_profile_map jsonb not null default '{}'::jsonb,
 add column seo_profile_revision uuid not null default gen_random_uuid();
