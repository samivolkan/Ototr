-- Version matches the migration applied through the Supabase deployment API.
-- An HR/personnel entry without a login cannot receive executable ERP work.
-- Keep the intended role and historical assignments; distinguish pending login
-- from deactivation, and reject only new collaboration/assignment targets.
do $migration$
declare definition text; fn record;
begin
 definition:=pg_get_functiondef('app_private.task2_account_directory(text)'::regprocedure);
 if position('case when u.is_active then ''active'' else ''deactivated'' end' in definition)=0 then raise exception 'Account directory status anchor missing.'; end if;
 definition:=replace(definition,'case when u.is_active then ''active'' else ''deactivated'' end',
  'case when not u.is_active then ''deactivated'' when u.auth_user_id is null then ''invited'' else ''active'' end');
 execute definition;
 definition:=pg_get_functiondef('app_private.task2_validate_assignments(jsonb,uuid,text,text)'::regprocedure);
 definition:=replace(definition,'u.is_active','u.is_active and u.auth_user_id is not null');
 execute definition;
 for fn in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='app_private' and p.proname='task2_handoff_action' and p.prokind='f' loop
  definition:=pg_get_functiondef(fn.oid);
  definition:=replace(definition,'and is_active and coalesce(branch_id::text,''hq'')=scope_name;',
   'and is_active and auth_user_id is not null and coalesce(branch_id::text,''hq'')=scope_name;');
  execute definition;
 end loop;
end;
$migration$;
