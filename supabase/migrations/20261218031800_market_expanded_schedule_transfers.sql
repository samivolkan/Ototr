create or replace function public.market_monthly_dispatch()
returns integer language plpgsql security invoker set search_path='' as $$
 declare cycle text:=to_char(now() at time zone 'Europe/Istanbul','YYYY-MM'); src record; n integer:=0; req bigint;
 begin
 perform pg_advisory_xact_lock(73829166);
 for src in select * from (values
 ('park_vehicles','https://veriatlasi.com/data/v1/indicators/arac-sayisi/provinces.json','application/json'),
 ('park_cars','https://veriatlasi.com/data/v1/indicators/otomobil-sayisi/provinces.json','application/json'),
 ('pilot','https://pilotgarage.com/tr/bayiler','text/html'),('experix','https://experix.com.tr/bayilerimiz/','text/html'),
 ('yamanlar','https://yamanlarotoekspertiz.com/bayiler','text/html'),
 ('umran','https://umranoto.com/Genel/BayilerimizListItems?tur=2&skip=0','text/html'),
 ('notary_counts','https://noterburada.com.tr/noterler/','text/html'),
 ('notary_bursa','https://noterburada.com.tr/bursa-noter/','text/html')) v(source_key,url,accept)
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
 select r.id,r.period,h.status_code,h.content into rr from public.market_intelligence_source_runs r left join net._http_response h on h.id=r.request_id where r.source_key='experix' and r.state='queued' and r.period=cycle;
 if rr.id is not null then
  begin
   if rr.status_code is distinct from 200 then raise exception 'HTTP source unavailable'; end if;
   result_n:=public.market_ingest_experix(rr.content,rr.period);
   update public.market_intelligence_source_runs set state='success',finished_at=now(),row_count=result_n where id=rr.id;
  exception when others then
   update public.market_intelligence_source_runs set state='failed',finished_at=now(),note='Kaynak erişimi/biçimi/kapsamı doğrulanmadı; önceki kayıtlar korundu.' where id=rr.id;
   insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('experix:failed:'||cycle,'source_error','experix','Experix güncellemesi tamamlanamadı','Önceki kayıtlar korunuyor; FRA-03 kaynak teyidi yapmalı.') on conflict(event_key) do nothing;
  end;handled:=handled+1;
 end if;
 for rr in select r.id,r.source_key,r.period,h.status_code,h.content from public.market_intelligence_source_runs r left join net._http_response h on h.id=r.request_id
 where r.source_key in ('yamanlar','umran','notary_counts','notary_bursa') and r.state='queued' and r.period=cycle
 order by case r.source_key when 'notary_counts' then 0 when 'notary_bursa' then 2 else 1 end, r.source_key loop
 begin
  if rr.status_code is distinct from 200 then raise exception 'HTTP source unavailable'; end if;
  case rr.source_key
   when 'yamanlar' then result_n:=public.market_ingest_yamanlar(rr.content,cycle);
   when 'umran' then result_n:=public.market_ingest_umran(rr.content,cycle);
   when 'notary_counts' then result_n:=public.market_ingest_notary_counts(rr.content,cycle);
   when 'notary_bursa' then result_n:=public.market_ingest_bursa_notary(rr.content,cycle);
  end case;
  update public.market_intelligence_source_runs set state='success',finished_at=now(),row_count=result_n where id=rr.id;
 exception when others then
  update public.market_intelligence_source_runs set state='failed',finished_at=now(),note='Kaynak erişimi/biçimi/kapsamı doğrulanmadı; önceki kayıtlar korundu.' where id=rr.id;
  insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail)
  values(rr.source_key||':failed:'||cycle,'source_error',rr.source_key,rr.source_key||' güncellemesi tamamlanamadı','Önceki envanter korundu. FRA-03 kaynak teyidi yapmalı.') on conflict(event_key) do nothing;
 end; handled:=handled+1;
 end loop;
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
 if (select count(*) from public.market_intelligence_source_runs where period=cycle and source_key in ('pilot','experix','park_vehicles','park_cars','yamanlar','umran','notary_counts','notary_bursa') and state in ('success','failed'))=8 then
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail)
 select 'market:monthly_digest:'||cycle,'monthly_summary','internal','Türkiye pazar takibi · '||cycle,
 format('%s/8 kaynak başarılı; %s başarısız. Yeni/kaybolan kayıtlar faaliyet teyidi değildir. Google canlı sorgu ve TÜİK devir verisini ayrıca kontrol edin. FRA-03/CEO/GM incelemesi.',
 count(*) filter(where state='success'),count(*) filter(where state='failed'))
 from public.market_intelligence_source_runs where period=cycle and source_key in ('pilot','experix','park_vehicles','park_cars','yamanlar','umran','notary_counts','notary_bursa') on conflict(event_key) do nothing;
 end if;
 return handled;
 end $$;
revoke all on function public.market_monthly_collect() from public,anon,authenticated;
grant execute on function public.market_monthly_collect() to service_role;


-- Atomic, 81-province official monthly vehicle transfer import (service role only).
create or replace function public.market_import_transfers(items jsonb,ref_period text,source_url text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 perform pg_advisory_xact_lock(73829166);
 if ref_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or ref_period>to_char(now() at time zone 'Europe/Istanbul','YYYY-MM')
 or source_url !~ '^https://(data|veriportali)[.]tuik[.]gov[.]tr(/|$)' or length(source_url)>700
 or jsonb_typeof(items)<>'array' or jsonb_array_length(items)<>81 then raise exception 'Invalid import'; end if;
 create temporary table transfer_stage on commit drop as select * from jsonb_to_recordset(items) as x(province_code integer,transfer_count bigint,car_transfers bigint);
 select count(*) into n from pg_temp.transfer_stage s join public.market_geo_provinces g on s.province_code=g.code;
 if n<>81 or (select count(distinct province_code) from pg_temp.transfer_stage)<>81
 or exists(select 1 from pg_temp.transfer_stage where transfer_count is null or car_transfers is null or car_transfers<0 or transfer_count<car_transfers or transfer_count>100000000)
 or exists(select 1 from public.market_intelligence_metrics where transfer_period>ref_period) then raise exception 'Invalid or outdated import'; end if;
 update public.market_intelligence_metrics m set transfer_count=s.transfer_count,car_transfers=s.car_transfers,transfer_period=ref_period,transfer_source=source_url,updated_at=now() from pg_temp.transfer_stage s where m.province_code=s.province_code;
 get diagnostics n=row_count;
 if n<>81 then raise exception 'Metric coverage incomplete'; end if;
 insert into public.market_intelligence_alerts(event_key,event_type,source_key,title,detail) values('transfer:import:'||ref_period,'monthly_summary','internal','TÜİK araç devri · '||ref_period,'Yetkili kullanıcı 81 il toplam taşıt ve otomobil devri verisini içe aktardı. Kaynak ve dönem teyidi; devir satış adediyle eş anlamlı değildir.') on conflict(event_key) do nothing;
 return n;
end $$;
revoke all on function public.market_import_transfers(jsonb,text,text) from public,anon,authenticated;
grant execute on function public.market_import_transfers(jsonb,text,text) to service_role;
