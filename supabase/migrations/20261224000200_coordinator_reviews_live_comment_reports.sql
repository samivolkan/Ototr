-- COO-01 applies deterministic review-agent checks. It never publishes replies,
-- closes unknown Google outcomes, or substitutes for an executive decision.
create or replace function app_private.reporter_capture_review_agent(p_request uuid,p_actor uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 prior app_private.reporter_events; s jsonb; a jsonb; vals jsonb;
 settings app_private.reporter_settings; rid uuid; captured timestamptz:=clock_timestamp();
 today date; last_change timestamptz; records bigint; metrics jsonb;
 unknown_count integer; human_count integer; failed_count integer;
 stale boolean; analysis_text text; directions_text text; question_text text;
begin
 if p_request is null then raise exception 'Tekil istek kimliği gerekli';end if;
 select * into strict settings from app_private.reporter_settings where singleton for update;
 select * into prior from app_private.reporter_events where request_id=p_request;
 if found then
   if prior.action<>'live_review' or prior.actor_id is distinct from p_actor then raise exception 'İstek kimliği farklı işlemde kullanıldı';end if;
   return prior.report_id;
 end if;
 s:=public.google_review_office_summary();
 select count(*),max(updated_at) into records,last_change from public.google_review_work_items
   where connection_id='ototr-primary' and branch_id='branch-google-nilufer' and kind='reply';
 select jsonb_build_object('enabled',enabled,'status',status,'last_success_at',last_success_at,
   'last_google_success_at',last_google_success_at) into a
   from public.google_review_automation where branch_id='branch-google-nilufer';
 if records=0 or s is null or a is null then raise exception 'Canlı yorum ajanı kaynağı doğrulanamadı';end if;
 today:=(captured at time zone 'Europe/Istanbul')::date;
 unknown_count:=coalesce((s->>'unknown')::integer,0);
 human_count:=coalesce((s->>'human')::integer,0);
 failed_count:=coalesce((s->>'failed')::integer,0);
 stale:=a->>'last_google_success_at' is null or (a->>'last_google_success_at')::timestamptz<captured-interval '24 hours';
 metrics:='[{"id":"agent_records","label":"Toplam yanıt iş kaydı"},{"id":"agent_published","label":"Yayımlanmış yanıt iş kayıtları (birikimli)"},{"id":"agent_human","label":"İnsan incelemesi bekleyen"},{"id":"agent_failed","label":"Hata durumundaki kayıt"},{"id":"agent_preparing","label":"Hazırlanıyor"},{"id":"agent_waiting","label":"İnceleme süresini bekleyen"},{"id":"agent_due","label":"Gönderim zamanı gelen"},{"id":"agent_unknown","label":"Yayın sonucu belirsiz"}]';
 vals:=jsonb_build_object('agent_records',records,'agent_published',s->'published',
   'agent_human',s->'human','agent_failed',s->'failed','agent_preparing',s->'preparing',
   'agent_waiting',s->'waiting','agent_due',s->'due','agent_unknown',s->'unknown');
 analysis_text:=format('COO-01 kural incelemesi. Google senkronizasyonu %s; insan incelemesi bekleyen %s; teknik hata %s; Google yayın sonucu belirsiz %s. Yayımlanmış yanıt sayısı birikimlidir ve günlük yeni yorum sayısı değildir.',
   case when stale then '24 saatten eski veya doğrulanmamış' else '24 saat içinde başarılı' end,human_count,failed_count,unknown_count);
 directions_text:=concat_ws(' ',
   case when human_count>0 then format('%s kayıt Yorum Ekibi tarafından panelde incelensin; ajan yanıtı kendiliğinden yayımlamasın.',human_count) end,
   case when failed_count>0 then format('%s hata kaydı neden ve güncel Google durumu kontrol edilerek teknik takibe alınsın; doğrulamadan yeniden gönderim yapılmasın.',failed_count) end,
   case when unknown_count>0 then format('%s belirsiz yayın kaydı mevcut. Otomatik yeniden yayın kapalı tutulsun; Google yanıtı doğrulansın ve karar sahibine taşınsın.',unknown_count) end,
   case when stale then 'Kaynak taze değil. Günlük yorum sayıları doğrulanmış kaynak yenilenene kadar karar için kullanılmasın.' end,
   case when human_count=0 and failed_count=0 and unknown_count=0 and not stale then 'İstisna yok; rapor olağan Koordinatör kontrolünde yönetime sunulabilir.' end);
 question_text:=case when unknown_count>0
   then 'Belirsiz Google yayın kaydı yeniden gönderilmeden nasıl sonuçlandırılsın? Google yanıtı doğrulansın veya kayıt teknik incelemede tutulsun.'
   when stale then 'Google yorum kaynağı tazelenmeden bu raporla karar alınsın mı?'
   else null end;
 insert into app_private.reporter_reports(period,period_start,period_end,config_version,snapshot,analysis,directions,decision_question,reviewed_at)
 values('live',today,today+1,settings.version,
   jsonb_build_object('title','Nilüfer · Anlık yorum ajanı durum raporu','kind','review_agent_live',
     'generated_at',captured,'timezone','Europe/Istanbul','source_state','verified_agent_records',
     'producer','RAP-01','recipient','COO-01','automation',a,'last_record_change',last_change,
     'analysis_origin','rule_based_coordinator','coordinator_policy_version','COO-REV-1',
     'sections',jsonb_build_array(jsonb_build_object('id','review_agent',
       'name','Yorum ajanı · Nilüfer canlı iş kuyruğu','metrics',metrics,'coverage','complete',
       'source','google_review_office_summary + google_review_work_items · ototr-primary / branch-google-nilufer',
       'limitation','Üretim anındaki ajan iş kayıtlarının durumudur. Birikimli yayın sayısı günlük yayın sayısı veya Google profilindeki toplam yorum sayısı değildir. Eski hata kayıtları yeni hata gibi yorumlanmaz. Müşteri isimleri ve yorum metinleri rapora alınmaz.',
       'config',jsonb_build_object('dimensions',jsonb_build_array('branch'),'goals','[]'::jsonb,'threshold',10,'missing','hold'),
       'rows',jsonb_build_array(jsonb_build_object('branch','branch-google-nilufer','label','OTOTR Nilüfer','region','Bursa','fresh',not stale,'updated_at',captured,'values',vals)),
       'previous_rows','[]'::jsonb))),
   analysis_text,directions_text,question_text,captured) returning id into rid;
 insert into app_private.reporter_events(report_id,actor_id,action,request_id,payload)
   values(rid,p_actor,'live_review',p_request,jsonb_build_object('source','google_review_office_summary','captured_at',captured));
 insert into app_private.reporter_events(report_id,actor_id,action,payload,at)
   values(rid,null,'delegated_coordinator_review',
     jsonb_build_object('agent','COO-01','authorization','explicit_user_request',
       'policy_version','COO-REV-1','analysis_origin','deterministic_rules',
       'scope','Nilüfer canlı Yorum Ajanı durumu','human_publish_authority',false,
       'executive_decision_required',question_text is not null),captured);
 return rid;
end $$;
revoke all on function app_private.reporter_capture_review_agent(uuid,uuid) from public,anon,authenticated;
