-- Verified Google owner UI links do not grant API publication permission.
alter table public.google_review_source_observations
  add column google_reply_url text,
  add column reply_access_checked_at timestamptz,
  add constraint source_observation_reply_access_pair check ((google_reply_url is null) = (reply_access_checked_at is null)),
  add constraint source_observation_google_reply_url check (google_reply_url is null or google_reply_url like 'https://www.google.com/local/business/' || location_id || '/customers/reviews/reply?p=%');
