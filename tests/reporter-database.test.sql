-- Integration checks use the configured owner and always roll back all test changes.
begin;
do $$
declare actor uuid; d jsonb; r jsonb; req uuid:=gen_random_uuid(); caught boolean; before_count bigint;
begin
 select u.auth_user_id into strict actor from public.app_users u join app_private.reporter_settings s on s.owner_id=u.id;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 d:=public.office_reporter();
 if d->>'is_owner'<>'true' then raise exception 'Owner check failed';end if;
 perform app_private.reporter_validate_config(d->'config');
 select count(*) into before_count from app_private.reporter_reports;
 perform app_private.reporter_tick();perform app_private.reporter_tick();
 if (select count(*) from app_private.reporter_reports)<>before_count then raise exception 'Schedule deduplication failed';end if;
 select to_jsonb(q) into r from app_private.reporter_reports q where status='coordinator_pending' and period<>'live' order by created_at desc limit 1;
 if r is null then raise exception 'Pending report required for regression test';end if;
 caught:=false;
 begin perform public.office_reporter('present',jsonb_build_object('id',r->>'id','version',r->'version'),gen_random_uuid());exception when others then caught:=true;end;
 if not caught then raise exception 'Review gate bypassed';end if;
 perform public.office_reporter('return',jsonb_build_object('id',r->>'id','version',r->'version','note','TEST: source freshness must be checked'),gen_random_uuid());
 select to_jsonb(q) into r from app_private.reporter_reports q where id=(r->>'id')::uuid;
 perform public.office_reporter('refresh_sources',jsonb_build_object('id',r->>'id','version',r->'version'),gen_random_uuid());
 select to_jsonb(q) into r from app_private.reporter_reports q where id=(r->>'id')::uuid;
 if r->>'status'<>'coordinator_pending' or r->>'reviewed_at' is not null then raise exception 'Source refresh did not reset review';end if;
 d:=public.office_reporter('review',jsonb_build_object('id',r->>'id','version',r->'version','analysis','TEST analysis with missing source evidence','directions','TEST direction only','question','TEST decision question'),req);
 d:=public.office_reporter('review',jsonb_build_object('id',r->>'id','version',r->'version','analysis','TEST analysis with missing source evidence','directions','TEST direction only','question','TEST decision question'),req);
 if (select version from app_private.reporter_reports where id=(r->>'id')::uuid)<>(r->>'version')::int+1 then raise exception 'Idempotency failed';end if;
 select to_jsonb(q) into r from app_private.reporter_reports q where id=(r->>'id')::uuid;
 perform public.office_reporter('add_action',jsonb_build_object('id',r->>'id','version',r->'version','title','TEST verify source','assignee','TEST team','due_date',current_date+1),gen_random_uuid());
 select to_jsonb(q) into r from app_private.reporter_reports q where id=(r->>'id')::uuid;
 update app_private.reporter_reports set snapshot=jsonb_set(snapshot,'{sections,0,config,missing}','"hold"') where id=(r->>'id')::uuid;
 caught:=false;begin perform public.office_reporter('present',jsonb_build_object('id',r->>'id','version',r->'version'),gen_random_uuid());exception when others then caught:=true;end;
 if not caught then raise exception 'Missing data hold bypassed';end if;
 update app_private.reporter_reports set snapshot=jsonb_set(snapshot,'{sections,0,config,missing}','"flag"') where id=(r->>'id')::uuid;
 perform public.office_reporter('present',jsonb_build_object('id',r->>'id','version',r->'version'),gen_random_uuid());
 select to_jsonb(q) into r from app_private.reporter_reports q where id=(r->>'id')::uuid;
 if r->>'status'<>'decision_pending' then raise exception 'Decision not pending';end if;
 perform public.office_reporter('decide',jsonb_build_object('id',r->>'id','version',r->'version','decision','TEST approved with evidence'),gen_random_uuid());
 if (select status from app_private.reporter_reports where id=(r->>'id')::uuid)<>'decided' then raise exception 'Decision not stored';end if;
 caught:=false;begin perform public.office_reporter('save',jsonb_build_object('version',-1,'config',d->'config'),gen_random_uuid());exception when others then caught:=true;end;
 if not caught then raise exception 'Stale configuration accepted';end if;
 insert into app_private.reporter_reports(period,period_start,period_end,created_at,status,snapshot,config_version)
 values('daily','1999-12-31','2000-01-01','2000-01-01','decision_pending','{"sections":[]}',1);
 insert into app_private.reporter_reports(period,period_start,period_end,status,snapshot,config_version)
 select 'daily','2000-01-01'::date+i,'2000-01-02'::date+i,'management_presented','{"sections":[]}'::jsonb,1 from generate_series(0,90) i;
 d:=public.office_reporter();
 if not exists(select 1 from jsonb_array_elements(d->'reports') x where x->>'period_start'='1999-12-31') then raise exception 'Old pending decision disappeared';end if;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 caught:=false;begin perform public.office_reporter();exception when insufficient_privilege then caught:=true;end;
 if not caught then raise exception 'Unauthorized read accepted';end if;
 if has_function_privilege('anon','public.office_reporter(text,jsonb,uuid)','execute') or has_table_privilege('authenticated','app_private.reporter_reports','select') then raise exception 'Private access leaked';end if;
end $$;
rollback;
select 'PASS: owner, schedule deduplication, coordinator gate, source refresh, idempotency, action, missing-data hold, decision, stale version, unauthorized read, private grants; test writes rolled back' as checks;
