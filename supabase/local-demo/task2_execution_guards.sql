-- LOCAL REVIEW ONLY. Not applied to a remote database by this change.
-- Canonical transition state is private; the workspace compatibility PUT cannot
-- invent approvals or rewrite proof. No client-selected actor or bypass flag.
create table app_private.task2_execution (
 scope text not null, task_id text not null, state jsonb not null,
 primary key(scope,task_id), check(jsonb_typeof(state)='object')
);
alter table app_private.task2_execution enable row level security;
revoke all on app_private.task2_execution from public,anon,authenticated;
create function app_private.task2_evidence_hash(t jsonb)
returns text language sql immutable security invoker set search_path='' as $$
 select encode(sha256(convert_to((t-'lifecycle'-'status'-'updated'-'completedAt'-'fav'-'order')::text,'UTF8')),'hex')
$$;
create function app_private.task2_controlled(t jsonb,w jsonb)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(t->>'workKind' in ('finance','hr','legal'),false) or exists(
 select 1 from jsonb_array_elements(coalesce(w->'projects','[]')) p where p->>'id'=t->>'project'
 and (p->>'team' in ('finance','hr','legal') or p->>'controlKind' in ('finance','hr','legal')))
$$;
create function app_private.task2_execution_guard(previous jsonb,incoming jsonb,p_scope text)
returns void language plpgsql security invoker set search_path='' as $$
declare old_t jsonb; new_t jsonb; canonical jsonb;
begin
 for old_t in select value from jsonb_array_elements(coalesce(previous->'tasks','[]')) loop
  select value into new_t from jsonb_array_elements(incoming->'tasks') where value->>'id'=old_t->>'id';
  select state into canonical from app_private.task2_execution where scope=p_scope and task_id=old_t->>'id';
  if canonical is not null then
   if new_t is null or new_t->'lifecycle' is distinct from old_t->'lifecycle' or new_t->>'status' is distinct from old_t->>'status'
    or new_t->>'assignee' is distinct from old_t->>'assignee' or new_t->>'reviewerId' is distinct from old_t->>'reviewerId'
    or new_t->>'workKind' is distinct from old_t->>'workKind' then
    raise exception 'İşleyiş yalnız doğrulanmış sunucu işleminden değiştirilebilir.' using errcode='42501'; end if;
   if canonical->>'stage'='closed' and app_private.task2_evidence_hash(new_t) is distinct from app_private.task2_evidence_hash(old_t) then
    raise exception 'Kapalı görevin kanıt kaynağı değiştirilemez.' using errcode='42501'; end if;
  elsif new_t->'lifecycle' is distinct from old_t->'lifecycle' then
   raise exception 'İstemci onay veya işleyiş kanıtı üretemez.' using errcode='42501';
  elsif app_private.task2_controlled(old_t,previous) then
   if new_t is null or new_t->>'status' is distinct from old_t->>'status' or not app_private.task2_controlled(new_t,incoming) then
    raise exception 'Kontrollü görev için bağımsız sunucu onayı gerekli.' using errcode='42501'; end if;
  end if;
 end loop;
 for new_t in select value from jsonb_array_elements(incoming->'tasks') loop
  if not exists(select 1 from jsonb_array_elements(coalesce(previous->'tasks','[]')) t where t->>'id'=new_t->>'id') then
   if new_t?'lifecycle' or (app_private.task2_controlled(new_t,incoming) and new_t->>'status' not in ('todo','backlog')) then
    raise exception 'Yeni kontrollü görev kabul aşamasında başlamalı.' using errcode='42501';end if;
  end if;
 end loop;
end;
$$;
-- Add a guard after the existing scoped visibility merge, before its write.
do $patch$
declare definition text;
begin
 definition:=pg_get_functiondef('app_private.task2_workspace_gateway(text,jsonb)'::regprocedure);
 definition:=replace(definition,'result:=app_private.task2_workspace_dispatch(''PUT'',jsonb_set(payload,''{data}'',incoming));',
 'perform app_private.task2_execution_guard(previous,incoming,scope_name); result:=app_private.task2_workspace_dispatch(''PUT'',jsonb_set(payload,''{data}'',incoming));');
 if position('perform app_private.task2_execution_guard' in definition)=0 then raise exception 'Workspace guard anchor missing';end if;
 execute definition;
end;
$patch$;
create function app_private.task2_execution_action(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $execute$
declare u public.app_users; reviewer public.app_users; assignee public.app_users; scope_name text; w app_private.task2_workspace;
 t jsonb; s jsonb; item jsonb; entries jsonb; stage text; note text; manager boolean; ms bigint; idx integer; last_evidence jsonb;
begin
 if auth.uid() is null then raise exception 'ERP oturumu gerekli.' using errcode='28000';end if;
 select * into u from public.app_users where auth_user_id=auth.uid() and is_active;
 if not found or app_private.task2_effective_role(u.id)='izleyici' then raise exception 'Aktif çalışan hesabı gerekli.' using errcode='42501';end if;
 scope_name:=coalesce(u.branch_id::text,'hq');manager:=app_private.task2_effective_role(u.id)='yonetici';
 select * into w from app_private.task2_workspace where scope=scope_name for update;
 select value,ordinality::int-1 into t,idx from jsonb_array_elements(w.data->'tasks') with ordinality where value->>'id'=p_data->>'taskId';
 if t is null or coalesce((t->>'archived')::boolean,false) or exists(select 1 from jsonb_array_elements(w.data->'projects') p where p->>'id'=t->>'project' and coalesce((p->>'archived')::boolean,false)) or not app_private.task2_task_read(t,w.data,u.id,manager) then raise exception 'Görev erişimi yok.' using errcode='42501';end if;
 select state into s from app_private.task2_execution where scope=scope_name and task_id=t->>'id';
 if p_action='read' then return jsonb_build_object('state',s,'task',t,'workspaceVersion',w.version);end if;
 if coalesce((p_data->>'version')::int,0)<>coalesce((s->>'version')::int,0) then raise exception 'Görev sürümü değişti.' using errcode='40001';end if;
 ms:=floor(extract(epoch from clock_timestamp())*1000);note:=trim(coalesce(p_data->>'note',''));
 select * into assignee from public.app_users where id::text=t->>'assignee' and is_active and coalesce(branch_id::text,'hq')=scope_name;
 if p_action='configure' then
  if not manager and t->>'creator'<>u.id::text then raise exception 'Yapılandırma yetkisi yok.' using errcode='42501';end if;
  if s->>'stage'='closed' then raise exception 'Kapalı iş değiştirilemez.' using errcode='42501';end if;
  select * into reviewer from public.app_users where id::text=p_data->>'reviewerId' and is_active and coalesce(branch_id::text,'hq')=scope_name;
  if reviewer.id is null or reviewer.id=assignee.id or app_private.task2_effective_role(reviewer.id)<>'yonetici' then raise exception 'Bağımsız aktif yönetici gerekli.' using errcode='42501';end if;
  t:=jsonb_set(t,'{reviewerId}',to_jsonb(reviewer.id::text));
  s:=coalesce(s,jsonb_build_object('version',0,'stage','assigned','cycle',1,'assignedAt',ms,'stageEnteredAt',ms,'submissions','[]'::jsonb,'events','[]'::jsonb,'policyVersion','server-calendar-v1'));
 elsif s is null then raise exception 'Önce bağımsız onaylayıcı yapılandırılmalı.' using errcode='42501';
 else
  stage:=s->>'stage';
  if p_action='accept' then
   if t->>'assignee' is distinct from u.id::text or assignee.id is null or stage<>'assigned' then raise exception 'Kabul yetkisi veya aşaması geçersiz.' using errcode='42501';end if;
   s:=s||jsonb_build_object('stage','working','acceptedAt',ms,'workStartedAt',ms);t:=jsonb_set(t,'{status}','"progress"');
  elsif p_action='submit' then
   if t->>'assignee' is distinct from u.id::text or assignee.id is null or stage not in ('working','correction') or length(note) not between 1 and 4000 then raise exception 'Teslim yetkisi, aşaması veya güncel kanıt geçersiz.' using errcode='42501';end if;
   item:=jsonb_build_object('id',t->>'id'||':'||(s->>'version'),'revision',app_private.task2_evidence_hash(t),'by',u.id,'at',ms,'note',note);
   s:=s||jsonb_build_object('stage','review','submittedAt',ms,'submissions',s->'submissions'||jsonb_build_array(item));t:=jsonb_set(t,'{status}','"review"');
  elsif p_action in ('approve','return') then
   if not manager or t->>'reviewerId' is distinct from u.id::text or t->>'assignee'=u.id::text or stage<>'review' or length(note) not between 1 and 4000 then raise exception 'Bağımsız yönetici onayı gerekli.' using errcode='42501';end if;
   last_evidence:=s->'submissions'->-1;
   if p_action='approve' then
    if last_evidence is null or last_evidence->>'revision' is distinct from app_private.task2_evidence_hash(t) then raise exception 'Teslim kanıtı güncel değil.' using errcode='42501';end if;
    s:=s||jsonb_build_object('stage','closed','approvedBy',u.id,'approvedAt',ms,'closedAt',ms);t:=t||jsonb_build_object('status','done','completedAt',ms);
   else
    s:=s||jsonb_build_object('stage','correction','correctionAt',ms,'returnReason',note);t:=jsonb_set(t,'{status}','"progress"');
   end if;
  else raise exception 'Geçersiz işleyiş işlemi.' using errcode='22023';end if;
 end if;
 s:=s||jsonb_build_object('version',coalesce((s->>'version')::int,0)+1,'stageEnteredAt',ms,
 'events',coalesce(s->'events','[]')||jsonb_build_array(jsonb_build_object('action',p_action,'by',u.id,'at',ms,'note',note)));
 insert into app_private.task2_execution(scope,task_id,state) values(scope_name,t->>'id',s) on conflict(scope,task_id) do update set state=excluded.state;
 t:=t||jsonb_build_object('lifecycle',s,'updated',ms);
 update app_private.task2_workspace set data=jsonb_set(data,array['tasks',idx::text],t),version=version+1,updated_at=clock_timestamp(),updated_by=u.id where scope=scope_name;
 return jsonb_build_object('state',s,'task',t,'workspaceVersion',w.version+1);
end;
$execute$;
revoke all on function app_private.task2_execution_action(text,jsonb) from public,anon;
grant execute on function app_private.task2_execution_action(text,jsonb) to authenticated;
create function public.task2_execution_action(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$select app_private.task2_execution_action(p_action,p_data)$$;
revoke all on function public.task2_execution_action(text,jsonb) from public,anon;
grant execute on function public.task2_execution_action(text,jsonb) to authenticated;

-- Restricted evidence is authorized against CURRENT responsibility, not the
-- historical uploader/creator or stale membership in a task's private project.
create function app_private.task2_attachment_access(p_task_id text,p_attachment_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.app_users; w jsonb; t jsonb; a jsonb; manager boolean;
begin
 select * into u from public.app_users where auth_user_id=auth.uid() and is_active;
 if u.id is null then raise exception 'Aktif oturum gerekli.' using errcode='42501';end if;
 manager:=app_private.task2_effective_role(u.id)='yonetici';
 select data into w from app_private.task2_workspace where scope=coalesce(u.branch_id::text,'hq');
 select value into t from jsonb_array_elements(coalesce(w->'tasks','[]')) where value->>'id'=p_task_id;
 if t is null or not app_private.task2_task_read(t,w,u.id,manager) or not coalesce((manager or t->>'assignee'=u.id::text or t->>'reviewerId'=u.id::text),false) then
  raise exception 'Kısıtlı dosya erişimi yok veya devirle sona erdi.' using errcode='42501';end if;
 select value into a from jsonb_array_elements(coalesce(t->'attachments','[]')) where value->>'id'=p_attachment_id;
 if a is null then raise exception 'Dosya bulunamadı.' using errcode='22023';end if;
 return a;
end;
$$;
revoke all on function app_private.task2_attachment_access(text,text) from public,anon;
grant execute on function app_private.task2_attachment_access(text,text) to authenticated;
create function public.task2_attachment_access(p_task_id text,p_attachment_id text)
returns jsonb language sql security invoker set search_path='' as $$select app_private.task2_attachment_access(p_task_id,p_attachment_id)$$;
revoke all on function public.task2_attachment_access(text,text) from public,anon;
grant execute on function public.task2_attachment_access(text,text) to authenticated;
revoke all on function app_private.task2_execution_guard(jsonb,jsonb,text) from public,anon,authenticated;
