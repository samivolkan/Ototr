begin;
do $$
declare r app_private.reporter_reports; aid uuid; result jsonb;
begin
 select * into r from app_private.reporter_reports order by created_at desc limit 1;
 update app_private.reporter_reports set reviewed_by=null,reviewed_at=now() where id=r.id returning * into r;
 insert into app_private.reporter_events(report_id,action,payload,at) values(r.id,'delegated_coordinator_review','{"agent":"COO-01","authorization":"explicit_user_request"}',r.reviewed_at);
 if not app_private.reporter_review_valid(r) then raise exception 'Audited delegated review rejected';end if;
 r.reviewed_at:=null;
 if app_private.reporter_review_valid(r) then raise exception 'Missing review accepted';end if;
 r.reviewed_at:=now()+interval '1 day';
 if app_private.reporter_review_valid(r) then raise exception 'Unaudited review accepted';end if;
 if has_function_privilege('authenticated','app_private.reporter_review_valid(app_private.reporter_reports)','execute')
 or has_table_privilege('authenticated','app_private.reporter_events','insert') then raise exception 'Delegation audit can be forged';end if;
 select u.auth_user_id into strict aid from public.app_users u join app_private.reporter_settings s on s.owner_id=u.id;
 perform set_config('request.jwt.claim.sub',aid::text,true);
 result:=public.office_reporter('add_action',jsonb_build_object('id',r.id,'version',r.version,'title','Rollback-only delegated action test','assignee','Test coordinator','due_date','2026-11-30'),gen_random_uuid());
 if not exists(select 1 from app_private.reporter_actions where report_id=r.id and title='Rollback-only delegated action test') then raise exception 'Delegated followup rejected';end if;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 begin
 perform public.office_reporter('read','{}',null);
 raise exception 'Unauthorized access accepted';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
select 'PASS delegated audit, timestamp, private access, followup and unauthorized gates' checks;
