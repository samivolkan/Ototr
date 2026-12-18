-- Public directory facts only. City pages are acquired in small scheduled batches.
create or replace function public.market_html_text(v text) returns text language plpgsql immutable security invoker set search_path='' as $$
declare s text:=coalesce(v,''); m text[]; cp integer;
begin
 for m in select regexp_matches(s,'&#x([0-9A-Fa-f]{1,6});','g') loop
  cp:=('x'||lpad(m[1],8,'0'))::bit(32)::int;
  if cp>0 and cp<=1114111 and cp not between 55296 and 57343 then s:=replace(s,'&#x'||m[1]||';',chr(cp)); end if;
 end loop;
 for m in select regexp_matches(s,'&#([0-9]{1,7});','g') loop
  cp:=m[1]::int;
  if cp>0 and cp<=1114111 and cp not between 55296 and 57343 then s:=replace(s,'&#'||m[1]||';',chr(cp)); end if;
 end loop;
 return trim(replace(replace(replace(replace(replace(s,'&amp;','&'),'&nbsp;',' '),'&quot;','"'),'&apos;',chr(39)),'&#39;',chr(39)));
end $$;
revoke all on function public.market_html_text(text) from public,anon,authenticated;
grant execute on function public.market_html_text(text) to service_role;

create or replace function public.market_parse_umran(html text,p_code integer)
returns table(source_id text,brand text,branch text,province_code integer,district_code integer,district_match text,address text,phone text,source_url text,presence text)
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
 'https://umranoto.com'||p.path,'listed'
 from p join public.market_geo_provinces g on g.code=p_code and split_part(p.path,'/',3)=replace(public.market_norm(g.name),' ','-')
 left join public.market_geo_districts d on d.province=g.code and public.market_norm(d.name)=public.market_norm(p.district)
 where p.dealer is not null and p.title<>'' and p.addr<>'' and p.path is not null;
$$;
revoke all on function public.market_parse_umran(text,integer) from public,anon,authenticated;
grant execute on function public.market_parse_umran(text,integer) to service_role;

create or replace function public.market_ingest_umran_city(html text,cycle text,p_code integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; raw_n integer; nold integer; pname text; slug text;
begin
 perform pg_advisory_xact_lock(73829170);
 select name,replace(public.market_norm(name),' ','-') into pname,slug from public.market_geo_provinces where code=p_code;
 if pname is null or position('rel="canonical" href="https://umranoto.com/bayilerimiz/'||slug||'"' in html)=0 or position('id="bayiListesi"' in html)=0 or position('data-deferred' in html)>0 then raise exception 'Wrong or deferred province directory'; end if;
 create temporary table market_umran_stage on commit drop as select * from public.market_parse_umran(html,p_code);
 select count(*) into n from pg_temp.market_umran_stage;
 raw_n:=regexp_count(html,'data-dealer-id=');
 select count(*) into nold from public.market_intelligence_branches where source_key='umran' and province_code=p_code and presence<>'missing';
 if n<>raw_n or n<>(select count(distinct source_id) from pg_temp.market_umran_stage) or (nold>0 and n<nold*.7) or (n=0 and html not ilike '%bayi bulunamadı%' and html not ilike '%bayimiz bulunmamaktadır%' and html not ilike '%bayi bulunmamaktadır%' and html not ilike '%henüz bayi%') then raise exception 'Incomplete or unconfirmed empty city directory'; end if;
 if nold>0 then
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'umran:new:'||cycle||':'||s.source_id,'new_listing','umran',s.province_code,s.district_code,s.branch,'Markanın il dizininde yeni kayıt; saha teyidi gerekli.'
 from pg_temp.market_umran_stage s left join public.market_intelligence_branches b using(source_id) where b.source_id is null on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'umran:changed:'||cycle||':'||s.source_id,'source_changed','umran',s.province_code,s.district_code,s.branch,'Adres/telefon veya kaynak durumu değişti.'
 from pg_temp.market_umran_stage s join public.market_intelligence_branches b using(source_id) where b.presence is distinct from s.presence or b.address is distinct from s.address or b.phone is distinct from s.phone or b.branch is distinct from s.branch on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'umran:missing:'||cycle||':'||b.source_id,'source_missing','umran',b.province_code,b.district_code,b.branch,'İl dizininde bulunamadı; kapanış değildir.'
 from public.market_intelligence_branches b where b.source_key='umran' and b.province_code=p_code and b.presence<>'missing' and not exists(select 1 from pg_temp.market_umran_stage s where s.source_id=b.source_id) on conflict(event_key) do nothing;
 end if;
 insert into public.market_intelligence_branches(source_id,source_key,brand,branch,province_code,district_code,district_match,address,phone,source_url,presence)
 select source_id,'umran',brand,branch,province_code,district_code,district_match,address,phone,source_url,presence from pg_temp.market_umran_stage
 on conflict(source_id) do update set branch=excluded.branch,province_code=excluded.province_code,district_code=excluded.district_code,district_match=excluded.district_match,address=excluded.address,phone=excluded.phone,source_url=excluded.source_url,last_seen=now(),last_changed=case when market_intelligence_branches.address is distinct from excluded.address or market_intelligence_branches.phone is distinct from excluded.phone or market_intelligence_branches.presence is distinct from excluded.presence then now() else market_intelligence_branches.last_changed end,presence=excluded.presence,missing_runs=0;
 update public.market_intelligence_branches b set presence='missing',missing_runs=missing_runs+1,last_changed=case when presence<>'missing' then now() else last_changed end where b.source_key='umran' and b.province_code=p_code and not exists(select 1 from pg_temp.market_umran_stage s where s.source_id=b.source_id);
 -- Different city requests may be collected in one transaction.
 drop table pg_temp.market_umran_stage;
 return n;
end $$;
revoke all on function public.market_ingest_umran_city(text,text,integer) from public,anon,authenticated;
grant execute on function public.market_ingest_umran_city(text,text,integer) to service_role;

-- Reference points are separate from human-entered points; no agent/person identity is fabricated.
create table if not exists public.market_intelligence_reference_points(
 source_id text primary key,source_key text not null,province_code integer not null references public.market_geo_provinces(code),
 district_code integer references public.market_geo_districts(code),kind text not null check(kind in ('notary','gallery')),
 label text not null,address text not null default '',phone text not null default '',lat double precision,lon double precision,
 source_url text not null,source_note text not null,source_date date,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),active boolean not null default true,
 check(lat is null or (lat between 35 and 43 and lon between 25 and 45))
);
alter table public.market_intelligence_reference_points enable row level security;
revoke all on public.market_intelligence_reference_points from public,anon,authenticated;
grant select,insert,update on public.market_intelligence_reference_points to service_role;
create index if not exists market_reference_province on public.market_intelligence_reference_points(province_code,district_code,kind);
create or replace function public.market_parse_bursa_notary(html text)
returns table(source_id text,province_code integer,district_code integer,label text,address text,phone text,source_url text)
language sql stable security invoker set search_path='' as $$
 with cards as (select split_part(c,'</article>',1) c from regexp_split_to_table(html,'<article class="lawyer-card position-relative">') c where c like '%class="lawyer-title"%'),
 p as (select substring(c from 'class="btn-view-profile" href="(/noter/[^"]+)"') path,
 public.market_html_text(substring(c from '<h3 class="lawyer-title">([^<]+)</h3>')) title,
 public.market_html_text(substring(c from '<span class="nb-adr"><i[^>]*></i>([^<]+)</span>')) addr,
 public.market_html_text(substring(c from '<span class="nb-tel"><i[^>]*></i>([^<]+)</span>')) tel,
 public.market_html_text(substring(c from '<i class="fas fa-map-pin"[^>]*></i>([^<]+)</span>')) district from cards)
 select 'noterburada:'||p.path,16,d.code,left(p.title,160),left(p.addr,500),left(p.tel,50),'https://noterburada.com.tr'||p.path
 from p left join public.market_geo_districts d on d.province=16 and public.market_norm(d.name)=public.market_norm(p.district)
 where p.path is not null and p.title<>'' and p.addr<>'';
$$;
revoke all on function public.market_parse_bursa_notary(text) from public,anon,authenticated;
grant execute on function public.market_parse_bursa_notary(text) to service_role;

create or replace function public.market_ingest_bursa_notary(html text,cycle text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; expected integer; dsource date;
begin
 perform pg_advisory_xact_lock(73829171);
 select notary_count,notary_source_date into expected,dsource from public.market_intelligence_metrics where province_code=16;
 create temporary table market_notary_bursa_stage on commit drop as select * from public.market_parse_bursa_notary(html);
 select count(*) into n from pg_temp.market_notary_bursa_stage;
 if expected is null or n<>expected or n<>regexp_count(html,'<article class="lawyer-card position-relative">') or n<>(select count(distinct source_id) from pg_temp.market_notary_bursa_stage) then raise exception 'Bursa notary directory count mismatch'; end if;
 insert into public.market_intelligence_reference_points(source_id,source_key,province_code,district_code,kind,label,address,phone,source_url,source_note,source_date)
 select source_id,'notary_bursa',province_code,district_code,'notary',label,address,phone,source_url,'Bağımsız NoterBurada rehberi; TNB karşılaştırması kaynak beyanı. Konum doğrulanmadı.',dsource from pg_temp.market_notary_bursa_stage
 on conflict(source_id) do update set district_code=excluded.district_code,label=excluded.label,address=excluded.address,phone=excluded.phone,source_url=excluded.source_url,source_date=excluded.source_date,updated_at=now(),active=true;
 update public.market_intelligence_reference_points b set active=false,updated_at=now() where b.source_key='notary_bursa' and active and not exists(select 1 from pg_temp.market_notary_bursa_stage s where s.source_id=b.source_id);
 return n;
end $$;
revoke all on function public.market_ingest_bursa_notary(text,text) from public,anon,authenticated;
grant execute on function public.market_ingest_bursa_notary(text,text) to service_role;
