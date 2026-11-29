create or replace function app_private.reporter_validate_config(c jsonb) returns void language plpgsql set search_path='' as $$
declare k text; s jsonb; item record; x jsonb; g jsonb;
begin
 if jsonb_typeof(c) is distinct from 'object' or c->>'timezone' is distinct from 'Europe/Istanbul' or octet_length(c::text)>100000 then raise exception 'Geçersiz yapılandırma';end if;
 foreach k in array array['daily','weekly','monthly'] loop
 s:=c->'schedules'->k;
 if s is null or jsonb_typeof(s->'enabled') is distinct from 'boolean' or coalesce(s->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(s->>'day','')!~ '^[0-9]{1,2}$' then raise exception 'Geçersiz takvim';end if;
 if (s->>'day')::int not between 1 and (case when k='weekly' then 7 else 28 end) then raise exception 'Geçersiz gün';end if;
 end loop;

 if exists(select 1 from jsonb_object_keys(c->'categories') key where not exists(select 1 from app_private.reporter_catalog where id=key)) then raise exception 'Tanımsız rapor başlığı';end if;
 for item in select * from app_private.reporter_catalog loop
 x:=c->'categories'->item.id;
 if x is null or jsonb_typeof(x->'enabled') is distinct from 'boolean' or jsonb_typeof(x->'periods') is distinct from 'array' or jsonb_typeof(x->'dimensions') is distinct from 'array' or jsonb_typeof(x->'goals') is distinct from 'array' or coalesce(x->>'missing','') not in ('flag','hold') or jsonb_typeof(x->'threshold') is distinct from 'number' then raise exception 'Eksik kategori ayarı: %',item.id;end if;
 if (x->>'threshold')::numeric not between 0 and 100 or jsonb_array_length(x->'periods')=0 or jsonb_array_length(x->'dimensions')=0 or not (x->'periods'<@'["daily","weekly","monthly"]'::jsonb) or not ((x->'dimensions')<@(item.definition->'dimensions')) then raise exception 'Geçersiz kategori kapsamı';end if;
 if jsonb_array_length(x->'goals')>500 then raise exception 'Hedef sayısı sınırı';end if;
 for g in select value from jsonb_array_elements(x->'goals') loop
 if not exists(select 1 from jsonb_array_elements(item.definition->'metrics') m where m->>'id'=g->>'metric') or coalesce(g->>'period','') not in ('daily','weekly','monthly') or not ((item.definition->'dimensions') ? (g->>'dimension')) or length(btrim(coalesce(g->>'scope',''))) not between 1 and 100 or jsonb_typeof(g->'value') is distinct from 'number' or coalesce(g->>'direction','') not in ('min','max') then raise exception 'Geçersiz hedef';end if;
 if (g->>'value')::numeric<0 then raise exception 'Hedef negatif olamaz';end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(x->'goals') gg(value) group by gg.value->>'metric',gg.value->>'period',gg.value->>'dimension',btrim(gg.value->>'scope') having count(*)>1) then raise exception 'Yinelenen hedef';end if;
 end loop;
end $$;

create or replace function public.office_reporter(p_action text default 'read',p_payload jsonb default '{}',p_request_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.app_users; settings app_private.reporter_settings; report app_private.reporter_reports; ev app_private.reporter_events; result jsonb; k text; boundary date; action_row app_private.reporter_actions;
begin
 if auth.uid() is null or app_private.franchise_office_manager() is not true then raise exception 'Merkez yönetici yetkisi gerekli' using errcode='42501';end if;
 select * into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
 if p_action is null or p_action not in ('read','save','initialize','generate','review','return','present','decide','add_action','complete_action') or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>120000 then raise exception 'Geçersiz işlem';end if;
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
 if p_action='review' then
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
 'reports',coalesce((select jsonb_agg(to_jsonb(r)-'reviewed_by'-'decided_by' order by r.created_at desc) from (select * from app_private.reporter_reports order by created_at desc limit 90) r),'[]'::jsonb),
 'actions',coalesce((select jsonb_agg(to_jsonb(a) order by a.due_date) from app_private.reporter_actions a where status='open' or created_at>now()-interval '90 days'),'[]'::jsonb),
 'scheduler',jsonb_build_object('active',exists(select 1 from cron.job where jobname='ototr-reporter' and active),'last_run',(select max(end_time) from cron.job_run_details where jobid=(select jobid from cron.job where jobname='ototr-reporter'))),
 'checked_at',now()) into result;
 return result;
end $$;

-- Reuse the single existing verified decision owner; do not grant a new ERP role.
with owners as (select distinct d.owner_id from app_private.office_decision_desks d join public.app_users u on u.id=d.owner_id join auth.users a on a.id=u.auth_user_id join saha_private.members m on lower(m.email)=lower(a.email) where u.is_active and m.active and m.role='admin' and m.org_role='headquarters')
update app_private.reporter_settings set owner_id=(select owner_id from owners limit 1) where singleton and owner_id is null and (select count(*) from owners)=1;

;

