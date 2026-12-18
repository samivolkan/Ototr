create table app_private.task2_correction_sla (
  task_id uuid not null references app_private.task2_org_tasks(id),
  return_version integer not null,
  due_at timestamptz not null,
  escalated_at timestamptz,
  primary key(task_id, return_version)
);
alter table app_private.task2_correction_sla enable row level security;
revoke all on app_private.task2_correction_sla from public, anon, authenticated;

create function app_private.task2_start_correction_sla()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.status='returned' and old.status is distinct from 'returned'
    and app_private.task2_unit_needs_proof(new.target_id) then
    insert into app_private.task2_correction_sla(task_id,return_version,due_at)
    values(new.id,new.version,clock_timestamp()+interval '24 hours');
  end if;
  return new;
end $$;
create trigger task2_start_correction_sla after update of status on app_private.task2_org_tasks
for each row execute function app_private.task2_start_correction_sla();

create function app_private.task2_tick_correction_sla()
returns void language plpgsql security definer set search_path='' as $$
declare checked_at timestamptz:=clock_timestamp(); candidate record;
begin
  -- Record the escalation once without changing the task revision or invalidating evidence.
  for candidate in
    select t.id,s.return_version
    from app_private.task2_org_tasks t
    join lateral (select return_version,due_at,escalated_at from app_private.task2_correction_sla
      where task_id=t.id order by return_version desc limit 1) s on true
    left join app_private.task2_agent_cases c on c.task_id=t.id
    join app_private.task2_agent_desks d on d.unit_id=coalesce(c.desk_id,t.source_id)
    join app_private.task2_org_units u on u.id=d.unit_id and u.active
    where t.status='returned' and s.due_at<checked_at and s.escalated_at is null
    order by t.id for update of t skip locked
  loop
    update app_private.task2_correction_sla set escalated_at=checked_at
      where task_id=candidate.id and return_version=candidate.return_version and escalated_at is null;
  end loop;

end $$;
revoke all on function app_private.task2_tick_correction_sla() from public,anon,authenticated;

-- The local demo runs the same worker through its isolated server.
do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('ototr-task2-correction-sla','*/5 * * * *',
      'select app_private.task2_tick_correction_sla()');
  end if;
end $$;

create function public.task2_correction_queue(p_task_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
  select id into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
  if p_task_id is not null then
    perform public.task2_org_action('read',jsonb_build_object('id',p_task_id));
    return coalesce((select jsonb_agg(jsonb_build_object('occurred_at',escalated_at,'due_at',due_at)
      order by return_version) from app_private.task2_correction_sla
      where task_id=p_task_id and escalated_at is not null),'[]'::jsonb);
  end if;

  return coalesce((select jsonb_agg(to_jsonb(queue) order by queue.due_at,queue.id) from (
    select t.id,c.id as case_id,t.title,u.name as desk_name, target.name as target_name,
      owner.full_name as owner_name,s.due_at,s.escalated_at is not null as overdue
    from app_private.task2_org_tasks t
    join lateral (select due_at,escalated_at from app_private.task2_correction_sla where task_id=t.id
      order by return_version desc limit 1) s on true
    left join app_private.task2_agent_cases c on c.task_id=t.id
    join app_private.task2_agent_desks d on d.unit_id=coalesce(c.desk_id,t.source_id)
    join app_private.task2_org_units u on u.id=d.unit_id and u.active
    join app_private.task2_org_units target on target.id=t.target_id
    join app_private.task2_org_members m on m.unit_id=d.unit_id and m.user_id=actor and m.permission='manage'
    left join public.app_users owner on owner.id=t.owner_id and owner.is_active
    where t.status='returned'
  ) queue),'[]'::jsonb);
exception when no_data_found or too_many_rows then
  raise exception 'Tekil ve aktif ERP hesabı gerekli' using errcode='42501';
end $$;
revoke all on function app_private.task2_start_correction_sla() from public,anon,authenticated;
revoke all on function public.task2_correction_queue(uuid) from public,anon,authenticated;
grant execute on function public.task2_correction_queue(uuid) to authenticated;

