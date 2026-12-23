create or replace function public.capture_nilufer_review_reporting(
  p_account text, p_location text, p_rows jsonb, p_total integer
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_account !~ '^[0-9]+$' or p_account is null
     or p_location is distinct from '13476693615171033693'
     or p_total is null or p_total < 0 or p_total > 20000
     or jsonb_typeof(p_rows) is distinct from 'array'
     or jsonb_array_length(p_rows) <> p_total then
    raise exception 'Google kaynak doğrulaması başarısız';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_rows) r
    where (length(coalesce(r->>'id','')) not between 1 and 512 or coalesce(r->>'id','') !~ '^[A-Za-z0-9_-]+$')
       or coalesce(r->>'rating','') !~ '^[1-5]$'
       or jsonb_typeof(r->'replied') is distinct from 'boolean'
       or coalesce(r->>'date','') !~ '^\d{4}-\d{2}-\d{2}T'
  ) or (select count(distinct r->>'id') from jsonb_array_elements(p_rows) r) <> p_total then
    raise exception 'Google yorum alanları doğrulanamadı';
  end if;
  -- Cast dates before replacing the previous complete snapshot.
  perform (r->>'date')::timestamptz from jsonb_array_elements(p_rows) r;
  insert into app_private.nilufer_review_reporting(singleton,account_id,location_id,captured_at,total,rows)
  values(true,p_account,p_location,clock_timestamp(),p_total,p_rows)
  on conflict(singleton) do update set account_id=excluded.account_id,
    location_id=excluded.location_id,captured_at=excluded.captured_at,total=excluded.total,rows=excluded.rows;
end $$;
