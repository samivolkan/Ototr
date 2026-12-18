-- PostgreSQL regex bounds cannot exceed 255; enforce length independently.
alter table public.google_review_source_observations
  drop constraint google_review_source_observations_maps_review_id_check,
  add constraint google_review_source_observations_maps_review_id_check
  check (maps_review_id ~ '^[A-Za-z0-9_-]+$' and length(maps_review_id) <= 512);
