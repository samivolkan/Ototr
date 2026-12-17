-- Experix public directory: source-listed and coming-soon distinct; no Google content.
create or replace function public.market_parse_experix(html text)
returns table(source_id text,brand text,branch text,province_code integer,district_code integer,district_match text,address text,phone text,source_url text,presence text)
language sql stable security invoker set search_path='' as $$
 with cards as (select split_part(part,'</article>',1) c from regexp_split_to_table(html,'<article data-bayi="') part where part ~ '^[a-z0-9-]+"'),
 parsed as (select substring(c from '^([a-z0-9-]+)"') slug,substring(c from '<h3[^>]*><a[^>]*>([^<]+)</a></h3>') title,
 substring(c from '<p class="text-sm font-semibold text-sari-koyu">([^<]+)<!-- --> · <!-- -->[^<]+</p>') province,
 substring(c from '<p class="text-sm font-semibold text-sari-koyu">[^<]+<!-- --> · <!-- -->([^<]+)</p>') district,
 substring(c from '<span class="">([^<]+)</span></p>') addr,c ilike '%Çok yakında%' soon,substring(c from 'href="tel:([^"]+)"') tel from cards)
 select 'experix:'||x.slug,'Experix',left(coalesce(x.title,x.province||' - '||x.district),200),p.code,d.code,
 case when d.code is null then 'unknown' else 'directory' end,
 coalesce(replace(replace(x.addr,'&amp;','&'),'&nbsp;',' '),''),coalesce(x.tel,''),
 case when x.soon then 'https://experix.com.tr/bayilerimiz/' else 'https://experix.com.tr/bayilerimiz/'||x.slug||'/' end,
 case when x.soon then 'candidate' else 'listed' end
 from parsed x join public.market_geo_provinces p on public.market_norm(p.name)=public.market_norm(x.province)
 left join public.market_geo_districts d on d.province=p.code and public.market_norm(d.name)=public.market_norm(x.district)
 where x.slug is not null and (x.title is not null or x.soon);
$$;
revoke all on function public.market_parse_experix(text) from public,anon,authenticated;
grant execute on function public.market_parse_experix(text) to service_role;
create or replace function public.market_ingest_experix(html text,cycle text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; nlisted integer; nold integer; ncity integer;
begin
 perform pg_advisory_xact_lock(73829167);
 create temporary table market_experix_stage on commit drop as select * from public.market_parse_experix(html);
 select count(*),count(*) filter (where presence='listed'),count(distinct province_code) into n,nlisted,ncity from pg_temp.market_experix_stage;
 select count(*) into nold from public.market_intelligence_branches where source_key='experix' and presence<>'missing';
 if n<40 or nlisted<30 or ncity<20 or n<>(select count(distinct source_id) from pg_temp.market_experix_stage) or (nold>0 and n<nold*.7) or n<(regexp_count(html,'<article data-bayi=')-3) then raise exception 'Experix directory incomplete'; end if;
 if nold>0 then
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'experix:new:'||cycle||':'||s.source_id,'new_listing','experix',s.province_code,s.district_code,s.branch,'Experix dizininde yeni kayıt; kaynak durumu: '||s.presence||'. Faaliyet/açılış teyidi gerekli.'
 from pg_temp.market_experix_stage s left join public.market_intelligence_branches b using(source_id) where b.source_id is null on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'experix:changed:'||cycle||':'||s.source_id,'source_changed','experix',s.province_code,s.district_code,s.branch,'Adres, telefon veya dizin durumu değişti. Açılış/kapanış teyidi gerekli.'
 from pg_temp.market_experix_stage s join public.market_intelligence_branches b using(source_id) where b.presence is distinct from s.presence or b.address is distinct from s.address or b.phone is distinct from s.phone on conflict(event_key) do nothing;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,province_code,district_code,title,detail)
 select 'experix:missing:'||cycle||':'||b.source_id,'source_missing','experix',b.province_code,b.district_code,b.branch,'Kaynakta bulunamadı; kapanış iddiası değildir.'
 from public.market_intelligence_branches b where b.source_key='experix' and b.presence<>'missing' and not exists(select 1 from pg_temp.market_experix_stage s where s.source_id=b.source_id) on conflict(event_key) do nothing;
 end if;
 insert into public.market_intelligence_branches(source_id,source_key,brand,branch,province_code,district_code,district_match,address,phone,source_url,presence)
 select source_id,'experix',brand,branch,province_code,district_code,district_match,address,phone,source_url,presence from pg_temp.market_experix_stage
 on conflict(source_id) do update set branch=excluded.branch,province_code=excluded.province_code,district_code=excluded.district_code,district_match=excluded.district_match,address=excluded.address,phone=excluded.phone,source_url=excluded.source_url,
 last_seen=now(),last_changed=case when market_intelligence_branches.address is distinct from excluded.address or market_intelligence_branches.phone is distinct from excluded.phone or market_intelligence_branches.presence is distinct from excluded.presence then now() else market_intelligence_branches.last_changed end,presence=excluded.presence,missing_runs=0;
 update public.market_intelligence_branches b set presence='missing',missing_runs=missing_runs+1,last_changed=case when presence<>'missing' then now() else last_changed end where b.source_key='experix' and not exists(select 1 from pg_temp.market_experix_stage s where s.source_id=b.source_id);
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('experix:summary:'||cycle,case when nold=0 then 'baseline' else 'monthly_summary' end,'experix','Experix kaynak kontrolü · '||cycle,format('%s listeli, %s açılış adayı, %s il. Kaynakta listeli = Google aktif teyidi değildir.',nlisted,n-nlisted,ncity)) on conflict(event_key) do nothing;
 return n;
end $$;
revoke all on function public.market_ingest_experix(text,text) from public,anon,authenticated;
grant execute on function public.market_ingest_experix(text,text) to service_role;
