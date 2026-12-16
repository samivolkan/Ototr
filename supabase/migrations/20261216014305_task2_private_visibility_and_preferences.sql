-- Version matches the migration applied through the Supabase deployment API.
create table app_private.task2_account_preferences (
 scope text not null, account_id uuid not null references public.app_users(id) on delete cascade,
 data jsonb not null default '{}', updated_at timestamptz not null default now(),
 primary key(scope,account_id), check(jsonb_typeof(data)='object' and octet_length(data::text)<=524288)
);
alter table app_private.task2_account_preferences enable row level security;
revoke all on app_private.task2_account_preferences from public,anon,authenticated;

create function app_private.task2_project_read(p jsonb,actor uuid,manager boolean)
returns boolean language sql immutable security invoker set search_path='' as $$
 select p is not null and (manager or not coalesce(p->'private'='true',false) or coalesce(p->'members','[]') @> to_jsonb(actor::text))
$$;
create function app_private.task2_task_read(t jsonb,w jsonb,actor uuid,manager boolean)
returns boolean language sql immutable security invoker set search_path='' as $$
 select exists(select 1 from jsonb_array_elements(coalesce(w->'projects','[]')) p where p->>'id'=t->>'project')
 and (manager or t->>'creator'=actor::text or t->>'assignee'=actor::text or t->>'reviewerId'=actor::text
 or coalesce(t->'helpers','[]') @> to_jsonb(actor::text) or coalesce(t->'participants','[]') @> to_jsonb(actor::text)
 or coalesce(t->'observers','[]') @> to_jsonb(actor::text)
 or exists(select 1 from jsonb_array_elements(coalesce(w->'projects','[]')) p where p->>'id'=t->>'project' and app_private.task2_project_read(p,actor,manager)))
$$;

create function app_private.task2_visible_workspace(w jsonb,actor uuid,manager boolean)
returns jsonb language plpgsql immutable security invoker set search_path='' as $view$
declare result jsonb:=w; tasks jsonb; projects jsonb; field text; items jsonb;
begin
 if w='{}'::jsonb then return w; end if;
 select coalesce(jsonb_agg(t),'[]') into tasks from jsonb_array_elements(coalesce(w->'tasks','[]')) t where app_private.task2_task_read(t,w,actor,manager);
 select coalesce(jsonb_agg(p),'[]') into projects from jsonb_array_elements(coalesce(w->'projects','[]')) p where app_private.task2_project_read(p,actor,manager)
   or exists(select 1 from jsonb_array_elements(tasks) t where t->>'project'=p->>'id');
 result:=jsonb_set(jsonb_set(result,'{tasks}',tasks),'{projects}',projects);
 foreach field in array array['comments','activity','files','notifs','events','savedViews'] loop
   if not w?field then continue; end if;
   select coalesce(jsonb_agg(x),'[]') into items from jsonb_array_elements(coalesce(w->field,'[]')) x
    where (not x?'task' or x->'task'='null' or exists(select 1 from jsonb_array_elements(tasks) t where t->>'id'=x->>'task'))
      and (not x?'project' or x->'project'='null' or exists(select 1 from jsonb_array_elements(projects) p where p->>'id'=x->>'project'))
      and (field<>'notifs' or manager or nullif(x->>'recipient','') is null or x->>'recipient'=actor::text);
   result:=jsonb_set(result,array[field],items);
 end loop;
 if w?'projOrder' then
   select coalesce(jsonb_agg(x),'[]') into items from jsonb_array_elements(w->'projOrder') x where exists(select 1 from jsonb_array_elements(projects) p where p->>'id'=x#>>'{}');
   result:=jsonb_set(result,'{projOrder}',items);
 end if;
 return result;
end;
$view$;

-- A filtered client cannot erase hidden projects or colleagues' private tasks.
-- Merge by identity while retaining the original collection order.
create function app_private.task2_restore_hidden(previous jsonb,shown jsonb,incoming jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $merge$
declare result jsonb:=incoming; field text; old_items jsonb; shown_items jsonb; new_items jsonb; merged jsonb; added jsonb; old_item jsonb; new_item jsonb;
begin
 foreach field in array array['projects','tasks','comments','activity','files','notifs','events','savedViews'] loop
   if not previous?field then continue; end if;
   old_items:=coalesce(previous->field,'[]'); shown_items:=coalesce(shown->field,'[]'); new_items:=coalesce(incoming->field,'[]'); merged:='[]';
   for old_item in select value from jsonb_array_elements(old_items) loop
     select value into new_item from jsonb_array_elements(new_items) where value->>'id'=old_item->>'id';
     if not exists(select 1 from jsonb_array_elements(shown_items) where value->>'id'=old_item->>'id') then
       if new_item is not null then raise exception 'Görüntüleme yetkiniz olmayan kayıt değiştirilemez.' using errcode='42501'; end if;
       merged:=merged||jsonb_build_array(old_item);
     elsif new_item is not null then merged:=merged||jsonb_build_array(new_item); end if;
   end loop;
   select coalesce(jsonb_agg(x),'[]') into added from jsonb_array_elements(new_items) x where not exists(select 1 from jsonb_array_elements(old_items) old where old->>'id'=x->>'id');
   result:=jsonb_set(result,array[field],case when field='activity' then added||merged else merged||added end);
 end loop;
 if previous?'projOrder' then
   select coalesce(jsonb_agg(x),'[]') into merged from jsonb_array_elements(previous->'projOrder') x where not coalesce(shown->'projOrder','[]') @> jsonb_build_array(x) or coalesce(incoming->'projOrder','[]') @> jsonb_build_array(x);
   select coalesce(jsonb_agg(x),'[]') into added from jsonb_array_elements(coalesce(incoming->'projOrder','[]')) x where not previous->'projOrder' @> jsonb_build_array(x);
   result:=jsonb_set(result,'{projOrder}',merged||added);
 end if;
 return result;
end;
$merge$;

create function app_private.task2_number_new_tasks(incoming jsonb,previous jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $keys$
declare result jsonb:=incoming; item jsonb; project jsonb; prefix text; sequence bigint; counters jsonb:='{}';
begin
 for item in select value from jsonb_array_elements(incoming->'tasks') loop
   if exists(select 1 from jsonb_array_elements(coalesce(previous->'tasks','[]')) old where old->>'id'=item->>'id') then continue; end if;
   if previous='{}' and item->>'id' like 'legacy-%' then continue; end if;
   select value into project from jsonb_array_elements(incoming->'projects') p where p->>'id'=item->>'project';
   prefix:=coalesce(nullif(project->>'key',''),'OTR')||'-';
   if counters?prefix then sequence:=(counters->>prefix)::bigint;
   else
     select greatest(200,coalesce(max(case when substring(old->>'key' from length(prefix)+1) ~ '^[0-9]{1,12}$' then substring(old->>'key' from length(prefix)+1)::bigint end),200)) into sequence
     from jsonb_array_elements(coalesce(previous->'tasks','[]')) old where left(old->>'key',length(prefix))=prefix;
   end if;
   sequence:=sequence+1; counters:=jsonb_set(counters,array[prefix],to_jsonb(sequence),true);
   result:=jsonb_set(result,'{tasks}',(select jsonb_agg(case when t->>'id'=item->>'id' then jsonb_set(t,'{key}',to_jsonb(prefix||sequence)) else t end) from jsonb_array_elements(result->'tasks') t));
 end loop;
 return result;
end;
$keys$;

create function app_private.task2_workspace_gateway(method text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $gateway$
declare actor public.app_users; role_name text; scope_name text; context jsonb; previous jsonb; shown jsonb; incoming jsonb; prefs jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'ERP oturumu gerekli.' using errcode='28000'; end if;
 select * into actor from public.app_users where auth_user_id=auth.uid() and is_active;
 if not found then raise exception 'Aktif ERP hesabı gerekli.' using errcode='42501'; end if;
 role_name:=app_private.task2_effective_role(actor.id); scope_name:=coalesce(actor.branch_id::text,'hq');
 -- Serialize the visibility merge with normal workspace writes and handoffs.
 if method='PUT' then perform 1 from app_private.task2_workspace where scope=scope_name for update; end if;
 context:=app_private.task2_workspace_dispatch('GET'); previous:=context->'data';
 shown:=app_private.task2_visible_workspace(previous,actor.id,role_name='yonetici');
 select data into prefs from app_private.task2_account_preferences where scope=scope_name and account_id=actor.id;
 prefs:=coalesce(prefs,case when previous->>'me'=actor.id::text then previous->'_task2' end,'{}');
 if method='GET' then result:=context;
 elsif method='PUT' then
   if payload->>'version' is distinct from context->>'version' then raise exception 'Çalışma alanı başka kullanıcı tarafından değiştirildi; yenileyip tekrar deneyin.' using errcode='40001'; end if;
   incoming:=payload->'data';
   if jsonb_typeof(incoming) is distinct from 'object' then raise exception 'Geçersiz çalışma alanı.' using errcode='22023'; end if;
   prefs:=coalesce(incoming->'_task2','{}');
   if jsonb_typeof(prefs) is distinct from 'object' or octet_length(prefs::text)>524288 then raise exception 'Kişisel görünüm tercihleri geçersiz.' using errcode='22023'; end if;
   if incoming?'_task2' and incoming-'_task2'-'me'-'members' is not distinct from shown-'_task2'-'me'-'members' then
     insert into app_private.task2_account_preferences(scope,account_id,data) values(scope_name,actor.id,prefs)
       on conflict(scope,account_id) do update set data=excluded.data,updated_at=clock_timestamp();
     return jsonb_set(context,'{data}',jsonb_set(shown,'{_task2}',prefs));
   end if;
   if role_name='izleyici' then
     if not incoming?'_task2' or incoming-'_task2'-'me'-'members' is distinct from shown-'_task2'-'me'-'members' then
       raise exception 'İzleyici görev değişikliği yapamaz.' using errcode='42501';
     end if;
     insert into app_private.task2_account_preferences(scope,account_id,data) values(scope_name,actor.id,prefs)
       on conflict(scope,account_id) do update set data=excluded.data,updated_at=clock_timestamp();
     return jsonb_set(context,'{data}',jsonb_set(shown,'{_task2}',prefs));
   end if;
   if role_name<>'yonetici' then incoming:=app_private.task2_restore_hidden(previous,shown,incoming); end if;
   -- The shared compatibility field is retained unchanged; preferences are per account.
   if previous?'_task2' then incoming:=jsonb_set(incoming,'{_task2}',previous->'_task2'); else incoming:=incoming-'_task2'; end if;
   incoming:=app_private.task2_number_new_tasks(incoming,previous);
   result:=app_private.task2_workspace_dispatch('PUT',jsonb_set(payload,'{data}',incoming));
   insert into app_private.task2_account_preferences(scope,account_id,data) values(scope_name,actor.id,prefs)
    on conflict(scope,account_id) do update set data=excluded.data,updated_at=clock_timestamp();
   shown:=app_private.task2_visible_workspace(result->'data',actor.id,role_name='yonetici');
 else raise exception 'Geçersiz görev işlemi.' using errcode='42501'; end if;
 if shown<>'{}' then shown:=jsonb_set(shown,'{_task2}',prefs); end if;
 result:=jsonb_set(result,'{data}',shown);
 return result||jsonb_build_object('directory',app_private.task2_account_directory(scope_name),'identity',context->'identity');
end;
$gateway$;

revoke all on function app_private.task2_project_read(jsonb,uuid,boolean),app_private.task2_task_read(jsonb,jsonb,uuid,boolean),app_private.task2_visible_workspace(jsonb,uuid,boolean),app_private.task2_restore_hidden(jsonb,jsonb,jsonb) from public,anon,authenticated;
revoke all on function app_private.task2_workspace_dispatch(text,jsonb) from authenticated;
revoke all on function app_private.task2_number_new_tasks(jsonb,jsonb) from public,anon,authenticated;
revoke all on function app_private.task2_workspace_gateway(text,jsonb) from public,anon;
grant execute on function app_private.task2_workspace_gateway(text,jsonb) to authenticated;
create or replace function public.task2_workspace_api(method text,payload jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$select app_private.task2_workspace_gateway(method,payload)$$;
