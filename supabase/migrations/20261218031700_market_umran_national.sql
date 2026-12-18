-- National list fragment used by the brand's own public branch page (skip=0).
-- Never fetch or use the site's Google credential endpoint or map embeds.
create or replace function public.market_parse_umran_all(html text)
returns table(source_id text,brand text,branch text,province_code integer,district_code integer,district_match text,address text,phone text,source_url text,lat double precision,lon double precision,coordinate_source text,presence text)
language sql stable security invoker set search_path='' as $$
 with cards as (select c from regexp_split_to_table(html,'<div class="swiper-slide bayiListItem position-relative"') c where c ~ '^[[:space:]]*data-cityshow='),
 p as (select substring(c from 'data-dealer-id="([0-9]+)"') dealer,
 substring(c from 'data-detail-url="(/bayilerimiz/[^"]+)"') path,
 public.market_html_text(substring(c from 'data-bayi-ad="([^"]+)"')) title,
 public.market_html_text(substring(c from 'data-districtname="([^"]*)"')) district,
 public.market_html_text(substring(c from '<span class="rs1-locationDetail">([^<]*)</span>')) addr,
 coalesce(nullif(substring(c from 'data-bayi-telefon="([^"]*)"'),''),
 nullif(substring(c from 'data-bayi-gsm="([^"]*)"'),''),'') tel from cards)
 select 'umran:'||p.dealer,'Ümran',left(p.title,200),g.code,d.code,case when d.code is null then 'unknown' else 'directory' end,left(p.addr,500),left(p.tel,100),
 'https://umranoto.com'||p.path,null::double precision,null::double precision,null::text,'listed'
 from p join public.market_geo_provinces g on split_part(p.path,'/',3)=replace(public.market_norm(g.name),' ','-')
 left join public.market_geo_districts d on d.province=g.code and public.market_norm(d.name)=public.market_norm(p.district)
 where p.dealer is not null and p.title<>'' and p.addr<>'' and p.path is not null;
$$;
revoke all on function public.market_parse_umran_all(text) from public,anon,authenticated;
grant execute on function public.market_parse_umran_all(text) to service_role;

-- Shared protected snapshot merge. A full, independently published directory is required;
-- minimum counts and no duplicate stable IDs guard accidental mass disappearance.
create or replace function public.market_ingest_full_chain(src text,cycle text,records jsonb,raw_n integer,min_n integer,min_city integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; nold integer; ncity integer; source_brand text;
begin
 perform pg_advisory_xact_lock(73829173);
 source_brand:=case src when 'umran' then 'Ümran' when 'otosec' then 'Oto Seç / Auto King' when 'dexpert' then 'D Expert' when 'rs' then 'RS Oto Ekspertiz' else null end;
 if source_brand is null or jsonb_typeof(records)<>'array' or jsonb_array_length(records)>3000 then raise exception 'Unapproved directory'; end if;
 create temporary table market_full_chain_stage on commit drop as
 select * from jsonb_to_recordset(records) as r(source_id text,brand text,branch text,province_code integer,district_code integer,district_match text,address text,phone text,source_url text,lat double precision,lon double precision,coordinate_source text,presence text);
 select count(*),count(distinct province_code) into n,ncity from pg_temp.market_full_chain_stage;
 select count(*) into nold from public.market_intelligence_branches where source_key=src and presence<>'missing';
 if n<min_n or ncity<min_city or n<>raw_n or n<>(select count(distinct source_id) from pg_temp.market_full_chain_stage) or (nold>0 and n<nold*.7) or exists(select 1 from pg_temp.market_full_chain_stage where source_id not like src||':%' or brand<>source_brand or branch is null or address is null or source_url not like 'https://%' or province_code is null or presence not in('listed','candidate') or coalesce(coordinate_source,'') ilike '%google%') then raise exception 'Directory is incomplete or invalid'; end if;
 if nold>0 then
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select src||':new:'||cycle||':'||s.source_id,'new_listing',src,s.province_code,s.district_code,s.branch,'Markanın dizininde yeni kayıt; açılış/faaliyet teyidi gerekli.'
 from pg_temp.market_full_chain_stage s left join public.market_intelligence_branches b using(source_id) where b.source_id is null on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select src||':changed:'||cycle||':'||s.source_id,'source_changed',src,s.province_code,s.district_code,s.branch,'Adres, telefon, şube adı veya kaynak durumu değişti; teyit gerekli.'
 from pg_temp.market_full_chain_stage s join public.market_intelligence_branches b using(source_id) where b.presence is distinct from s.presence or b.address is distinct from s.address or b.phone is distinct from s.phone or b.branch is distinct from s.branch on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select src||':missing:'||cycle||':'||b.source_id,'source_missing',src,b.province_code,b.district_code,b.branch,'Dizinde görünmedi; kapanış iddiası değildir.'
 from public.market_intelligence_branches b where b.source_key=src and b.presence<>'missing' and not exists(select 1 from pg_temp.market_full_chain_stage s where s.source_id=b.source_id) on conflict(event_key) do nothing;
 end if;
 insert into public.market_intelligence_branches(source_id,source_key,brand,branch,province_code,district_code,district_match,address,phone,source_url,lat,lon,coordinate_source,presence)
 select source_id,src,brand,branch,province_code,district_code,district_match,address,phone,source_url,lat,lon,coordinate_source,presence from pg_temp.market_full_chain_stage
 on conflict(source_id) do update set branch=excluded.branch,province_code=excluded.province_code,district_code=excluded.district_code,district_match=excluded.district_match,address=excluded.address,phone=excluded.phone,source_url=excluded.source_url,lat=excluded.lat,lon=excluded.lon,coordinate_source=excluded.coordinate_source,last_seen=now(),last_changed=case when market_intelligence_branches.address is distinct from excluded.address or market_intelligence_branches.phone is distinct from excluded.phone or market_intelligence_branches.presence is distinct from excluded.presence or market_intelligence_branches.branch is distinct from excluded.branch then now() else market_intelligence_branches.last_changed end,presence=excluded.presence,missing_runs=0;
 update public.market_intelligence_branches b set presence='missing',missing_runs=missing_runs+1,last_changed=case when presence<>'missing' then now() else last_changed end where b.source_key=src and not exists(select 1 from pg_temp.market_full_chain_stage s where s.source_id=b.source_id);
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values(src||':summary:'||cycle,case when nold=0 then 'baseline' else 'monthly_summary' end,src,source_brand||' kaynak kontrolü · '||cycle,format('%s dizin kaydı, %s il; faaliyet teyidi değildir.',n,ncity)) on conflict(event_key) do nothing;
 drop table pg_temp.market_full_chain_stage;
 return n;
end $$;
revoke all on function public.market_ingest_full_chain(text,text,jsonb,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.market_ingest_full_chain(text,text,jsonb,integer,integer,integer) to service_role;

create or replace function public.market_ingest_umran(html text,cycle text)
returns integer language sql security invoker set search_path='' as $$
 select public.market_ingest_full_chain('umran',cycle,coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb),regexp_count(html,'data-dealer-id='),70,20) from public.market_parse_umran_all(html) p;
$$;
revoke all on function public.market_ingest_umran(text,text) from public,anon,authenticated;
grant execute on function public.market_ingest_umran(text,text) to service_role;
