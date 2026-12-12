do $migration$
declare
  definition text := pg_get_functiondef('app_private.isler24_dispatch(text,text,bigint,jsonb)'::regprocedure);
  original text := $needle$from public.app_users where is_active and coalesce(branch_id::text,'hq')=scope_name),'[]'::jsonb)$needle$;
  filtered text := $replacement$from public.app_users where is_active
    and coalesce(branch_id::text,'hq')=scope_name
    and coalesce(email,'') not ilike '%@ototr.test'
    and full_name not in ('Demo Merkez Finans','Demo Şube Yöneticisi')),'[]'::jsonb)$replacement$;
begin
  if position(filtered in definition) > 0 then return; end if;
  if (length(definition) - length(replace(definition, original, ''))) <> length(original) then
    raise exception 'Görev Takip üye dizini sorgusu beklenen biçimde değil';
  end if;
  execute replace(definition, original, filtered);
end
$migration$;
