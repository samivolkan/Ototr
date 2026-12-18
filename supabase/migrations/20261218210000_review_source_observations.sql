-- Public Maps observations are evidence, never publishable API identities.
create table public.google_review_source_observations (
  id uuid primary key default gen_random_uuid(),
  connection_id text not null references public.google_business_connections(id),
  branch_id text not null,
  location_id text not null check (location_id ~ '^[0-9]+$'),
  maps_review_id text not null check (maps_review_id ~ '^[A-Za-z0-9_-]+$' and length(maps_review_id) <= 512),
  reviewer_name text not null,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '',
  source_url text not null check (source_url like 'https://www.google.com/maps/%' or source_url like 'https://maps.google.com/%'),
  observed_at timestamptz not null,
  displayed_age text not null,
  observed_reply text,
  state text not null default 'awaiting_api' check (state in ('awaiting_api','technical_review','api_linked')),
  api_review_id text,
  last_checked_at timestamptz,
  next_check_at timestamptz,
  check_count integer not null default 0 check (check_count between 0 and 4),
  owner_role text not null default 'Merkez teknik takip',
  last_result text not null,
  history jsonb not null default '[]'::jsonb,
  unique (connection_id, branch_id, location_id, maps_review_id),
  check ((state = 'api_linked') = (api_review_id is not null)),
  check (state = 'awaiting_api' or next_check_at is null)
);
alter table public.google_review_source_observations enable row level security;
revoke all on public.google_review_source_observations from anon, authenticated;
grant select, insert, update on public.google_review_source_observations to service_role;
create index google_review_observations_due on public.google_review_source_observations(connection_id,branch_id,next_check_at) where state='awaiting_api';
comment on table public.google_review_source_observations is 'Source-backed observations only. Never use maps_review_id as an API review_id or enqueue a reply from this table.';
