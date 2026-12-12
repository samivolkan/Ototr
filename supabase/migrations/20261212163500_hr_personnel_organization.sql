create function public.hr_personnel_organization(actor_auth uuid)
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
      select u.id,u.full_name as name,u.role,b.name as branch,b.is_active as branch_active,
        coalesce(m.units,'[]') as units, u.branch_id is null and coalesce(m.central,false) as center,
        case when manager.is_active and manager.branch_id=b.id and manager.id<>u.id then manager.full_name end as branch_manager,
        case when u.role='CEO' and u.branch_id is null and m.central and exists(
          select 1 from app_private.task2_org_members membership join tree root on root.id=membership.unit_id
          where membership.user_id=u.id and root.kind='headquarters' and cardinality(root.path)=1
        ) then 'root' else 'pending' end as manager_status
      from public.app_users u
      left join public.branches b on b.id=u.branch_id
      left join public.app_users manager on manager.id=b.manager_user_id
      left join memberships m on m.user_id=u.id
      where u.is_active
    )
    select jsonb_build_object(
      'people',coalesce((select jsonb_agg(to_jsonb(p)-'id' order by p.branch nulls last,p.name,p.role,p.id) from personnel p),'[]'),
      'branches',coalesce((select jsonb_agg(jsonb_build_object(
        'name',b.name,'active',b.is_active,
        'manager',case when manager.is_active and manager.branch_id=b.id then manager.full_name end,
        'count',(select count(*) from public.app_users u where u.is_active and u.branch_id=b.id)
      ) order by b.name,b.id) from public.branches b left join public.app_users manager on manager.id=b.manager_user_id),'[]')
    )
  );
end;
$body$;

revoke all on function public.hr_personnel_organization(uuid) from public,anon,authenticated;
grant execute on function public.hr_personnel_organization(uuid) to service_role;
