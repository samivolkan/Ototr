alter table app_private.reporter_reports drop constraint reporter_reports_period_check;
alter table app_private.reporter_reports add constraint reporter_reports_period_check check(period in ('daily','weekly','monthly','live'));
alter table app_private.reporter_reports drop constraint reporter_reports_period_period_start_period_end_key;
create unique index reporter_closed_period_unique on app_private.reporter_reports(period,period_start,period_end) where period<>'live';

create function app_private.reporter_capture_review_agent(p_request uuid,p_actor uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare prior app_private.reporter_events; s jsonb; a jsonb; vals jsonb; settings app_private.reporter_settings; rid uuid; captured timestamptz:=clock_timestamp();today date; last_change timestamptz; records bigint; metrics jsonb;
begin
 if p_request is null then raise exception 'Tekil istek kimliği gerekli';end if;
 select * into strict settings from app_private.reporter_settings where singleton for update;
 select * into prior from app_private.reporter_events where request_id=p_request;
 if found then
 if prior.action<>'live_review' or prior.actor_id is distinct from p_actor then raise exception 'İstek kimliği farklı işlemde kullanıldı';end if;
 return prior.report_id;end if;
 s:=public.google_review_office_summary();
 select count(*),max(updated_at) into records,last_change from public.google_review_work_items where connection_id='ototr-primary' and branch_id='branch-google-nilufer' and kind='reply';
 select jsonb_build_object('enabled',enabled,'status',status,'last_success_at',last_success_at,'last_google_success_at',last_google_success_at) into a from public.google_review_automation where branch_id='branch-google-nilufer';
 if records=0 or s is null then raise exception 'Canlı yorum ajanı kaynağı doğrulanamadı';end if;
 today:=(captured at time zone 'Europe/Istanbul')::date;
 metrics:='[{"id":"agent_records","label":"Toplam yanıt iş kaydı"},{"id":"agent_published","label":"Yayımlanmış yanıt iş kayıtları (birikimli)"},{"id":"agent_human","label":"İnsan incelemesi bekleyen"},{"id":"agent_failed","label":"Hata durumundaki kayıt"},{"id":"agent_preparing","label":"Hazırlanıyor"},{"id":"agent_waiting","label":"İnceleme süresini bekleyen"},{"id":"agent_due","label":"Gönderim zamanı gelen"},{"id":"agent_unknown","label":"Yayın sonucu belirsiz"}]';
 vals:=jsonb_build_object('agent_records',records,'agent_published',s->'published','agent_human',s->'human','agent_failed',s->'failed','agent_preparing',s->'preparing','agent_waiting',s->'waiting','agent_due',s->'due','agent_unknown',s->'unknown');
 insert into app_private.reporter_reports(period,period_start,period_end,config_version,snapshot,analysis,directions)
 values('live',today,today+1,settings.version,jsonb_build_object('title','Nilüfer · Anlık yorum ajanı durum raporu','kind','review_agent_live','generated_at',captured,'timezone','Europe/Istanbul','source_state','verified_agent_records','producer','RAP-01','recipient','COO-01','automation',a,'last_record_change',last_change,'analysis_origin','rule_based_draft',
 'sections',jsonb_build_array(jsonb_build_object('id','review_agent','name','Yorum ajanı · Nilüfer canlı iş kuyruğu','metrics',metrics,'coverage','complete','source','google_review_office_summary + google_review_work_items · ototr-primary / branch-google-nilufer','limitation','Üretim anındaki ajan iş kayıtlarının durumudur. Birikimli yayın sayısı günlük yayın sayısı veya Google profilindeki toplam yorum sayısı değildir. Eski hata kayıtları yeni hata gibi yorumlanmaz. Müşteri isimleri ve yorum metinleri rapora alınmaz.','config',jsonb_build_object('dimensions',jsonb_build_array('branch'),'goals','[]'::jsonb,'threshold',10,'missing','hold'),'rows',jsonb_build_array(jsonb_build_object('branch','branch-google-nilufer','label','OTOTR Nilüfer','region','Bursa','fresh',true,'updated_at',captured,'values',vals)),'previous_rows','[]'::jsonb))),
 format('Kural tabanlı ön analiz: %s yanıt iş kaydının %s tanesi yayımlanmış durumda. %s kayıt insan incelemesini bekliyor; %s kayıt hata durumunda. Yayın sonucu belirsiz kayıt: %s. Bu sayılar anlık kuyruk ve birikimli durum toplamlarıdır.',records,s->>'published',s->>'human',s->>'failed',s->>'unknown'),
 'Koordinatör önerisi: İnsan incelemesindeki yanıtı Yorum Ekibi panelinden incele. Hata durumundaki kayıtları neden ve son deneme zamanına göre kontrol et; önce yayın sonucunu doğrula, otomatik yeniden gönderme yapma. Bu metin ön analizdir; Koordinatör onayı değildir.') returning id into rid;
 insert into app_private.reporter_events(report_id,actor_id,action,request_id,payload) values(rid,p_actor,'live_review',p_request,jsonb_build_object('source','google_review_office_summary','captured_at',captured));
 return rid;
end $$;
revoke all on function app_private.reporter_capture_review_agent(uuid,uuid) from public,anon,authenticated;

create function public.office_reporter_live_review(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; rid uuid;
begin
 if auth.uid() is null or app_private.franchise_office_manager() is not true then raise exception 'Merkez yönetici yetkisi gerekli' using errcode='42501';end if;
 select id into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
 rid:=app_private.reporter_capture_review_agent(p_request_id,actor);
 return public.office_reporter('read','{}',null)||jsonb_build_object('created_report_id',rid);
end $$;
revoke all on function public.office_reporter_live_review(uuid) from public,anon;
grant execute on function public.office_reporter_live_review(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.office_reporter(p_action text DEFAULT 'read'::text, p_payload jsonb DEFAULT '{}'::jsonb, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor public.app_users; settings app_private.reporter_settings; report app_private.reporter_reports; ev app_private.reporter_events; result jsonb; k text; boundary date; action_row app_private.reporter_actions;
begin
 if auth.uid() is null or app_private.franchise_office_manager() is not true then raise exception 'Merkez yönetici yetkisi gerekli' using errcode='42501';end if;
 select * into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
 if p_action is null or p_action not in ('read','save','initialize','generate','refresh_sources','review','return','present','decide','add_action','complete_action') or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>120000 then raise exception 'Geçersiz işlem';end if;
 select * into strict settings from app_private.reporter_settings where singleton for update;
 if p_action<>'read' then
 if p_request_id is null then raise exception 'Tekil istek kimliği gerekli';end if;
 select * into ev from app_private.reporter_events where request_id=p_request_id;
 if found then
 if ev.actor_id is distinct from actor.id or ev.action<>p_action or ev.payload<>p_payload then raise exception 'İstek kimliği farklı içerikle kullanıldı';end if;
 return public.office_reporter('read','{}',null);end if;
 if p_action='initialize' then
 if not exists(select 1 from app_private.office_decision_desks where owner_id=actor.id) then raise exception 'Mevcut karar masası sahipliği gerekli' using errcode='42501';end if;
 if settings.owner_id is not null and settings.owner_id<>actor.id then raise exception 'Karar sahibi zaten atanmış';end if;
 update app_private.reporter_settings set owner_id=actor.id where singleton;
 elsif p_action='save' then
 if coalesce((p_payload->>'version')::int,-1)<>settings.version then raise exception 'Ayarlar değişmiş; yeniden yükleyin' using errcode='40001';end if;
 perform app_private.reporter_validate_config(p_payload->'config');
 update app_private.reporter_settings set config=p_payload->'config',version=version+1,updated_at=now() where singleton;
 elsif p_action='generate' then
 k:=p_payload->>'period';if k is null or k not in ('daily','weekly','monthly') then raise exception 'Geçersiz dönem';end if;
 boundary:=date_trunc(case k when 'daily' then 'day' when 'weekly' then 'week' else 'month' end,now() at time zone 'Europe/Istanbul')::date;
 perform app_private.reporter_build(k,(boundary-case k when 'daily' then interval '1 day' when 'weekly' then interval '1 week' else interval '1 month' end)::date,boundary);
 elsif p_action='complete_action' then
 select * into strict action_row from app_private.reporter_actions where id=(p_payload->>'id')::uuid for update;
 if action_row.status<>'open' or length(btrim(coalesce(p_payload->>'note',''))) not between 5 and 2000 then raise exception 'Açık aksiyon ve sonuç kanıtı gerekli';end if;
 update app_private.reporter_actions set status='done',completion_note=p_payload->>'note' where id=action_row.id;
 else
 select * into strict report from app_private.reporter_reports where id=(p_payload->>'id')::uuid for update;
 if coalesce((p_payload->>'version')::int,-1)<>report.version then raise exception 'Rapor değişmiş; yeniden yükleyin' using errcode='40001';end if;
 if p_action='refresh_sources' then
 if report.period='live' then raise exception 'Anlık rapor değişmez; yeni canlı yorum raporu oluşturun';end if;
 if report.status<>'revision_requested' then raise exception 'Yalnız düzeltme bekleyen rapor yenilenebilir';end if;
 select jsonb_agg(case when s->>'id'='reviews' then s||jsonb_build_object('rows',app_private.reporter_review_metrics(report.period_start,report.period_end),'previous_rows',app_private.reporter_review_metrics((report.period_start-(case report.period when 'daily' then interval '1 day' when 'weekly' then interval '1 week' else interval '1 month' end))::date,report.period_start)) else s end) into result from jsonb_array_elements(report.snapshot->'sections') s;
 update app_private.reporter_reports set snapshot=snapshot||jsonb_build_object('sections',result,'generated_at',now()),status='coordinator_pending',analysis=null,directions=null,decision_question=null,reviewed_by=null,reviewed_at=null,version=version+1 where id=report.id;
 elsif p_action='review' then
 if report.status not in ('coordinator_pending','revision_requested') then raise exception 'Rapor inceleme aşamasında değil';end if;
 if length(btrim(coalesce(p_payload->>'analysis',''))) not between 10 and 4000 or length(btrim(coalesce(p_payload->>'directions',''))) not between 5 and 4000 or length(coalesce(p_payload->>'question',''))>2000 then raise exception 'Analiz ve yönlendirme gerekli';end if;
 update app_private.reporter_reports set analysis=p_payload->>'analysis',directions=p_payload->>'directions',decision_question=nullif(btrim(p_payload->>'question'),''),reviewed_by=actor.id,reviewed_at=now(),status='coordinator_pending',version=version+1 where id=report.id;
 elsif p_action='return' then
 if report.status<>'coordinator_pending' or length(btrim(coalesce(p_payload->>'note',''))) not between 5 and 2000 then raise exception 'İade gerekçesi gerekli';end if;
 update app_private.reporter_reports set status='revision_requested',analysis=p_payload->>'note',reviewed_by=null,reviewed_at=null,version=version+1 where id=report.id;
 elsif p_action='present' then
 if report.status<>'coordinator_pending' or report.reviewed_by is null or not exists(select 1 from public.app_users where id=report.reviewed_by and is_active) then raise exception 'Önce Koordinatör incelemesi gerekli';end if;
 if exists(select 1 from jsonb_array_elements(report.snapshot->'sections') s where s->'config'->>'missing'='hold' and s->>'coverage'<>'complete') then raise exception 'Eksik veri nedeniyle sunum bekletiliyor';end if;
 if report.decision_question is not null and (settings.owner_id is null or not exists(select 1 from public.app_users where id=settings.owner_id and is_active)) then raise exception 'Etkin karar sahibi atanmalı';end if;
 update app_private.reporter_reports set status=case when decision_question is null then 'management_presented' else 'decision_pending' end,presented_at=now(),version=version+1 where id=report.id;
 elsif p_action='decide' then
 if settings.owner_id is distinct from actor.id then raise exception 'Yalnız atanmış karar sahibi yanıtlayabilir' using errcode='42501';end if;
 if report.status<>'decision_pending' or length(btrim(coalesce(p_payload->>'decision',''))) not between 5 and 4000 then raise exception 'Bekleyen karar ve açıklama gerekli';end if;
 update app_private.reporter_reports set status='decided',decision=p_payload->>'decision',decided_by=actor.id,decided_at=now(),version=version+1 where id=report.id;
 elsif p_action='add_action' then
 if report.reviewed_by is null then raise exception 'Önce Koordinatör incelemesi gerekli';end if;
 insert into app_private.reporter_actions(report_id,title,assignee,due_date) values(report.id,btrim(p_payload->>'title'),btrim(p_payload->>'assignee'),(p_payload->>'due_date')::date);
 update app_private.reporter_reports set version=version+1 where id=report.id;
 end if;
 end if;
 insert into app_private.reporter_events(report_id,actor_id,action,request_id,payload) values(report.id,actor.id,p_action,p_request_id,p_payload);
 end if;
 select * into strict settings from app_private.reporter_settings where singleton;
 select jsonb_build_object('source','office_reporter','config',settings.config,'version',settings.version,'owner_configured',settings.owner_id is not null,'is_owner',settings.owner_id=actor.id,'can_initialize',settings.owner_id is null and exists(select 1 from app_private.office_decision_desks where owner_id=actor.id),
 'reports',coalesce((select jsonb_agg(to_jsonb(r)-'reviewed_by'-'decided_by' order by r.created_at desc) from (select * from app_private.reporter_reports where status in ('coordinator_pending','revision_requested','decision_pending') or id in (select id from app_private.reporter_reports order by created_at desc limit 90)) r),'[]'::jsonb),
 'actions',coalesce((select jsonb_agg(to_jsonb(a) order by a.due_date) from app_private.reporter_actions a where status='open' or created_at>now()-interval '90 days'),'[]'::jsonb),
 'scheduler',jsonb_build_object('active',exists(select 1 from cron.job where jobname='ototr-reporter' and active),'last_run',(select max(end_time) from cron.job_run_details where jobid=(select jobid from cron.job where jobname='ototr-reporter'))),
 'checked_at',now()) into result;
 return result;
end $function$
