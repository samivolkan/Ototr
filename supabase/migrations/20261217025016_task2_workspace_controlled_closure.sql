-- Preserve historical closed records and ordinary edits. New closure belongs
-- to the existing evidence/review RPC, never a generic workspace payload.
-- No business rows, roles or grants are changed by this migration.
do $migration$
declare
 definition text;
 anchor text:='   if item is not distinct from old_item then continue; end if;';
 guard text:=$guard$
   -- task2_delivery_required_for_closure
   if item->>'status'='done' and (old_item is null or old_item->>'status' is distinct from 'done') then
     raise exception 'Görevi teslim, bağımsız inceleme ve yönetici kapanışı üzerinden kapatın.' using errcode='42501';
   end if;
$guard$;
begin
 definition:=replace(pg_get_functiondef('app_private.task2_validate_assignments(jsonb,uuid,text,text)'::regprocedure),chr(13)||chr(10),chr(10));
 if position('task2_delivery_required_for_closure' in definition)>0 then return; end if;
 if array_length(string_to_array(definition,anchor),1)<>2 then
   raise exception 'TASK2 closure validation anchor changed; migration not applied.';
 end if;
 execute replace(definition,anchor,anchor||chr(10)||guard);
end;
$migration$;
