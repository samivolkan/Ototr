create table app_private.nilufer_review_reporting (
  singleton boolean primary key default true check (singleton),
  account_id text not null,
  location_id text not null check (location_id = '13476693615171033693'),
  captured_at timestamptz not null,
  total integer not null check (total >= 0),
  rows jsonb not null check (jsonb_typeof(rows) = 'array')
);
alter table app_private.nilufer_review_reporting enable row level security;
revoke all on app_private.nilufer_review_reporting from public, anon, authenticated;

create function public.capture_nilufer_review_reporting(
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
    where coalesce(r->>'id','') !~ '^[A-Za-z0-9_-]{1,512}$'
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
revoke all on function public.capture_nilufer_review_reporting(text,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.capture_nilufer_review_reporting(text,text,jsonb,integer) to service_role;

create or replace function app_private.reporter_review_metrics(a date,b date)
returns jsonb language sql stable security definer set search_path='' as $$
 with branches as (
   select id,name,region,last_sync_at from public.google_review_branch_registry
   where active and mode='live' and google_verified_at is not null and id<>'branch-google-nilufer'
   union all
   select 'branch-google-nilufer','OTOTR Bursa Nilüfer Şube','Marmara',captured_at
   from app_private.nilufer_review_reporting
 ), reviews as (
   select branch_id,review_date dt,rating,coalesce(reply,'')<>'' replied
   from public.google_reviews where branch_id<>'branch-google-nilufer'
   union all
   select 'branch-google-nilufer',(r->>'date')::timestamptz,(r->>'rating')::integer,(r->>'replied')::boolean
   from app_private.nilufer_review_reporting s cross join lateral jsonb_array_elements(s.rows) r
 ), metrics as (
   select b1.id,b1.name,b1.region,b1.last_sync_at,count(g.dt) n,avg(g.rating) rating,
     count(g.dt) filter(where not g.replied) unanswered,
     count(g.dt) filter(where g.replied) answered,
     count(g.dt) filter(where g.rating>=4) positive,
     count(g.dt) filter(where g.rating<=2) negative
   from branches b1 left join reviews g on g.branch_id=b1.id
     and g.dt>=a::timestamp at time zone 'Europe/Istanbul'
     and g.dt<b::timestamp at time zone 'Europe/Istanbul'
   group by b1.id,b1.name,b1.region,b1.last_sync_at
 ) select coalesce(jsonb_agg(jsonb_build_object('branch',id,'label',name,'region',region,
   'fresh',last_sync_at>now()-interval '24 hours','updated_at',last_sync_at,
   'values',jsonb_build_object('reviews_1',n,'reviews_2',rating,'reviews_3',unanswered,
   'reviews_5',case when n>0 then round(answered*100.0/n,2) else null end,
   'reviews_6',positive,'reviews_7',negative))), '[]'::jsonb) from metrics;
$$;
revoke all on function app_private.reporter_review_metrics(date,date) from public,anon,authenticated;
