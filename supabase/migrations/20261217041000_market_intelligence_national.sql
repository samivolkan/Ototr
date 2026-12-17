-- National market intelligence: additive, isolated, service-only. No credentials, Google content or personal data.
create table if not exists public.market_geo_provinces (
 code integer primary key check(code between 1 and 81), name text unique not null, region text not null,
 population bigint not null check(population>=0), area numeric, lat double precision, lon double precision,
 districts integer not null, gdp_per_capita_try numeric, growth numeric
);
create table if not exists public.market_geo_districts (
 code integer primary key, province integer not null references public.market_geo_provinces(code), name text not null,
 population bigint not null check(population>=0), area numeric, lat double precision, lon double precision, unique(province,name)
);
create table if not exists public.market_intelligence_metrics (
 province_code integer primary key references public.market_geo_provinces(code),
 vehicle_count bigint check(vehicle_count>=0), car_count bigint check(car_count>=0), park_period text,
 transfer_count bigint check(transfer_count>=0), car_transfers bigint check(car_transfers>=0), transfer_period text,
 park_source text, transfer_source text, updated_at timestamptz not null default now()
);
create table if not exists public.market_intelligence_branches (
 source_id text primary key, source_key text not null, brand text not null, branch text not null,
 province_code integer references public.market_geo_provinces(code), district_code integer references public.market_geo_districts(code),
 district_match text not null default 'unknown', address text not null default '', phone text not null default '',
 source_url text not null, lat double precision, lon double precision, coordinate_source text,
 presence text not null default 'listed' check(presence in ('listed','candidate','missing')),
 first_seen timestamptz not null default now(), last_seen timestamptz not null default now(),
 last_changed timestamptz not null default now(), missing_runs integer not null default 0,
 constraint market_no_google_coordinates check(coordinate_source is null or coordinate_source not ilike '%google%')
);
create index if not exists market_branch_province_idx on public.market_intelligence_branches(province_code,district_code);
create table if not exists public.market_intelligence_source_runs (
 id bigint generated always as identity primary key, source_key text not null, request_id bigint unique,
 source_url text not null, period text not null, started_at timestamptz not null default now(),
 finished_at timestamptz, state text not null default 'queued' check(state in ('queued','success','failed')),
 row_count integer, note text, unique(source_key,period)
);
create table if not exists public.market_intelligence_alerts (
 id bigint generated always as identity primary key, event_key text unique not null, event_type text not null,
 source_key text not null, province_code integer, district_code integer, title text not null, detail text not null,
 recipients text[] not null default array['FRA-03','CEO','GENERAL_MANAGER'],
 created_at timestamptz not null default now(), status text not null default 'review' check(status in ('review','acknowledged'))
);
create table if not exists public.market_intelligence_assessments (
 id uuid primary key default gen_random_uuid(), actor_uid uuid not null references auth.users(id),
 province_code integer not null references public.market_geo_provinces(code), district_code integer references public.market_geo_districts(code),
 assessment jsonb not null check(jsonb_typeof(assessment)='object'), created_at timestamptz not null default now()
);
-- Site/notary layer is explicitly first-party or open-source, not Google data; notary directory to be verified.
create table if not exists public.market_intelligence_points (
 id uuid primary key default gen_random_uuid(), actor_uid uuid not null references auth.users(id), province_code integer not null references public.market_geo_provinces(code),
 district_code integer references public.market_geo_districts(code), kind text not null check(kind in ('notary','gallery','candidate_site','industrial','other')),
 label text not null, address text, lat double precision, lon double precision, source_url text, source_note text,
 created_at timestamptz not null default now(), active boolean not null default true,
 check(lat is null or lat between -90 and 90),check(lon is null or lon between -180 and 180)
);
alter table public.market_intelligence_access add column if not exists can_plan boolean not null default false;
do $$ declare t text; begin
 foreach t in array array['market_geo_provinces','market_geo_districts','market_intelligence_metrics','market_intelligence_branches','market_intelligence_source_runs','market_intelligence_alerts','market_intelligence_assessments','market_intelligence_points'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select, insert, update, delete on public.%I to service_role',t);
 end loop;
end $$;
grant usage,select on sequence public.market_intelligence_source_runs_id_seq,public.market_intelligence_alerts_id_seq to service_role;
create or replace function public.market_norm(x text) returns text language sql immutable strict set search_path='' as $$
 select trim(regexp_replace(lower(translate(x,'ÇĞİÖŞÜçğıöşü','CGIOSUcgiosu')),'[^a-z0-9]+',' ','g'));
$$;
revoke all on function public.market_norm(text) from public,anon,authenticated;
grant execute on function public.market_norm(text) to service_role;
-- Derive Pilot Garage city mapping from explicit branch name groups, NOT site-internal numeric IDs.
create or replace function public.market_parse_pilot(html text)
returns table(source_id text,brand text,branch text,province_code integer,district_code integer,district_match text,address text,phone text,source_url text)
language sql stable security invoker set search_path='' as $$
 with cards as (
  select part from regexp_split_to_table(html,'<div class="dealer" ') part where part like 'data-city=%'
 ), parsed as (
  select substring(part from '^data-city="([0-9]+)"') as city,
   substring(part from '<a href="(https://pilotgarage.com/tr/bayiler/[^"]+)" class="title">') as url,
   replace(replace(substring(part from 'class="title">([^<]+)</a>'),'&amp;','&'),'&nbsp;',' ') as title,
   replace(replace(substring(part from '<p class="address">([^<]+)</p>'),'&amp;','&'),'&nbsp;',' ') as addr,
   substring(part from 'href="tel:([^"]+)"') as tel from cards
 ), votes as (
  select x.city,p.code,count(*) n from parsed x join public.market_geo_provinces p on public.market_norm(x.title)=public.market_norm(p.name) or public.market_norm(x.title) like public.market_norm(p.name)||' %' group by x.city,p.code
 ), citymap as (
  select distinct on(city) city,code from votes order by city,n desc,code
 )
 select 'pilot:'||split_part(x.url,'/tr/bayiler/',2),'Pilot Garage',left(x.title,200),p.code,dx.code,
  case when dx.code is null then 'unknown' when dx.rank=1 then 'address' else 'branch_name' end,
  left(coalesce(x.addr,''),1000),left(coalesce(x.tel,''),100),x.url
 from parsed x join citymap m on m.city=x.city join public.market_geo_provinces p on p.code=m.code
 left join lateral (
  select d.code,case when position(' '||public.market_norm(d.name)||' '||public.market_norm(p.name)||' ' in ' '||public.market_norm(x.addr)||' ')>0 then 1 else 2 end rank
  from public.market_geo_districts d where d.province=p.code and
  (position(' '||public.market_norm(d.name)||' '||public.market_norm(p.name)||' ' in ' '||public.market_norm(x.addr)||' ')>0
   or position(' '||public.market_norm(d.name)||' ' in ' '||public.market_norm(x.title)||' ')>0)
  order by rank,length(d.name) desc,d.code limit 1
 ) dx on true where x.url is not null and x.title is not null;
$$;
revoke all on function public.market_parse_pilot(text) from public,anon,authenticated;
grant execute on function public.market_parse_pilot(text) to service_role;

-- A source disappearance is a review signal, never a confirmed closure. Bad/partial fetches never overwrite previous records.
create or replace function public.market_ingest_pilot(html text, cycle text)
returns integer language plpgsql security invoker set search_path='' as $$
 declare n integer; raw_n integer; old_n integer; city_n integer; changed_n integer; new_n integer; missing_n integer;
 begin
 perform pg_advisory_xact_lock(73829165);
 select count(*),count(distinct province_code) into n,city_n from public.market_parse_pilot(html);
 select count(*) into raw_n from regexp_matches(html,'<div class="dealer" data-city=', 'g');
 select count(*) into old_n from public.market_intelligence_branches where source_key='pilot' and presence='listed';
 if n<50 or n<>raw_n or n<>(select count(distinct source_id) from public.market_parse_pilot(html)) or city_n<40 or (old_n>0 and n<old_n*0.7) then
  raise exception 'Pilot source incomplete (% rows, % mapped cities; raw %)',n,city_n,raw_n;
 end if;
 create temporary table market_pilot_stage on commit drop as select * from public.market_parse_pilot(html);
 select count(*) into new_n from pg_temp.market_pilot_stage s left join public.market_intelligence_branches b using(source_id) where b.source_id is null;
 select count(*) into missing_n from public.market_intelligence_branches b where b.source_key='pilot' and b.presence='listed' and not exists(select 1 from pg_temp.market_pilot_stage s where s.source_id=b.source_id);
 select count(*) into changed_n from pg_temp.market_pilot_stage s join public.market_intelligence_branches b using(source_id) where b.address is distinct from s.address or b.phone is distinct from s.phone or b.presence='missing';
 if old_n>0 then
  insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
  select 'pilot:new:'||cycle||':'||s.source_id,'new_listing','pilot',s.province_code,s.district_code,s.branch,'Resmî marka dizininde yeni listelenen nokta; açılış/faaliyet saha veya Google canlı kontrolüyle teyit edilmeli.'
  from pg_temp.market_pilot_stage s left join public.market_intelligence_branches b using(source_id) where b.source_id is null on conflict(event_key) do nothing;
  insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
  select 'pilot:missing:'||cycle||':'||b.source_id,'source_missing','pilot',b.province_code,b.district_code,b.branch,'Önceki dizin kaydı bu ay bulunamadı. Kapanış/taşınma iddiası değildir; teyit gerekli.'
  from public.market_intelligence_branches b where b.source_key='pilot' and b.presence='listed' and not exists(select 1 from pg_temp.market_pilot_stage s where s.source_id=b.source_id) on conflict(event_key) do nothing;
  insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
  select 'pilot:changed:'||cycle||':'||s.source_id,'source_changed','pilot',s.province_code,s.district_code,s.branch,'Adres/telefon veya kaynak görünürlüğünde değişiklik. Fiziksel şube kimliğini kontrol edin.'
  from pg_temp.market_pilot_stage s join public.market_intelligence_branches b using(source_id) where b.address is distinct from s.address or b.phone is distinct from s.phone or b.presence='missing' on conflict(event_key) do nothing;
 end if;
 insert into public.market_intelligence_branches(source_id,source_key,brand,branch,province_code,district_code,district_match,address,phone,source_url,presence)
 select source_id,'pilot',brand,branch,province_code,district_code,district_match,address,phone,source_url,'listed' from pg_temp.market_pilot_stage
 on conflict(source_id) do update set branch=excluded.branch,province_code=excluded.province_code,district_code=excluded.district_code,district_match=excluded.district_match,address=excluded.address,phone=excluded.phone,
 source_url=excluded.source_url,last_seen=now(),last_changed=case when market_intelligence_branches.address is distinct from excluded.address or market_intelligence_branches.phone is distinct from excluded.phone or market_intelligence_branches.presence='missing' then now() else market_intelligence_branches.last_changed end,
 presence='listed',missing_runs=0;
 update public.market_intelligence_branches b set presence='missing',missing_runs=missing_runs+1,last_changed=case when presence='listed' then now() else last_changed end where b.source_key='pilot' and not exists(select 1 from pg_temp.market_pilot_stage s where s.source_id=b.source_id);
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail)
 values('pilot:summary:'||cycle,case when old_n=0 then 'baseline' else 'monthly_summary' end,'pilot','Pilot Garage kaynak kontrolü · '||cycle,
 format('%s kaynak kaydı, %s il. Yeni kaynak kaydı: %s; kaynakta kaybolan: %s; değişen: %s. İlk tarama açılış sayılmaz.',n,city_n,case when old_n=0 then 0 else new_n end,missing_n,changed_n)) on conflict(event_key) do nothing;
 return n;
 end $$;
revoke all on function public.market_ingest_pilot(text,text) from public,anon,authenticated;
grant execute on function public.market_ingest_pilot(text,text) to service_role;

create or replace function public.market_ingest_park(vehicles jsonb,cars jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
 declare n integer; vp text; cp text;
 begin
 if jsonb_typeof(vehicles#>'{data,series}') is distinct from 'array' or jsonb_typeof(cars#>'{data,series}') is distinct from 'array' then raise exception 'Park source schema invalid'; end if;
 vp:=vehicles#>>'{data,periods,0}';cp:=cars#>>'{data,periods,0}';
 if vp is null or vp!~'^[0-9]{4}-(0[1-9]|1[0-2])$' or vp is distinct from cp then raise exception 'Park period mismatch'; end if;
 create temporary table market_park_stage(code integer primary key,vehicle_count bigint,car_count bigint) on commit drop;
 insert into pg_temp.market_park_stage
 select p.code,(v#>>'{points,0,value}')::bigint,(c#>>'{points,0,value}')::bigint
 from jsonb_array_elements(vehicles#>'{data,series}') v join jsonb_array_elements(cars#>'{data,series}') c on v#>>'{geography,code}'=c#>>'{geography,code}'
 join public.market_geo_provinces p on p.code=(v#>>'{geography,code}')::integer
 where v#>>'{points,0,status}'='ok' and c#>>'{points,0,status}'='ok' and v#>>'{points,0,period}'=vp and c#>>'{points,0,period}'=vp
 and (v#>>'{points,0,value}')::bigint>0 and (c#>>'{points,0,value}')::bigint>0 and (c#>>'{points,0,value}')::bigint<=(v#>>'{points,0,value}')::bigint;
 select count(*) into n from pg_temp.market_park_stage; if n<>81 then raise exception 'Expected 81 provinces, got %', n; end if;
 insert into public.market_intelligence_metrics(province_code,vehicle_count,car_count,park_period,park_source)
 select code,vehicle_count,car_count,vp,'TÜİK Motorlu Kara Taşıtları / Veri Atlası (CC BY 4.0)' from pg_temp.market_park_stage
 on conflict(province_code) do update set vehicle_count=excluded.vehicle_count,car_count=excluded.car_count,park_period=excluded.park_period,park_source=excluded.park_source,updated_at=now() where market_intelligence_metrics.park_period is null or excluded.park_period>=market_intelligence_metrics.park_period;
 return n;
 end $$;
revoke all on function public.market_ingest_park(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.market_ingest_park(jsonb,jsonb) to service_role;

-- Monthly job dispatches three small, public-source reads; no Google prefetch, no secret or raw content logged.
create or replace function public.market_monthly_dispatch()
returns integer language plpgsql security invoker set search_path='' as $$
 declare cycle text:=to_char(now() at time zone 'Europe/Istanbul','YYYY-MM'); src record; n integer:=0; req bigint;
 begin
 perform pg_advisory_xact_lock(73829166);
 for src in select * from (values
 ('park_vehicles','https://veriatlasi.com/data/v1/indicators/arac-sayisi/provinces.json','application/json'),
 ('park_cars','https://veriatlasi.com/data/v1/indicators/otomobil-sayisi/provinces.json','application/json'),
 ('pilot','https://pilotgarage.com/tr/bayiler','text/html')) v(source_key,url,accept)
 loop
 if not exists(select 1 from public.market_intelligence_source_runs r where r.source_key=src.source_key and r.period=cycle) then
  select net.http_get(url:=src.url,headers:=jsonb_build_object('Accept',src.accept,'User-Agent','OtoTR-Market-Intelligence/1.0'),timeout_milliseconds:=30000) into req;
  insert into public.market_intelligence_source_runs(source_key,request_id,source_url,period) values(src.source_key,req,src.url,cycle);
  n:=n+1;
 end if;
 end loop;
 return n;
 end $$;
revoke all on function public.market_monthly_dispatch() from public,anon,authenticated;
grant execute on function public.market_monthly_dispatch() to service_role;

create or replace function public.market_monthly_collect()
returns integer language plpgsql security invoker set search_path='' as $$
 declare rr record; vr record; cr record; result_n integer; handled integer:=0; cycle text:=to_char(now() at time zone 'Europe/Istanbul','YYYY-MM');
 begin
 perform pg_advisory_xact_lock(73829166);
 select r.id,r.period,h.status_code,h.content into rr from public.market_intelligence_source_runs r left join net._http_response h on h.id=r.request_id where r.source_key='pilot' and r.state='queued' and r.period=cycle;
 if rr.id is not null then
  begin
   if rr.status_code is distinct from 200 then raise exception 'HTTP source unavailable'; end if;
   result_n:=public.market_ingest_pilot(rr.content,rr.period);
   update public.market_intelligence_source_runs set state='success',finished_at=now(),row_count=result_n where id=rr.id;
  exception when others then
   update public.market_intelligence_source_runs set state='failed',finished_at=now(),note='Kaynak erişimi/biçimi/kapsamı doğrulanmadı; önceki kayıtlar korundu.' where id=rr.id;
   insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('pilot:failed:'||cycle,'source_error','pilot','Pilot Garage güncellemesi tamamlanamadı','Kaynak erişimi veya şema kontrolü başarısız. Önceki envanter korunuyor. FRA-03 kaynağı kontrol etsin.') on conflict(event_key) do nothing;
  end; handled:=handled+1;
 end if;
 select r.id,h.status_code,h.content into vr from public.market_intelligence_source_runs r left join net._http_response h on h.id=r.request_id where r.source_key='park_vehicles' and r.state='queued' and r.period=cycle;
 select r.id,h.status_code,h.content into cr from public.market_intelligence_source_runs r left join net._http_response h on h.id=r.request_id where r.source_key='park_cars' and r.state='queued' and r.period=cycle;
 if vr.id is not null and cr.id is not null then
  begin
   if vr.status_code is distinct from 200 or cr.status_code is distinct from 200 then raise exception 'Park source unavailable'; end if;
   result_n:=public.market_ingest_park(vr.content::jsonb,cr.content::jsonb);
   update public.market_intelligence_source_runs set state='success',finished_at=now(),row_count=result_n where id in (vr.id,cr.id);
   insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('park:summary:'||cycle,'monthly_summary','park','Araç parkı güncellendi · '||cycle,'81 ilin toplam motorlu taşıt ve otomobil sayıları dönem uyumu kontrol edilerek işlendi. İlçe araç sayısı üretilmedi.') on conflict(event_key) do nothing;
  exception when others then
   update public.market_intelligence_source_runs set state='failed',finished_at=now(),note='Kaynak erişimi veya dönem/kapsam kontrolü başarısız; önceki veriler korundu.' where id in(vr.id,cr.id);
   insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('park:failed:'||cycle,'source_error','park','Araç parkı güncellemesi tamamlanamadı','Kaynağı kontrol edin; önceki dönem korunmuştur.') on conflict(event_key) do nothing;
  end; handled:=handled+2;
 end if;
 return handled;
 end $$;
revoke all on function public.market_monthly_collect() from public,anon,authenticated;
grant execute on function public.market_monthly_collect() to service_role;
