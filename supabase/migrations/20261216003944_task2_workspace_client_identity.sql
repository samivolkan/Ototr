-- Version matches the migration applied through the Supabase deployment API.
-- me and per-session member role badges are hydrated from the authenticated
-- ERP directory at startup. They are not shared workspace settings. Preserve
-- their stored values on employee writes so switching accounts cannot require
-- project administrator rights or persist a forged role badge.
do $migration$
declare definition text; marker text:='if role_name<>''yonetici'' then';
begin
  definition:=pg_get_functiondef('app_private.task2_workspace_dispatch(text,jsonb)'::regprocedure);
  if (length(definition)-length(replace(definition,marker,'')))/length(marker)<>1 then
    raise exception 'TASK2 workspace authorization guard differs from the expected version.';
  end if;
  definition:=replace(definition,marker,$replacement$if role_name<>'yonetici' then
   if previous<>'{}'::jsonb then
     incoming:=jsonb_set(incoming,'{me}',coalesce(previous->'me',to_jsonb(u.id::text)));
     if previous?'members' then incoming:=jsonb_set(incoming,'{members}',previous->'members'); end if;
   end if;
$replacement$);
  execute definition;
end;
$migration$;
