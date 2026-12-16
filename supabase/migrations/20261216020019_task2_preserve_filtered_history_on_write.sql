-- Visibility filtering also hides audit entries for deleted tasks from managers.
-- Preserve every filtered record before immutable-history checks. The merge
-- rejects attempts to overwrite hidden IDs and does not expand read access.
do $migration$
declare definition text;
begin
 definition:=pg_get_functiondef('app_private.task2_workspace_gateway(text,jsonb)'::regprocedure);
 if position('if role_name<>''yonetici'' then incoming:=app_private.task2_restore_hidden(previous,shown,incoming); end if;' in definition)=0 then
   raise exception 'TASK2 visibility merge anchor missing.';
 end if;
 definition:=replace(definition,
   'if role_name<>''yonetici'' then incoming:=app_private.task2_restore_hidden(previous,shown,incoming); end if;',
   'incoming:=app_private.task2_restore_hidden(previous,shown,incoming);');
 execute definition;
end;
$migration$;
