-- Runs against configured reporting database; all fixtures are rolled back.
begin;
do $$
declare aid uuid; req uuid:=gen_random_uuid(); d jsonb; rid uuid; snap jsonb; n bigint;
begin
 select u.auth_user_id into strict aid from public.app_users u join app_private.reporter_settings s on s.owner_id=u.id;
 perform set_config('request.jwt.claim.sub',aid::text,true);
 d:=public.office_reporter_live_review(req);rid:=(d->>'created_report_id')::uuid;
 select snapshot into snap from app_private.reporter_reports where id=rid;
 if (select status from app_private.reporter_reports where id=rid)<>'coordinator_pending' then raise exception 'Review gate skipped';end if;
 if snap->>'kind'<>'review_agent_live' or jsonb_array_length(snap->'sections')<>1 then raise exception 'Wrong live source';end if;
 select count(*) into n from public.google_review_work_items where connection_id='ototr-primary' and branch_id='branch-google-nilufer' and kind='reply';
 if (snap#>>'{sections,0,rows,0,values,agent_records}')::bigint<>n then raise exception 'Wrong record count';end if;
 if snap::text like '%reviewer_name%' or snap::text like '%reply_text%' then raise exception 'Personal data leaked';end if;
 d:=public.office_reporter_live_review(req);
 if (d->>'created_report_id')::uuid<>rid then raise exception 'Duplicate request created report';end if;
 if has_function_privilege('anon','public.office_reporter_live_review(uuid)','execute') or has_function_privilege('authenticated','app_private.reporter_capture_review_agent(uuid,uuid)','execute') then raise exception 'Private capture access leaked';end if;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 begin perform public.office_reporter_live_review(gen_random_uuid());raise exception 'Unauthorized capture accepted';exception when insufficient_privilege then null;end;
end $$;
rollback;
select 'PASS live source, coordinator gate, idempotency, privacy and permissions' as checks;
