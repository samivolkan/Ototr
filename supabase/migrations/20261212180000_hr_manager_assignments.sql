create table app_private.hr_reporting_lines (
  employee_id uuid primary key references public.app_users(id),
  manager_id uuid not null references public.app_users(id),
  check(employee_id <> manager_id)
);
create table app_private.hr_manager_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.app_users(id),
  kind text not null check(kind in ('person','branch')),
  subject_id uuid not null,
  previous_manager_id uuid references public.app_users(id),
  manager_id uuid not null references public.app_users(id),
  created_at timestamptz not null default now()
);

create function public.hr_assign_manager(actor_auth uuid, assignment jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $body$
declare
  actor public.app_users%rowtype;
  manager public.app_users%rowtype;
  target public.app_users%rowtype;
  branch public.branches%rowtype;
  kind text := assignment->>'kind';
  subject uuid := (assignment->>'subject')::uuid;
  selected uuid := (assignment->>'manager')::uuid;
  previous uuid;
begin
  perform pg_advisory_xact_lock(361092048);
  select * into actor from public.app_users
  where auth_user_id=actor_auth and is_active and branch_id is null and role in ('CEO','GENERAL_MANAGER','HR');
  if not found then raise exception 'Yönetici atama yetkisi gerekli.' using errcode='42501'; end if;
  if kind is null or kind not in ('person','branch') then raise exception 'Geçersiz atama.' using errcode='22023'; end if;
  if kind='branch' and actor.role not in ('CEO','GENERAL_MANAGER') then
    raise exception 'Resmî şube yöneticisini merkez yöneticisi seçebilir.' using errcode='42501';
  end if;

  select * into manager from public.app_users where id=selected and is_active for update;
  if not found then raise exception 'Etkin yönetici hesabı bulunamadı.' using errcode='22023'; end if;

  if kind='branch' then
    select * into branch from public.branches where id=subject and is_active for update;
    if not found then raise exception 'Etkin şube bulunamadı.' using errcode='22023'; end if;
    if manager.branch_id is distinct from branch.id or manager.role<>'BRANCH_MANAGER' then
      raise exception 'Bu şubeye bağlı etkin bir şube müdürü seçin.' using errcode='22023';
    end if;
    previous:=branch.manager_user_id;
  else
    select * into target from public.app_users where id=subject and is_active for update;
    if not found then raise exception 'Etkin personel hesabı bulunamadı.' using errcode='22023'; end if;
    if target.role='CEO' then raise exception 'CEO hesabına doğrudan yönetici atanamaz.' using errcode='22023'; end if;
    if manager.id=target.id then raise exception 'Kişi kendisinin yöneticisi olamaz.' using errcode='22023'; end if;
    if exists (
      with recursive lineage(id) as (
        select manager.id
        union
        select line.manager_id from app_private.hr_reporting_lines line join lineage l on l.id=line.employee_id
      ) select 1 from lineage where id=target.id
    ) then raise exception 'Bu atama yönetici zincirinde döngü oluşturur.' using errcode='22023'; end if;
    select manager_id into previous from app_private.hr_reporting_lines where employee_id=target.id;
  end if;

  if not (assignment ? 'expected_manager') or previous is distinct from (assignment->>'expected_manager')::uuid then
    raise exception 'Atama değişti. Listeyi yenileyip tekrar deneyin.' using errcode='40001';
  end if;
  if previous is not distinct from selected then return jsonb_build_object('state','unchanged'); end if;
  if kind='branch' then
    update public.branches set manager_user_id=selected where id=subject;
  else
    insert into app_private.hr_reporting_lines(employee_id,manager_id) values(subject,selected)
    on conflict(employee_id) do update set manager_id=excluded.manager_id;
  end if;
  insert into app_private.hr_manager_events(actor_id,kind,subject_id,previous_manager_id,manager_id)
  values(actor.id,kind,subject,previous,selected);
  return jsonb_build_object('state','saved');
end;
$body$;

revoke all on function public.hr_assign_manager(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.hr_assign_manager(uuid,jsonb) to service_role;

create or replace function public.hr_personnel_organization(actor_auth uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $body$
begin
  if not exists (
    select 1 from public.app_users
    where auth_user_id=actor_auth and is_active and branch_id is null
      and role in ('CEO','GENERAL_MANAGER','HR')
  ) then
    raise exception 'Personel organizasyonunu görüntüleme yetkisi gerekli.' using errcode='42501';
  end if;

  return (
    with recursive tree as (
      select id, name, kind, array[name] as path, array[id] as lineage
      from app_private.task2_org_units where active and parent_id is null
      union all
      select unit.id,unit.name,unit.kind,parent.path||unit.name,parent.lineage||unit.id
      from app_private.task2_org_units unit join tree parent on parent.id=unit.parent_id
      where unit.active and not unit.id=any(parent.lineage)
    ), memberships as (
      select member.user_id,
        jsonb_agg(jsonb_build_object('path',tree.path,'permission',member.permission) order by tree.path) as units,
        bool_and(exists(select 1 from tree root where root.id=tree.lineage[1] and root.kind='headquarters')
          and not exists(select 1 from tree ancestor where ancestor.id=any(tree.lineage) and ancestor.kind='branch')) as central
      from app_private.task2_org_members member join tree on tree.id=member.unit_id
      group by member.user_id
    ), personnel as (
      select u.id,u.full_name as name,u.role,u.branch_id,b.name as branch,b.is_active as branch_active,
        line.manager_id,case when supervisor.is_active then supervisor.full_name end as manager_name,
        coalesce(m.units,'[]') as units, u.branch_id is null and coalesce(m.central,false) as center,
        case when manager.is_active and manager.branch_id=b.id and manager.id<>u.id then manager.full_name end as branch_manager,
        case when u.role='CEO' and u.branch_id is null and m.central and exists(
          select 1 from app_private.task2_org_members membership join tree root on root.id=membership.unit_id
          where membership.user_id=u.id and root.kind='headquarters' and cardinality(root.path)=1
        ) then 'root' when supervisor.is_active then 'assigned' else 'pending' end as manager_status
      from public.app_users u
      left join public.branches b on b.id=u.branch_id
      left join public.app_users manager on manager.id=b.manager_user_id
      left join memberships m on m.user_id=u.id
      left join app_private.hr_reporting_lines line on line.employee_id=u.id
      left join public.app_users supervisor on supervisor.id=line.manager_id
      where u.is_active
    )
    select jsonb_build_object(
      'can_assign_branch',exists(select 1 from public.app_users where auth_user_id=actor_auth and is_active and branch_id is null and role in ('CEO','GENERAL_MANAGER')),
      'people',coalesce((select jsonb_agg(to_jsonb(p) order by p.branch nulls last,p.name,p.role,p.id) from personnel p),'[]'),
      'branches',coalesce((select jsonb_agg(jsonb_build_object(
        'id',b.id,'name',b.name,'active',b.is_active,'manager_id',b.manager_user_id,
        'manager',case when manager.is_active and manager.branch_id=b.id then manager.full_name end,
        'count',(select count(*) from public.app_users u where u.is_active and u.branch_id=b.id)
      ) order by b.name,b.id) from public.branches b left join public.app_users manager on manager.id=b.manager_user_id),'[]')
    )
  );
end;
$body$;

revoke all on function public.hr_personnel_organization(uuid) from public,anon,authenticated;
grant execute on function public.hr_personnel_organization(uuid) to service_role;
