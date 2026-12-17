create or replace function public.market_monthly_dispatch()
returns integer language plpgsql security invoker set search_path='' as $$
 declare cycle text:=to_char(now() at time zone 'Europe/Istanbul','YYYY-MM'); src record; n integer:=0; req bigint;
 begin
 perform pg_advisory_xact_lock(73829166);
 for src in select * from (values
 ('park_vehicles','https://veriatlasi.com/data/v1/indicators/arac-sayisi/provinces.json','application/json'),
 ('park_cars','https://veriatlasi.com/data/v1/indicators/otomobil-sayisi/provinces.json','application/json'),
 ('pilot','https://pilotgarage.com/tr/bayiler','text/html'),('experix','https://experix.com.tr/bayilerimiz/','text/html')) v(source_key,url,accept)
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
