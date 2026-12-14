-- The existing read-only daily sync may request one report for a new final period only after owner opt-in.
alter table public.seo_search_private
  add column seo_auto_review boolean not null default false,
  add column seo_ai_error text;
