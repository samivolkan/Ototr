-- Delegated agent reviews remain distinct from human approval. Only private audited events qualify.
create or replace function app_private.reporter_review_valid(r app_private.reporter_reports)
returns boolean language sql stable set search_path='' as $$
 select r.reviewed_at is not null and (
 (r.reviewed_by is not null and exists(select 1 from public.app_users u where u.id=r.reviewed_by and u.is_active))
 or (r.reviewed_by is null and exists(select 1 from app_private.reporter_events e
 where e.report_id=r.id and e.action='delegated_coordinator_review' and e.actor_id is null
 and e.at=r.reviewed_at and e.payload->>'agent'='COO-01'
 and e.payload->>'authorization'='explicit_user_request'))
 );
$$;
revoke all on function app_private.reporter_review_valid(app_private.reporter_reports) from public,anon,authenticated;
do $$
declare definition text;
begin
 select pg_get_functiondef('public.office_reporter(text,jsonb,uuid)'::regprocedure) into definition;
 if position('report.reviewed_by is null or not exists(select 1 from public.app_users where id=report.reviewed_by and is_active)' in definition)=0
 or position('if report.reviewed_by is null then' in definition)=0 then
 raise exception 'Reporter review guards changed; inspect before migrating'; end if;
 definition:=replace(definition,'report.reviewed_by is null or not exists(select 1 from public.app_users where id=report.reviewed_by and is_active)','not app_private.reporter_review_valid(report)');
 definition:=replace(definition,'if report.reviewed_by is null then','if not app_private.reporter_review_valid(report) then');
 execute definition;
end $$;
