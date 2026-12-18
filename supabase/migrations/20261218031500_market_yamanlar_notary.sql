-- Add one independently published full chain directory, plus province-level notary counts.
-- No Google ratings, reviews, or Google-derived map positions are imported.
create or replace function public.market_parse_yamanlar(html text)
returns table(source_id text,brand text,branch text,province_code integer,district_code integer,district_match text,address text,phone text,source_url text,lat double precision,lon double precision,coordinate_source text,presence text)
language sql stable security invoker set search_path='' as $$
 with cards as (select c from regexp_split_to_table(html,'class="bay-card"') c where c ~ '^[[:space:]]*data-ilce'),
 p as (select substring(c from 'data-city="([^"]+)"') city,substring(c from 'data-ilce="([^"]*)"') district,
 substring(c from '<h3><a href="bayiler/([^"]+)">') slug,substring(c from '<h3><a href="bayiler/[^"]+">([^<]+)</a></h3>') title,
 trim(substring(c from 'class="bay-info-row">[[:space:]]*<svg[^>]*>[^~]*?</svg>[[:space:]]*<span>[[:space:]]*([^<]+)</span>')) addr,
 substring(c from 'href="tel:([^"]+)"') tel,
 case when substring(c from 'data-lat="([^"]+)"') ~ '^[0-9]{1,2}\.[0-9]+$' then substring(c from 'data-lat="([^"]+)"')::double precision end y,
 case when substring(c from 'data-lng="([^"]+)"') ~ '^[0-9]{1,2}\.[0-9]+$' then substring(c from 'data-lng="([^"]+)"')::double precision end x
 from cards)
 select 'yamanlar:'||p.slug,'Yamanlar',left(replace(replace(p.title,'&amp;','&'),'&#039;',chr(39)),200),g.code,d.code,coalesce(d.match,'unknown'),
 left(replace(replace(coalesce(p.addr,''),'&amp;','&'),'&nbsp;',' '),500),coalesce(p.tel,''),
 'https://yamanlarotoekspertiz.com/bayiler/'||p.slug,
 case when p.y between 35.5 and 42.5 and p.x between 25.5 and 45 then p.y end,
 case when p.y between 35.5 and 42.5 and p.x between 25.5 and 45 then p.x end,
 case when p.y between 35.5 and 42.5 and p.x between 25.5 and 45 then 'Markanın yayımladığı şube koordinatı; saha teyidi değil' end,
 'listed'
 from p join public.market_geo_provinces g on public.market_norm(g.name)=public.market_norm(p.city)
 left join lateral (
 select dd.code,case when public.market_norm(dd.name)=public.market_norm(p.district) then 'directory' when public.market_norm(p.district) like public.market_norm(dd.name)||' %' then 'directory_prefix' else 'address' end match
 from public.market_geo_districts dd where dd.province=g.code and
 (public.market_norm(dd.name)=public.market_norm(p.district) or public.market_norm(p.district) like public.market_norm(dd.name)||' %' or position(' '||public.market_norm(dd.name)||' '||public.market_norm(g.name)||' ' in ' '||public.market_norm(coalesce(p.addr,''))||' ')>0)
 order by case when public.market_norm(dd.name)=public.market_norm(p.district) then 1 when public.market_norm(p.district) like public.market_norm(dd.name)||' %' then 2 else 3 end,length(dd.name) desc,dd.code limit 1
 )d on true where p.slug ~ '^[a-zA-Z0-9-]+$' and p.title is not null and p.addr is not null and p.tel is not null;
$$;
revoke all on function public.market_parse_yamanlar(text) from public,anon,authenticated;
grant execute on function public.market_parse_yamanlar(text) to service_role;

create or replace function public.market_ingest_yamanlar(html text,cycle text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; nold integer; ncity integer;
begin
 perform pg_advisory_xact_lock(73829168);
 create temporary table market_yamanlar_stage on commit drop as select * from public.market_parse_yamanlar(html);
 select count(*),count(distinct province_code) into n,ncity from pg_temp.market_yamanlar_stage;
 select count(*) into nold from public.market_intelligence_branches where source_key='yamanlar' and presence<>'missing';
 if n<100 or ncity<30 or n<>(select count(distinct source_id) from pg_temp.market_yamanlar_stage) or n<>regexp_count(html,'class="bay-card"') or (nold>0 and n<nold*.7) then raise exception 'Yamanlar directory incomplete'; end if;
 if nold>0 then
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'yamanlar:new:'||cycle||':'||s.source_id,'new_listing','yamanlar',s.province_code,s.district_code,s.branch,'Marka dizininde yeni kayıt; faaliyete başlama tarihi ve durum teyit edilmeli.'
 from pg_temp.market_yamanlar_stage s left join public.market_intelligence_branches b using(source_id) where b.source_id is null on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'yamanlar:changed:'||cycle||':'||s.source_id,'source_changed','yamanlar',s.province_code,s.district_code,s.branch,'Adres, telefon, şube adı veya kaynak görünürlüğü değişti; teyit gerekli.'
 from pg_temp.market_yamanlar_stage s join public.market_intelligence_branches b using(source_id) where b.presence is distinct from s.presence or b.address is distinct from s.address or b.phone is distinct from s.phone or b.branch is distinct from s.branch on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'yamanlar:missing:'||cycle||':'||b.source_id,'source_missing','yamanlar',b.province_code,b.district_code,b.branch,'Dizinde bulunamadı; kapanış iddiası değildir.'
 from public.market_intelligence_branches b where b.source_key='yamanlar' and b.presence<>'missing' and not exists(select 1 from pg_temp.market_yamanlar_stage s where s.source_id=b.source_id) on conflict(event_key) do nothing;
 end if;
 insert into public.market_intelligence_branches(source_id,source_key,brand,branch,province_code,district_code,district_match,address,phone,source_url,lat,lon,coordinate_source,presence)
 select source_id,'yamanlar',brand,branch,province_code,district_code,district_match,address,phone,source_url,lat,lon,coordinate_source,presence from pg_temp.market_yamanlar_stage
 on conflict(source_id) do update set branch=excluded.branch,province_code=excluded.province_code,district_code=excluded.district_code,district_match=excluded.district_match,address=excluded.address,phone=excluded.phone,source_url=excluded.source_url,lat=excluded.lat,lon=excluded.lon,coordinate_source=excluded.coordinate_source,
 last_seen=now(),last_changed=case when market_intelligence_branches.address is distinct from excluded.address or market_intelligence_branches.phone is distinct from excluded.phone or market_intelligence_branches.presence is distinct from excluded.presence or market_intelligence_branches.branch is distinct from excluded.branch then now() else market_intelligence_branches.last_changed end,presence=excluded.presence,missing_runs=0;
 update public.market_intelligence_branches b set presence='missing',missing_runs=missing_runs+1,last_changed=case when presence<>'missing' then now() else last_changed end where b.source_key='yamanlar' and not exists(select 1 from pg_temp.market_yamanlar_stage s where s.source_id=b.source_id);
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('yamanlar:summary:'||cycle,case when nold=0 then 'baseline' else 'monthly_summary' end,'yamanlar','Yamanlar kaynak kontrolü · '||cycle,format('%s listeli şube, %s il. Kaynak listesi faaliyet teyidi değildir.',n,ncity)) on conflict(event_key) do nothing;
 return n;
end $$;
revoke all on function public.market_ingest_yamanlar(text,text) from public,anon,authenticated;
grant execute on function public.market_ingest_yamanlar(text,text) to service_role;

alter table public.market_intelligence_metrics add column if not exists notary_count integer check(notary_count>=0);
alter table public.market_intelligence_metrics add column if not exists notary_source text;
alter table public.market_intelligence_metrics add column if not exists notary_source_date date;
create or replace function public.market_ingest_notary_counts(html text,cycle text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; total integer; source_date date; expected integer; old_total integer;
begin
 perform pg_advisory_xact_lock(73829169);
 source_date:=substring(html from '<time datetime="([0-9]{4}-[0-9]{2}-[0-9]{2})">TNB kontrolü:')::date;
 if source_date is null or source_date>current_date then raise exception 'Notary source date invalid'; end if;
 create temporary table market_notary_stage on commit drop as
 with parsed as (select distinct m[1] slug,m[2] name,m[3]::int amount from regexp_matches(html,'<option value="([a-z0-9-]+)">([^<]+) \(([0-9]+)\)</option>','g')m)
 select g.code,p.amount from parsed p join public.market_geo_provinces g on public.market_norm(g.name)=replace(p.slug,'-',' ');
 select count(*),sum(amount) into n,total from pg_temp.market_notary_stage;
 select sum(notary_count) into old_total from public.market_intelligence_metrics;
 if n<>81 or n<>(select count(distinct code) from pg_temp.market_notary_stage) or total<1500 or (old_total>0 and (total<old_total*.8 or total>old_total*1.2)) then raise exception 'Notary province coverage invalid'; end if;
 insert into public.market_intelligence_metrics(province_code,notary_count,notary_source,notary_source_date)
 select code,amount,'NoterBurada bağımsız rehberi; TNB ile karşılaştırıldığını bildiriyor · https://noterburada.com.tr/noterler/',source_date from pg_temp.market_notary_stage
 on conflict(province_code) do update set notary_count=excluded.notary_count,notary_source=excluded.notary_source,notary_source_date=excluded.notary_source_date,updated_at=now()
 where market_intelligence_metrics.notary_source_date is null or excluded.notary_source_date>=market_intelligence_metrics.notary_source_date;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('notary_counts:summary:'||cycle,'monthly_summary','notary_counts','İl bazlı noterlik yoğunluğu · '||cycle,format('81 il, %s noterlik; bağımsız rehberin TNB karşılaştırma tarihi %s. İlçe/adres/koordinat envanteri değildir.',total,source_date)) on conflict(event_key) do nothing;
 return n;
end $$;
revoke all on function public.market_ingest_notary_counts(text,text) from public,anon,authenticated;
grant execute on function public.market_ingest_notary_counts(text,text) to service_role;
