create table app_private.hr_account_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  target_id uuid not null,
  action text not null,
  state text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create function public.hr_account_operation(actor_auth uuid, operation text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $body$
declare
  actor public.app_users%rowtype;
  target public.app_users%rowtype;
  admin boolean;
  desired_role text;
  desired_branch uuid;
  desired_active boolean;
  address text;
  can_set_password boolean;
  audit_id uuid;
  mail_event app_private.hr_account_events%rowtype;
begin
  -- Serialize account changes and mail reservations, including simultaneous edits by different administrators.
  if operation <> 'list' then perform pg_advisory_xact_lock(361092048); end if;
  select * into actor from public.app_users where auth_user_id=actor_auth and is_active;
  if not found or actor.branch_id is not null or actor.role not in ('CEO','GENERAL_MANAGER','HR') then
    raise exception 'İK hesap yönetimi yetkisi gerekli.' using errcode='42501';
  end if;
  admin := actor.role in ('CEO','GENERAL_MANAGER');
  if operation='list' then
    return jsonb_build_object('admin',admin,'ceo',actor.role='CEO','actor',actor.id,
      'users', (select coalesce(jsonb_agg(jsonb_build_object(
        'id',u.id,'name',u.full_name,'email',coalesce(a.email,u.email),'role',u.role,
        'can_set_password',u.id<>actor.id and a.email_confirmed_at is not null and a.email is not null
          and (u.role not in ('CEO','GENERAL_MANAGER','HR') or (actor.role='CEO' and u.role<>'CEO'))
          and not exists(select 1 from app_private.reporter_settings s where s.singleton and s.owner_id=u.id),
        'branch',u.branch_id,'active',u.is_active,'linked',u.auth_user_id is not null,'recoverable',a.email_confirmed_at is not null and a.email is not null,'version',u.updated_at
      ) order by u.full_name,u.id),'[]') from public.app_users u left join auth.users a on a.id=u.auth_user_id),
      'branches', (select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name) order by b.name),'[]') from public.branches b),
      'events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc),'[]') from (
         select h.action,h.state,h.detail,h.created_at,a.full_name as actor,t.full_name as target
         from app_private.hr_account_events h join public.app_users a on a.id=h.actor_id
         join public.app_users t on t.id=h.target_id order by h.created_at desc limit 30
      ) e));
  end if;

  if operation='finish_delivery' then
    select * into mail_event from app_private.hr_account_events
      where id=(payload->>'event')::uuid and actor_id=actor.id and state='pending' for update;
    if not found then raise exception 'E-posta işlemi bulunamadı.' using errcode='22023'; end if;
    if coalesce(payload->>'state','') not in ('failed',case when mail_event.action='password' then 'saved' else 'sent' end) then
      raise exception 'Geçersiz işlem sonucu.' using errcode='22023';
    end if;
    if mail_event.action='invite' and payload->>'state'='sent' then
      update public.app_users u set auth_user_id=(payload->>'auth_id')::uuid,updated_at=clock_timestamp()
      where u.id=mail_event.target_id and u.auth_user_id is null and u.is_active
        and exists(select 1 from auth.users a where a.id=(payload->>'auth_id')::uuid and lower(a.email)=lower(u.email))
        and not exists(select 1 from public.app_users other where other.auth_user_id=(payload->>'auth_id')::uuid);
      if not found then raise exception 'Davet edilen hesap ERP kaydıyla eşleştirilemedi.' using errcode='22023'; end if;
    end if;
    update app_private.hr_account_events set state=payload->>'state' where id=mail_event.id;
    return jsonb_build_object('state',payload->>'state');
  end if;

  if operation in ('update','invite','reset','password') then
    select * into target from public.app_users where id=(payload->>'id')::uuid for update;
    if not found then raise exception 'Hesap bulunamadı.' using errcode='22023'; end if;
    if target.updated_at is distinct from (payload->>'version')::timestamptz then
      raise exception 'Hesap değişti. Listeyi yenileyin.' using errcode='40001';
    end if;
  end if;

  if operation in ('create','update') then
    if not admin or target.id=actor.id or target.role='CEO'
       or (actor.role<>'CEO' and target.role='GENERAL_MANAGER') then
      raise exception 'Bu hesabı düzenleme yetkiniz yok.' using errcode='42501';
    end if;
    desired_role:=payload->>'role';
    desired_branch:=nullif(payload->>'branch','')::uuid;
    desired_active:=(payload->>'active')::boolean;
    if desired_role is null or desired_role not in (
      'GENERAL_MANAGER','HR','OPERATIONS','FINANCE','FRANCHISE_SALES','CRM_AGENT',
      'BRANCH_MANAGER','INSPECTION_TECHNICIAN','RECEPTION_STAFF'
    ) or (desired_role='GENERAL_MANAGER' and actor.role<>'CEO')
      or desired_active is null
      or (desired_role in ('BRANCH_MANAGER','INSPECTION_TECHNICIAN','RECEPTION_STAFF') and desired_branch is null)
      or (desired_role in ('GENERAL_MANAGER','HR') and desired_branch is not null)
      or (desired_branch is not null and not exists(select 1 from public.branches where id=desired_branch)) then
      raise exception 'Rol veya şube seçimi geçersiz.' using errcode='22023';
    end if;
    if operation='create' then
      address:=lower(btrim(payload->>'email'));
      if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
         or coalesce(length(btrim(payload->>'name')),0) not between 2 and 120 then
        raise exception 'Ad veya e-posta geçersiz.' using errcode='22023';
      end if;
      if exists(select 1 from public.app_users where lower(email)=address)
         or exists(select 1 from auth.users where lower(email)=address) then
        raise exception 'Bu e-posta zaten kayıtlı.' using errcode='22023';
      end if;
      insert into public.app_users(full_name,email,role,branch_id,is_active)
      values(btrim(payload->>'name'),address,desired_role,desired_branch,desired_active) returning * into target;
    else
      if exists(select 1 from app_private.hr_account_events where target_id=target.id and state='pending'
                 and created_at>now()-interval '5 minutes') then
        raise exception 'Hesabın e-posta işlemi sürüyor. Daha sonra deneyin.' using errcode='40001';
      end if;
      update public.app_users set role=desired_role,branch_id=desired_branch,is_active=desired_active,
        updated_at=clock_timestamp() where id=target.id;
    end if;
    insert into app_private.hr_account_events(actor_id,target_id,action,state,detail)
    values(actor.id,target.id,operation,'saved',jsonb_build_object(
      'before',case when operation='update' then jsonb_build_object('role',target.role,'branch',target.branch_id,'active',target.is_active) end,
      'after',jsonb_build_object('role',desired_role,'branch',desired_branch,'active',desired_active)));
    return jsonb_build_object('state','saved');
  end if;

  if operation not in ('invite','reset','password') then raise exception 'Geçersiz işlem.' using errcode='22023'; end if;
  if not target.is_active then raise exception 'Hesap etkin değil.' using errcode='22023'; end if;
  if operation='password' then
    can_set_password:=target.id<>actor.id
      and (target.role not in ('CEO','GENERAL_MANAGER','HR') or (actor.role='CEO' and target.role<>'CEO'))
      and not exists(select 1 from app_private.reporter_settings s where s.singleton and s.owner_id=target.id);
    if not can_set_password then raise exception 'Bu hesap için doğrudan şifre belirleme yetkiniz yok.' using errcode='42501'; end if;
    if not exists(select 1 from auth.users where id=target.auth_user_id and email_confirmed_at is not null and email is not null) then
      raise exception 'Hesabın doğrulanmış bir girişi bulunamadı.' using errcode='22023';
    end if;
  elsif operation='invite' then
    if target.role='CEO' or (target.role='GENERAL_MANAGER' and actor.role<>'CEO') then
      raise exception 'Bu hesabı davet etme yetkiniz yok.' using errcode='42501';
    end if;
    if target.auth_user_id is not null then raise exception 'Hesap zaten girişe bağlı.' using errcode='22023'; end if;
    address:=target.email;
  else
    -- Always use the authenticated account's confirmed destination, never a caller-supplied address.
    select email into address from auth.users where id=target.auth_user_id and email_confirmed_at is not null;
  end if;
  if operation<>'password' and nullif(btrim(address),'') is null then raise exception 'Uygun giriş e-postası bulunamadı.' using errcode='22023'; end if;

  if exists(select 1 from app_private.hr_account_events e where e.action in ('invite','reset','password')
    and ((e.target_id=target.id and e.created_at>now()-interval '5 minutes')
      or (e.actor_id=actor.id and e.created_at>now()-interval '1 hour'
          and (select count(*) from app_private.hr_account_events recent
               where recent.actor_id=actor.id and recent.action in ('invite','reset','password')
                 and recent.created_at>now()-interval '1 hour')>=20))) then
    raise exception 'Hesap işlemi sınırına ulaşıldı. Daha sonra deneyin.' using errcode='40001';
  end if;
  insert into app_private.hr_account_events(actor_id,target_id,action,state)
  values(actor.id,target.id,operation,'pending') returning id into audit_id;
  if operation='password' then return jsonb_build_object('auth_id',target.auth_user_id,'event',audit_id); end if;
  return jsonb_build_object('email',address,'event',audit_id);
end;
$body$;

revoke all on function public.hr_account_operation(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.hr_account_operation(uuid,text,jsonb) to service_role;
