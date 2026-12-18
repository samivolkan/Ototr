-- Existing associations remain history when HR transfers an account. New
-- assignment targets still pass the active/login/role/scope validator.
-- This migration changes no business record, membership or account privilege.
do $migration$
declare
 definition text;
 old_members text:=$old$where id::text=x->>'id' and (is_active or exists(select 1 from jsonb_array_elements(coalesce(previous->'members','[]')) old where old->>'id'=x->>'id')) and coalesce(branch_id::text,'hq')=scope_name$old$;
 new_members text:=$new$where id::text=x->>'id' and ((is_active and coalesce(branch_id::text,'hq')=scope_name) or exists(select 1 from jsonb_array_elements(coalesce(previous->'members','[]')) old where old->>'id'=x->>'id')) /* task2_transferred_person_history */$new$;
 old_links text:=$old$where id::text=user_key and (is_active or (x?'members' and exists(select 1 from jsonb_array_elements(coalesce(previous->'projects','[]')) old where old->>'id'=x->>'id' and old->'members' @> to_jsonb(user_key))) or (not x?'members' and exists(select 1 from jsonb_array_elements(coalesce(previous->'tasks','[]')) old where old->>'id'=x->>'id' and old->'helpers' @> to_jsonb(user_key)))) and coalesce(branch_id::text,'hq')=scope_name$old$;
 new_links text:=$new$where id::text=user_key and ((is_active and coalesce(branch_id::text,'hq')=scope_name) or (x?'members' and exists(select 1 from jsonb_array_elements(coalesce(previous->'projects','[]')) old where old->>'id'=x->>'id' and old->'members' @> to_jsonb(user_key))) or (not x?'members' and exists(select 1 from jsonb_array_elements(coalesce(previous->'tasks','[]')) old where old->>'id'=x->>'id' and old->'helpers' @> to_jsonb(user_key))))$new$;
 old_assignee text:=$old$where id::text=x->>'assignee' and (is_active or exists(select 1 from jsonb_array_elements(coalesce(previous->'tasks','[]')) old where old->>'id'=x->>'id' and old->'assignee'=x->'assignee')) and coalesce(branch_id::text,'hq')=scope_name$old$;
 new_assignee text:=$new$where id::text=x->>'assignee' and ((is_active and coalesce(branch_id::text,'hq')=scope_name) or exists(select 1 from jsonb_array_elements(coalesce(previous->'tasks','[]')) old where old->>'id'=x->>'id' and old->'assignee'=x->'assignee'))$new$;
begin
 definition:=replace(pg_get_functiondef('app_private.task2_workspace_dispatch(text,jsonb)'::regprocedure),chr(13)||chr(10),chr(10));
 if position('task2_transferred_person_history' in definition)>0 then return;end if;
 if array_length(string_to_array(definition,old_members),1)<>2 or array_length(string_to_array(definition,old_links),1)<>3 or array_length(string_to_array(definition,old_assignee),1)<>2 then
   raise exception 'TASK2 history validation changed; migration not applied.';
 end if;
 definition:=replace(replace(replace(definition,old_members,new_members),old_links,new_links),old_assignee,new_assignee);
 execute definition;
end;
$migration$;
