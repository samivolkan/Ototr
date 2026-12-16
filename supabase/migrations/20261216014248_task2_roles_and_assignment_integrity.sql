-- Version matches the migration applied through the Supabase deployment API.
-- Keep the ERP role map identical across task creation, AI intake, acceptance,
-- delivery and handoff. Finance/reception are employees, never administrators.
create function app_private.task2_effective_role(p_user uuid)
returns text language sql stable security invoker set search_path='' as $$
 select coalesce(k.role,case when u.role in('CEO','GENERAL_MANAGER','BRANCH_MANAGER') then 'yonetici'
   when u.role in('INSPECTION_TECHNICIAN','OPERATIONS','CRM_AGENT','MARKETING','HR','FRANCHISE_SALES','SUPPORT_AGENT','ACADEMY_MANAGER','FINANCE','RECEPTION_STAFF') then 'calisan' else 'izleyici' end)
 from public.app_users u left join app_private.kokpit_roles k on k.user_id=u.id where u.id=p_user and u.is_active
$$;
revoke all on function app_private.task2_effective_role(uuid) from public,anon,authenticated;

create function app_private.task2_account_directory(p_scope text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.full_name,'status',case when u.is_active then 'active' else 'deactivated' end,
  'role',case app_private.task2_effective_role(u.id) when 'yonetici' then 'Owner' when 'calisan' then 'Member' else 'Guest' end) order by u.full_name,u.id),'[]')
 from public.app_users u where coalesce(u.branch_id::text,'hq')=p_scope and (u.is_active or exists(
  select 1 from app_private.task2_workspace w,jsonb_array_elements(coalesce(w.data->'members','[]')) m where w.scope=p_scope and m->>'id'=u.id::text))
$$;
revoke all on function app_private.task2_account_directory(text) from public,anon,authenticated;

create function app_private.task2_validate_assignments(incoming jsonb,p_actor uuid,p_scope text,p_role text)
returns void language plpgsql security invoker set search_path='' as $guard$
declare item jsonb; old_item jsonb; project jsonb; person text; field text; previous jsonb;
begin
 select data into previous from app_private.task2_workspace where scope=p_scope;
 previous:=coalesce(previous,'{}');
 if (select count(*)<>count(distinct t->>'id') from jsonb_array_elements(incoming->'tasks') t)
   or (select count(*)<>count(distinct p->>'id') from jsonb_array_elements(incoming->'projects') p) then
   raise exception 'Görev ve proje kimlikleri tekil olmalı.' using errcode='22023';
 end if;
 for item in select value from jsonb_array_elements(incoming->'tasks') loop
   select value into old_item from jsonb_array_elements(coalesce(previous->'tasks','[]')) where value->>'id'=item->>'id';
   if item is not distinct from old_item then continue; end if;
   select value into project from jsonb_array_elements(incoming->'projects') where value->>'id'=item->>'project';
   if project is null then raise exception 'Görevin projesi bulunamadı.' using errcode='22023'; end if;
   if old_item is null and coalesce(project->'archived'='true',false) then raise exception 'Arşivli projede görev oluşturulamaz.' using errcode='42501'; end if;
   if (old_item is null or item->>'project' is distinct from old_item->>'project') and p_role<>'yonetici'
     and coalesce(project->'private'='true',false) and not coalesce(project->'members','[]') @> to_jsonb(p_actor::text) then
     raise exception 'Bu projede yeni görev oluşturma yetkiniz yok.' using errcode='42501';
   end if;
   if nullif(item->>'assignee','') is not null and (old_item is null or item->'assignee' is distinct from old_item->'assignee') then
     if not exists(select 1 from public.app_users u where u.id::text=item->>'assignee' and u.is_active
       and coalesce(u.branch_id::text,'hq')=p_scope and app_private.task2_effective_role(u.id) in('yonetici','calisan')) then
       raise exception 'Sorumlu aktif bir çalışan veya yönetici olmalı; izleyiciye görev atanamaz.' using errcode='42501';
     end if;
   end if;
   if nullif(item->>'reviewerId','') is not null and (old_item is null or item->'reviewerId' is distinct from old_item->'reviewerId') then
     if not exists(select 1 from public.app_users u where u.id::text=item->>'reviewerId' and u.is_active
       and coalesce(u.branch_id::text,'hq')=p_scope and app_private.task2_effective_role(u.id) in('yonetici','calisan')) then
       raise exception 'Onaylayıcı aktif ve aynı kapsamda bir çalışan olmalı.' using errcode='42501';
     end if;
   end if;
   foreach field in array array['helpers','participants','observers'] loop
     if item?field and (jsonb_typeof(item->field) is distinct from 'array' or jsonb_array_length(item->field)>100) then
       raise exception 'Katılımcı ve gözlemci listesi geçersiz.' using errcode='22023';
     end if;
     if item->field is not distinct from old_item->field then continue; end if;
     for person in select jsonb_array_elements_text(coalesce(item->field,'[]')) loop
       if not exists(select 1 from public.app_users u where u.id::text=person and u.is_active and coalesce(u.branch_id::text,'hq')=p_scope
         and (field='observers' or app_private.task2_effective_role(u.id) in('yonetici','calisan'))) then
         raise exception 'İşbirliği listesinde kapsam dışı, pasif veya uygun olmayan hesap var.' using errcode='42501';
       end if;
     end loop;
   end loop;
   foreach field in array array['due','start'] loop
     if nullif(item->>field,'') is not null then
       if item->>field !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Görev tarihi YYYY-MM-DD biçiminde olmalı.' using errcode='22023'; end if;
       perform (item->>field)::date;
     end if;
   end loop;
   if nullif(item->>'start','') is not null and nullif(item->>'due','') is not null and item->>'start'>item->>'due' then
     raise exception 'Başlangıç tarihi son tarihten sonra olamaz.' using errcode='22023';
   end if;
 end loop;
end;
$guard$;
revoke all on function app_private.task2_validate_assignments(jsonb,uuid,text,text) from public,anon,authenticated;

do $migration$
declare fn record; definition text; old_roles text:='''SUPPORT_AGENT'',''ACADEMY_MANAGER'')';
begin
 for fn in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='app_private' and p.prokind='f' and p.proname in('task2_workspace_dispatch','task2_command_analysis_reserve','task2_assignment_receipt','task2_delivery_action','task2_handoff_action','isler24_dispatch') loop
   definition:=pg_get_functiondef(fn.oid);
   definition:=replace(definition,old_roles,'''SUPPORT_AGENT'',''ACADEMY_MANAGER'',''FINANCE'',''RECEPTION_STAFF'')');
   execute definition;
 end loop;
 definition:=pg_get_functiondef('app_private.task2_workspace_dispatch(text,jsonb)'::regprocedure);
 if position('for x in select value from jsonb_array_elements(incoming->''members'') loop' in definition)=0 then raise exception 'TASK2 validation anchor missing.'; end if;
 definition:=replace(definition,'for x in select value from jsonb_array_elements(incoming->''members'') loop',
   'perform app_private.task2_validate_assignments(incoming,u.id,scope_name,role_name);'||chr(10)||' for x in select value from jsonb_array_elements(incoming->''members'') loop');
 definition:=replace(definition,'''identity'',jsonb_build_object(','''directory'',app_private.task2_account_directory(scope_name),''identity'',jsonb_build_object(');
 -- Existing records may reference a colleague who has since left. Keep that
 -- history, while the assignment guard still rejects every new inactive target.
 definition:=replace(definition,'incoming:=payload->''data'';',
   'incoming:=payload->''data''; select data into previous from app_private.task2_workspace where scope=scope_name; previous:=coalesce(previous,''{}''::jsonb);');
 definition:=replace(definition,'where id::text=x->>''id'' and is_active and coalesce(branch_id::text,''hq'')=scope_name',
   'where id::text=x->>''id'' and (is_active or exists(select 1 from jsonb_array_elements(coalesce(previous->''members'',''[]'')) old where old->>''id''=x->>''id'')) and coalesce(branch_id::text,''hq'')=scope_name');
 definition:=replace(definition,'where id::text=user_key and is_active and coalesce(branch_id::text,''hq'')=scope_name',
   'where id::text=user_key and (is_active or (x?''members'' and exists(select 1 from jsonb_array_elements(coalesce(previous->''projects'',''[]'')) old where old->>''id''=x->>''id'' and old->''members'' @> to_jsonb(user_key))) or (not x?''members'' and exists(select 1 from jsonb_array_elements(coalesce(previous->''tasks'',''[]'')) old where old->>''id''=x->>''id'' and old->''helpers'' @> to_jsonb(user_key)))) and coalesce(branch_id::text,''hq'')=scope_name');
 definition:=replace(definition,'where id::text=x->>''assignee'' and is_active and coalesce(branch_id::text,''hq'')=scope_name',
   'where id::text=x->>''assignee'' and (is_active or exists(select 1 from jsonb_array_elements(coalesce(previous->''tasks'',''[]'')) old where old->>''id''=x->>''id'' and old->''assignee''=x->''assignee'')) and coalesce(branch_id::text,''hq'')=scope_name');
 -- Explicit participants collaborate; observers only read.
 definition:=replace(definition,'and not coalesce(old_task->''helpers'',''[]''::jsonb) @> to_jsonb(actor_id)',
   'and not coalesce(old_task->''helpers'',''[]''::jsonb) @> to_jsonb(actor_id) and not coalesce(old_task->''participants'',''[]''::jsonb) @> to_jsonb(actor_id)');
 definition:=replace(definition,'or coalesce(t->''helpers'',''[]''::jsonb) @> to_jsonb(u.id::text)',
   'or coalesce(t->''helpers'',''[]''::jsonb) @> to_jsonb(u.id::text) or coalesce(t->''participants'',''[]''::jsonb) @> to_jsonb(u.id::text)');
 execute definition;
end;
$migration$;
