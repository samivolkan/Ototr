-- Version matches the migration applied through the Supabase deployment API.
-- Only a small re-encoded thumbnail is retained. Full images and EXIF never
-- enter the shared workspace JSON. Personnel/account authority stays in ERP.
create table app_private.employee_profile_photos (
  account_id uuid primary key references public.app_users(id) on delete cascade,
  image text,
  version bigint not null default 1 check(version > 0),
  updated_at timestamptz not null default now(),
  constraint profile_photo_size check(image is null or octet_length(image) between 100 and 100000)
);
alter table app_private.employee_profile_photos enable row level security;
revoke all on app_private.employee_profile_photos from public,anon,authenticated;

create function app_private.task2_profile_photo_dispatch(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor public.app_users; result jsonb; target uuid; current_version bigint; next_image text; photo_bytes bytea;
begin
  if auth.uid() is null then raise exception 'ERP oturumu gerekli.' using errcode='28000'; end if;
  select * into actor from public.app_users where auth_user_id=auth.uid() and is_active;
  if not found then raise exception 'Aktif ERP hesabı gerekli.' using errcode='42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Geçersiz profil isteği.' using errcode='22023'; end if;
  if p_action='read' then
    if p_data-'ids'<>'{}' or jsonb_typeof(p_data->'ids') is distinct from 'array'
      or jsonb_array_length(p_data->'ids') not between 1 and 100
      or exists(select 1 from jsonb_array_elements(p_data->'ids') x where jsonb_typeof(x) is distinct from 'string') then
      raise exception 'Geçersiz kişi listesi.' using errcode='22023';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'image',p.image,'version',coalesce(p.version,0))),'[]') into result
    from public.app_users u left join app_private.employee_profile_photos p on p.account_id=u.id
    where u.id::text in(select jsonb_array_elements_text(p_data->'ids')) and u.is_active
      and (u.branch_id is not distinct from actor.branch_id
        or (actor.branch_id is null and actor.role in ('CEO','GENERAL_MANAGER','HR')));
    return result;
  end if;
  if p_action not in ('save','remove') or p_data-'id'-'image'-'version'<>'{}'
    or jsonb_typeof(p_data->'id') is distinct from 'string'
    or jsonb_typeof(p_data->'version') is distinct from 'number'
    or p_data->>'version' !~ '^[0-9]{1,12}$' then
    raise exception 'Geçersiz fotoğraf isteği.' using errcode='22023';
  end if;
  target:=(p_data->>'id')::uuid;
  if target<>actor.id then raise exception 'Yalnızca kendi profil fotoğrafınızı değiştirebilirsiniz.' using errcode='42501'; end if;
  if p_action='save' then
    next_image:=p_data->>'image';
    if jsonb_typeof(p_data->'image') is distinct from 'string' or octet_length(next_image) not between 100 and 100000
      or next_image !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$' then
      raise exception 'Geçerli bir JPEG profil fotoğrafı gerekli.' using errcode='22023';
    end if;
    photo_bytes:=decode(substr(next_image,24),'base64');
    if octet_length(photo_bytes)>75000 or substr(photo_bytes,1,3)<>decode('ffd8ff','hex')
      or substr(photo_bytes,octet_length(photo_bytes)-1,2)<>decode('ffd9','hex') then
      raise exception 'Profil fotoğrafı biçimi veya boyutu geçersiz.' using errcode='22023';
    end if;
  end if;
  -- Lock the authoritative account even on the first insert; two tabs cannot
  -- overwrite each other's photo without observing the new version.
  perform 1 from public.app_users where id=actor.id for update;
  select version into current_version from app_private.employee_profile_photos where account_id=actor.id;
  if coalesce(current_version,0)<>(p_data->>'version')::bigint then
    raise exception 'Fotoğraf başka bir sekmede değiştirildi. Kartı yeniden açıp deneyin.' using errcode='40001';
  end if;
  insert into app_private.employee_profile_photos(account_id,image,version) values(actor.id,next_image,1)
  on conflict(account_id) do update set image=excluded.image,version=employee_profile_photos.version+1,updated_at=clock_timestamp()
  returning jsonb_build_object('id',account_id,'image',image,'version',version) into result;
  return result;
end;
$body$;
revoke all on function app_private.task2_profile_photo_dispatch(text,jsonb) from public,anon;
grant execute on function app_private.task2_profile_photo_dispatch(text,jsonb) to authenticated;
create function public.task2_profile_photo(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$select app_private.task2_profile_photo_dispatch(p_action,p_data)$$;
revoke all on function public.task2_profile_photo(text,jsonb) from public,anon;
grant execute on function public.task2_profile_photo(text,jsonb) to authenticated;

-- A durable per-user budget protects the paid model endpoint across isolates.
create table app_private.task2_command_analysis_budget (
  account_id uuid primary key references public.app_users(id) on delete cascade,
  window_start timestamptz not null default now(),
  attempts integer not null default 0
);
alter table app_private.task2_command_analysis_budget enable row level security;
revoke all on app_private.task2_command_analysis_budget from public,anon,authenticated;
create function app_private.task2_command_analysis_reserve()
returns boolean language plpgsql security definer set search_path='' as $body$
declare actor public.app_users; role_name text; budget app_private.task2_command_analysis_budget;
begin
  select * into actor from public.app_users where auth_user_id=auth.uid() and is_active;
  if not found then raise exception 'Aktif ERP oturumu gerekli.' using errcode='42501'; end if;
  select role into role_name from app_private.kokpit_roles where user_id=actor.id;
  role_name:=coalesce(role_name,case when actor.role in ('CEO','GENERAL_MANAGER','BRANCH_MANAGER') then 'yonetici'
    when actor.role in ('INSPECTION_TECHNICIAN','OPERATIONS','CRM_AGENT','MARKETING','HR','FRANCHISE_SALES','SUPPORT_AGENT','ACADEMY_MANAGER') then 'calisan' else 'izleyici' end);
  if role_name='izleyici' then raise exception 'Görev oluşturma yetkisi gerekli.' using errcode='42501'; end if;
  insert into app_private.task2_command_analysis_budget(account_id) values(actor.id) on conflict do nothing;
  select * into strict budget from app_private.task2_command_analysis_budget where account_id=actor.id for update;
  if budget.window_start<clock_timestamp()-interval '10 minutes' then
    update app_private.task2_command_analysis_budget set window_start=clock_timestamp(),attempts=1 where account_id=actor.id;
    return true;
  end if;
  if budget.attempts>=12 then return false; end if;
  update app_private.task2_command_analysis_budget set attempts=attempts+1 where account_id=actor.id;
  return true;
end;
$body$;
revoke all on function app_private.task2_command_analysis_reserve() from public,anon;
grant execute on function app_private.task2_command_analysis_reserve() to authenticated;
create function public.task2_command_analysis_reserve()
returns boolean language sql security invoker set search_path='' as $$select app_private.task2_command_analysis_reserve()$$;
revoke all on function public.task2_command_analysis_reserve() from public,anon;
grant execute on function public.task2_command_analysis_reserve() to authenticated;
