-- Administrator-provisioned accounts: no invitation or verification email.
-- Reservations contain no password. Auth creation stays in the service API.
create table app_private.hr_quick_accounts (
 id uuid primary key,
 actor_id uuid not null references public.app_users(id),
 target_id uuid not null default gen_random_uuid(),
 profile jsonb not null,
 state text not null default 'pending' check(state in ('pending','saved','failed')),
 attempt uuid,
 lease_until timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index hr_quick_accounts_email on app_private.hr_quick_accounts(lower(profile->>'email'));
revoke all on app_private.hr_quick_accounts from public,anon,authenticated;

create function public.hr_quick_account_operation(actor_auth uuid,operation text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $body$
declare
 actor public.app_users%rowtype;
 reservation app_private.hr_quick_accounts%rowtype;
 target public.app_users%rowtype;
 wanted jsonb;
 request_id uuid:=(payload->>'request_id')::uuid;
 attempt_id uuid:=(payload->>'attempt')::uuid;
 branch uuid;
 desired_role text;
 auth_id uuid;
begin
 perform pg_advisory_xact_lock(361092048);
 select * into actor from public.app_users where auth_user_id=actor_auth and is_active;
 if not found or actor.branch_id is not null or actor.role not in ('CEO','GENERAL_MANAGER') then
  raise exception 'Hızlı çalışan eklemek için merkez yönetim yetkisi gerekli.' using errcode='42501';
 end if;
 if operation='legacy_create' then
  if exists(select 1 from app_private.hr_quick_accounts q where lower(q.profile->>'email')=lower(btrim(payload->>'email'))) then
   raise exception 'Bu e-posta için hızlı giriş hesabı isteği var. Mevcut işlemi tamamlayın.' using errcode='40001';
  end if;
  return public.hr_account_operation(actor_auth,'create',payload);
 end if;
 if request_id is null or attempt_id is null or operation not in ('prepare','recover','finish','fail') then
  raise exception 'Geçersiz hesap açılış isteği.' using errcode='22023';
 end if;
 select * into reservation from app_private.hr_quick_accounts where id=request_id for update;
 if operation='prepare' then
  wanted:=jsonb_build_object('name',btrim(payload->>'name'),'email',lower(btrim(payload->>'email')),
    'role',payload->>'role','branch',nullif(payload->>'branch',''));
  if reservation.id is null then
   select * into reservation from app_private.hr_quick_accounts q where lower(q.profile->>'email')=wanted->>'email' for update;
  end if;
  if reservation.id is not null and reservation.profile is distinct from wanted then
   raise exception 'Bu e-posta veya istek başka bir kayıt için kullanılmış. Listeyi kontrol edin.' using errcode='40001';
  end if;
 else
  if reservation.id is null then raise exception 'Hesap açılış isteği bulunamadı.' using errcode='22023';end if;
  wanted:=reservation.profile;
 end if;
 desired_role:=wanted->>'role';branch:=nullif(wanted->>'branch','')::uuid;
 -- Match existing direct-password permissions; GM cannot directly provision HR/GM credentials.
 if desired_role is null or desired_role not in ('GENERAL_MANAGER','HR','OPERATIONS','FINANCE','FRANCHISE_SALES','CRM_AGENT','BRANCH_MANAGER','INSPECTION_TECHNICIAN','RECEPTION_STAFF')
    or (desired_role in ('GENERAL_MANAGER','HR') and actor.role<>'CEO') then
  raise exception 'Bu rol için doğrudan giriş hesabı açma yetkiniz yok.' using errcode='42501';
 end if;
 if reservation.state='saved' then
  select * into target from public.app_users where id=reservation.target_id;
  if not found or target.auth_user_id is null or not exists(select 1 from auth.users where id=target.auth_user_id and email_confirmed_at is not null) then
   raise exception 'Önceki giriş kaydı değişmiş. Hesap listesini kontrol edin.' using errcode='40001';
  end if;
  return jsonb_build_object('state','saved','request_id',reservation.id,'id',target.id,'active',target.is_active,'email',wanted->>'email');
 end if;
 if coalesce(length(wanted->>'name'),0) not between 2 and 120
    or coalesce(length(wanted->>'email'),0) not between 3 and 254
    or wanted->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or (desired_role in ('BRANCH_MANAGER','INSPECTION_TECHNICIAN','RECEPTION_STAFF') and branch is null)
    or (desired_role in ('GENERAL_MANAGER','HR') and branch is not null)
    or (branch is not null and not exists(select 1 from public.branches where id=branch and is_active)) then
  raise exception 'Ad, e-posta, rol veya etkin şube seçimi geçersiz.' using errcode='22023';
 end if;
 if operation='prepare' and reservation.id is null then
  if exists(select 1 from public.app_users where lower(email)=wanted->>'email') or exists(select 1 from auth.users where lower(email)=wanted->>'email') then
   raise exception 'Bu e-posta zaten kayıtlı. Mevcut hesabı kullanın.' using errcode='22023';
  end if;
  if (select count(*) from app_private.hr_quick_accounts where actor_id=actor.id and created_at>now()-interval '1 hour')>=20 then
   raise exception 'Hesap açılış sınırına ulaşıldı. Daha sonra deneyin.' using errcode='40001';
  end if;
  insert into app_private.hr_quick_accounts(id,actor_id,profile) values(request_id,actor.id,wanted) returning * into reservation;
 end if;
 select id into auth_id from auth.users where lower(email)=reservation.profile->>'email' and email_confirmed_at is not null
  and raw_app_meta_data->>'ototr_hr_quick_request'=reservation.id::text
  and raw_app_meta_data->>'ototr_hr_employee'=reservation.target_id::text;
 if operation='prepare' then
  if reservation.lease_until>clock_timestamp() and reservation.attempt<>attempt_id and auth_id is null then
   raise exception 'Hesap açılışı sürüyor. Kısa süre sonra aynı formdan yeniden deneyin.' using errcode='40001';
  end if;
  update app_private.hr_quick_accounts set state='pending',attempt=attempt_id,lease_until=clock_timestamp()+interval '45 seconds',updated_at=clock_timestamp()
   where id=reservation.id;
  return jsonb_build_object('state','pending','request_id',reservation.id,'id',reservation.target_id,'email',wanted->>'email','name',wanted->>'name','auth_id',auth_id);
 end if;
 if operation='recover' then
  return jsonb_build_object('state',reservation.state,'request_id',reservation.id,'id',reservation.target_id,'auth_id',auth_id);
 end if;
 if reservation.attempt is distinct from attempt_id then raise exception 'Hesap isteği değişti. Yeniden kontrol edin.' using errcode='40001';end if;
 if operation='fail' then
  update app_private.hr_quick_accounts set state=case when auth_id is null then 'failed' else 'pending' end,
   lease_until=null,updated_at=clock_timestamp() where id=reservation.id;
  return jsonb_build_object('state',case when auth_id is null then 'failed' else 'pending' end);
 end if;
 if auth_id is null or auth_id is distinct from (payload->>'auth_id')::uuid then
  raise exception 'Doğrudan açılan giriş hesabı doğrulanamadı.' using errcode='22023';
 end if;
 if exists(select 1 from public.app_users where lower(email)=wanted->>'email' or auth_user_id=auth_id or id=reservation.target_id) then
  raise exception 'Bu giriş başka bir ERP kaydına bağlı. Listeyi kontrol edin.' using errcode='40001';
 end if;
 insert into public.app_users(id,auth_user_id,full_name,email,role,branch_id,is_active)
 values(reservation.target_id,auth_id,wanted->>'name',wanted->>'email',desired_role,branch,true);
 update app_private.hr_quick_accounts set state='saved',lease_until=null,updated_at=clock_timestamp() where id=reservation.id;
 insert into app_private.hr_account_events(actor_id,target_id,action,state,detail)
 values(actor.id,reservation.target_id,'quick_create','saved',jsonb_build_object('after',jsonb_build_object('role',desired_role,'branch',branch,'active',true),'request',reservation.id,'requested_by',reservation.actor_id,'mode','admin-password'));
 return jsonb_build_object('state','saved','request_id',reservation.id,'id',reservation.target_id,'active',true,'email',wanted->>'email');
end;
$body$;
revoke all on function public.hr_quick_account_operation(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.hr_quick_account_operation(uuid,text,jsonb) to service_role;
