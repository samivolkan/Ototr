-- Prepared only. No automatic backfill of private identifiers or project/branch guesses.
create table public.seo_branch_mappings (
 id text primary key check(id in ('nilufer','inegol','gebze')),
 name text not null, domain text not null check(domain='ototr.com'),
 page_url text not null unique, branch_id uuid, project_id uuid references public.task_projects(id),
 gbp_location text, gsc_property text, ga4_property text,
 verified_at timestamptz, verified_by uuid, evidence text,
 check(verified_at is null or (verified_by is not null and length(evidence)>10))
);
insert into public.seo_branch_mappings(id,name,domain,page_url) values
 ('nilufer','Nilüfer','ototr.com','https://ototr.com/bursa/nilufer/oto-ekspertiz'),
 ('inegol','İnegöl','ototr.com','https://ototr.com/bursa/inegol/oto-ekspertiz'),
 ('gebze','Gebze','ototr.com','https://ototr.com/kocaeli/gebze/oto-ekspertiz');

create function app_private.seo_pipeline_access(mapping text) returns boolean
 language sql stable security definer set search_path=public,app_private,pg_temp as $$
 select auth.uid() is not null and exists(select 1 from seo_branch_mappings m where m.id=mapping and
 (exists(select 1 from google_business_connections c where c.id='ototr-primary' and c.connected_by=auth.uid())
 or (m.project_id is not null and app_private.task_can_access_project(m.project_id))))
$$;

create table public.seo_source_snapshots (
 mapping_id text references public.seo_branch_mappings(id), source text check(source in ('gsc','ga4','gbp','ads')),
 payload jsonb, last_success_at timestamptz, last_attempt_at timestamptz, last_error text,
 primary key(mapping_id,source), check(payload is null or payload->>'mode'='api')
);
create table public.seo_operation_leases(mapping_id text references public.seo_branch_mappings(id),operation text,until_at timestamptz not null,primary key(mapping_id,operation));
alter table public.seo_operation_leases enable row level security;
revoke all on public.seo_operation_leases from public,anon,authenticated;
create function public.seo_claim_operation(p_mapping text,p_operation text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare n integer;
begin
 if p_operation not in ('audit','gsc') then raise exception 'INVALID_OPERATION'; end if;
 insert into seo_operation_leases values(p_mapping,p_operation,now()+interval '5 minutes')
 on conflict(mapping_id,operation) do update set until_at=excluded.until_at where seo_operation_leases.until_at<=now();
 get diagnostics n=row_count;return n=1;
end $$;
revoke all on function public.seo_claim_operation(text,text) from public,anon,authenticated;
grant execute on function public.seo_claim_operation(text,text) to service_role;
create table public.seo_audit_runs (
 id uuid primary key default gen_random_uuid(), mapping_id text not null references public.seo_branch_mappings(id),
 url text not null, provider text not null, version text not null, status text not null check(status in ('success','failed')),
 checks jsonb not null default '[]', error text, created_at timestamptz not null default now(),
 actor_id uuid not null
);
create table public.seo_findings (
 id uuid primary key default gen_random_uuid(), mapping_id text not null references public.seo_branch_mappings(id),
 url text not null, rule text not null, state text not null default 'open' check(state in ('open','applied','awaiting_verification','verified')),
 live_result text not null default 'fail' check(live_result in ('pass','fail','unknown')),
 index_state text not null default 'not_checked' check(index_state='not_checked'),
 evidence jsonb not null, explanation text not null, verify text not null, source text not null,
 task_id uuid references public.task_tasks(id), last_run_id uuid references public.seo_audit_runs(id),
 applied_at timestamptz, verified_at timestamptz, updated_at timestamptz not null default now(),
 unique(mapping_id,url,rule)
);
create table public.seo_finding_events (
 id uuid primary key default gen_random_uuid(), finding_id uuid not null references public.seo_findings(id),
 kind text not null, evidence jsonb not null, actor_id uuid, created_at timestamptz not null default now()
);
create table public.seo_local_imports (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null, mapping_id text not null references public.seo_branch_mappings(id),
 local_id text not null, snapshot jsonb not null, task_id uuid not null references public.task_tasks(id),
 created_at timestamptz not null default now(), unique(owner_id,local_id)
);

alter table public.seo_branch_mappings enable row level security;
alter table public.seo_source_snapshots enable row level security;
alter table public.seo_audit_runs enable row level security;
alter table public.seo_findings enable row level security;
alter table public.seo_finding_events enable row level security;
alter table public.seo_local_imports enable row level security;
revoke all on public.seo_branch_mappings,public.seo_source_snapshots,public.seo_audit_runs,public.seo_findings,public.seo_finding_events,public.seo_local_imports from anon,authenticated;
grant select on public.seo_branch_mappings,public.seo_source_snapshots,public.seo_audit_runs,public.seo_findings,public.seo_finding_events,public.seo_local_imports to authenticated;
grant all on public.seo_branch_mappings,public.seo_source_snapshots,public.seo_audit_runs,public.seo_findings,public.seo_finding_events,public.seo_local_imports to service_role;
create policy seo_mapping_read on public.seo_branch_mappings for select to authenticated using(app_private.seo_pipeline_access(id));
create policy seo_source_read on public.seo_source_snapshots for select to authenticated using(app_private.seo_pipeline_access(mapping_id));
create policy seo_run_read on public.seo_audit_runs for select to authenticated using(app_private.seo_pipeline_access(mapping_id));
create policy seo_finding_read on public.seo_findings for select to authenticated using(app_private.seo_pipeline_access(mapping_id));
create policy seo_event_read on public.seo_finding_events for select to authenticated using(exists(select 1 from public.seo_findings f where f.id=finding_id and app_private.seo_pipeline_access(f.mapping_id)));
create policy seo_import_read on public.seo_local_imports for select to authenticated using(owner_id=auth.uid() and app_private.seo_pipeline_access(mapping_id));

-- Called exclusively by the server after a bounded, non-demo fetch. One transaction per audit.
create function public.seo_record_audit(p_mapping text,p_actor uuid,p_status text,p_checks jsonb,p_error text default null)
 returns uuid language plpgsql security definer set search_path=public,app_private,pg_temp as $$
declare m seo_branch_mappings; r uuid; c jsonb; f seo_findings;
begin
 select * into strict m from seo_branch_mappings where id=p_mapping for update;
 if m.verified_at is null then raise exception 'MAPPING_UNVERIFIED'; end if;
 if p_status not in ('success','failed') or jsonb_typeof(p_checks)<>'array' then raise exception 'INVALID_AUDIT'; end if;
 if p_status='success' and (jsonb_array_length(p_checks)<>6 or p_error is not null) then raise exception 'INCOMPLETE_AUDIT'; end if;
 if p_status='success' and (select count(distinct x->>'rule') from jsonb_array_elements(p_checks) x where x->>'rule' in ('title','description','canonical','heading','meta-indexability','header-indexability') and x->>'result' in ('pass','fail'))<>6 then raise exception 'INVALID_RULES'; end if;
 insert into seo_audit_runs(mapping_id,url,provider,version,status,checks,error,actor_id)
 values(m.id,m.page_url,'ototr-static-pilot','1.0.0',p_status,p_checks,p_error,p_actor) returning id into r;
 if p_status='failed' then
  insert into seo_finding_events(finding_id,kind,evidence,actor_id) select id,'check_failed',jsonb_build_object('run_id',r,'error',p_error),p_actor from seo_findings where mapping_id=m.id;
  return r; -- Never close a finding on fetch failure.
 end if;
 for c in select value from jsonb_array_elements(p_checks) loop
  if c->>'result'='fail' then
   insert into seo_findings(mapping_id,url,rule,evidence,explanation,verify,source,last_run_id)
   values(m.id,m.page_url,c->>'rule',c->'evidence',c->>'explanation',c->>'verify',c->>'source',r)
   on conflict(mapping_id,url,rule) do update set live_result='fail',state=case when seo_findings.state='verified' then 'open' when seo_findings.state='applied' then 'awaiting_verification' else seo_findings.state end,
    evidence=excluded.evidence,last_run_id=r,verified_at=null,updated_at=now()
   returning * into f;
  else
   update seo_findings set live_result='pass',state=case when state in ('applied','awaiting_verification') then 'verified' else state end,
    verified_at=case when state in ('applied','awaiting_verification') then now() else verified_at end,evidence=c->'evidence',last_run_id=r,updated_at=now()
   where mapping_id=m.id and url=m.page_url and rule=c->>'rule' returning * into f;
  end if;
  if f.id is not null then insert into seo_finding_events(finding_id,kind,evidence,actor_id) values(f.id,'live_'||(c->>'result'),jsonb_build_object('run_id',r,'check',c),p_actor); end if;
 end loop;
 return r;
end $$;
revoke all on function public.seo_record_audit(text,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.seo_record_audit(text,uuid,text,jsonb,text) to service_role;

-- Use the existing Task creation function; do not bypass assignment or project permissions.
create function public.seo_link_task(p_finding uuid,p_category uuid) returns uuid
 language plpgsql security definer set search_path=public,app_private,pg_temp as $$
declare f seo_findings; m seo_branch_mappings; t task_tasks;
begin
 select * into strict f from seo_findings where id=p_finding for update;
 select * into strict m from seo_branch_mappings where id=f.mapping_id;
 if not app_private.seo_pipeline_access(m.id) or m.project_id is null or not app_private.task_can_access_project(m.project_id) then raise exception 'PROJECT_ACCESS_REQUIRED' using errcode='42501'; end if;
 if m.verified_at is null or not exists(select 1 from task_projects p where p.id=m.project_id and p.branch_id is not distinct from m.branch_id and p.archived_at is null) then raise exception 'PROJECT_BRANCH_MISMATCH'; end if;
 if f.task_id is not null then return f.task_id; end if;
 select * into t from public.create_task_for_project(m.project_id,p_category,'SEO · '||m.name||' · '||f.rule,f.explanation||E'\nURL: '||f.url||E'\nDoğrulama: '||f.verify,'medium');
 update seo_findings set task_id=t.id,updated_at=now() where id=f.id;
 insert into seo_finding_events(finding_id,kind,evidence,actor_id) values(f.id,'task_linked',jsonb_build_object('task_id',t.id),auth.uid());
 return t.id;
end $$;
revoke all on function public.seo_link_task(uuid,uuid) from public,anon;
grant execute on function public.seo_link_task(uuid,uuid) to authenticated;

create function public.seo_mark_applied(p_finding uuid,p_note text) returns void
 language plpgsql security definer set search_path=public,app_private,pg_temp as $$
declare f seo_findings;
begin
 select * into strict f from seo_findings where id=p_finding for update;
 if not app_private.seo_pipeline_access(f.mapping_id) or f.task_id is null or not app_private.task_can_mutate(f.task_id) then raise exception 'TASK_ACCESS_REQUIRED' using errcode='42501'; end if;
 if length(trim(p_note))<10 or length(p_note)>3000 then raise exception 'CHANGE_EVIDENCE_REQUIRED'; end if;
 update seo_findings set state='applied',applied_at=now(),verified_at=null,updated_at=now() where id=f.id;
 insert into seo_finding_events(finding_id,kind,evidence,actor_id) values(f.id,'applied',jsonb_build_object('note',p_note),auth.uid());
end $$;
revoke all on function public.seo_mark_applied(uuid,text) from public,anon;
grant execute on function public.seo_mark_applied(uuid,text) to authenticated;

create function public.seo_import_local(p_mapping text,p_category uuid,p_snapshot jsonb) returns uuid
 language plpgsql security definer set search_path=public,app_private,pg_temp as $$
declare m seo_branch_mappings; old seo_local_imports; t task_tasks; local_key text;
begin
 local_key:=p_snapshot->>'id';
 if auth.uid() is null or not app_private.seo_pipeline_access(p_mapping) then raise exception 'ACCESS_REQUIRED' using errcode='42501'; end if;
 if local_key is null or length(local_key)>100 or length(p_snapshot::text)>100000 or nullif(trim(p_snapshot->>'task'),'') is null then raise exception 'INVALID_SNAPSHOT'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||local_key,0));
 select * into old from seo_local_imports where owner_id=auth.uid() and local_id=local_key;
 if old.id is not null then
  if old.snapshot<>p_snapshot or old.mapping_id<>p_mapping then raise exception 'IMPORT_CONFLICT_LOCAL_DATA_PRESERVED'; end if;
  return old.task_id;
 end if;
 select * into strict m from seo_branch_mappings where id=p_mapping;
 if m.verified_at is null or m.project_id is null or not app_private.task_can_access_project(m.project_id) or not exists(select 1 from task_projects where id=m.project_id and branch_id is not distinct from m.branch_id and archived_at is null) then raise exception 'PROJECT_BRANCH_MISMATCH'; end if;
 select * into t from public.create_task_for_project(m.project_id,p_category,left(p_snapshot->>'task',200),'Yerel SEO kaydı aktarıldı. Tam sürüm ve geçmiş SEO aktarım kaydında saklanır.','medium');
 insert into seo_local_imports(owner_id,mapping_id,local_id,snapshot,task_id) values(auth.uid(),m.id,local_key,p_snapshot,t.id);
 return t.id;
end $$;
revoke all on function public.seo_import_local(text,uuid,jsonb) from public,anon;
grant execute on function public.seo_import_local(text,uuid,jsonb) to authenticated;
