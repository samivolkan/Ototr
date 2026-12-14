alter table public.seo_search_private add column profiles jsonb;
revoke all on public.seo_search_private from public,anon,authenticated;
