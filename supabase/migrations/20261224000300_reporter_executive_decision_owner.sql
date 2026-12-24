-- The Reporter decision owner is an executive role, separate from report
-- review by Operations. Fail closed if the active CEO is ambiguous.
do $$
declare ceo_count integer; ceo_id uuid;
begin
  select count(*),min(id::text)::uuid into ceo_count,ceo_id
  from public.app_users where is_active and role='CEO';
  if ceo_count<>1 then
    raise exception 'Raportör CEO karar sahibi atanamadı: etkin CEO sayısı %',ceo_count;
  end if;
  update app_private.reporter_settings
  set owner_id=ceo_id,version=version+1,updated_at=now()
  where singleton and owner_id is distinct from ceo_id;
end $$;
