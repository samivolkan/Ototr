create table app_private.task2_agent_desks (
  unit_id uuid primary key references app_private.task2_org_units(id)
);

create table app_private.task2_agent_cases (
  id uuid primary key default gen_random_uuid(),
  desk_id uuid not null references app_private.task2_agent_desks(unit_id),
  source_unit uuid not null references app_private.task2_org_units(id),
  submitted_by uuid not null references public.app_users(id),
  category text not null check(category in ('complaint','finance','franchise','directive')),
  source_ref text not null check (source_ref ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$'),
  summary text not null check(length(summary) between 1 and 800),
  safety boolean not null,
  risk_note text check(length(risk_note) between 1 and 800),
  policy_version integer not null default 1,
  received_at timestamptz not null,
  response_due timestamptz not null,
  progress_due timestamptz not null,
  task_id uuid unique references app_private.task2_org_tasks(id),
  routed_by uuid references public.app_users(id),
  routed_at timestamptz,
  unique(desk_id,source_unit,category,source_ref),
  check(not safety or category='complaint'),
  check(received_at < response_due and response_due <= progress_due)
);
create index on app_private.task2_agent_cases(desk_id, received_at desc);
create table app_private.task2_agent_routes (
  case_id uuid not null references app_private.task2_agent_cases(id),
  task_id uuid primary key references app_private.task2_org_tasks(id),
  routed_by uuid not null references public.app_users(id),
  routed_at timestamptz not null default now()
);
create index on app_private.task2_agent_routes(case_id,routed_at);
alter table app_private.task2_agent_desks enable row level security;
alter table app_private.task2_agent_cases enable row level security;
alter table app_private.task2_agent_routes enable row level security;
revoke all on app_private.task2_agent_desks,app_private.task2_agent_cases,app_private.task2_agent_routes from public,anon,authenticated;

create function app_private.task2_agent_intake(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  entry app_private.task2_agent_cases;
  category_name text := p_data->>'category';
  ref text := btrim(p_data->>'source_ref');
  short_note text := btrim(p_data->>'summary');
  urgent boolean := coalesce((p_data->>'safety')::boolean,false);
  now_at timestamptz := now();
  desk uuid;
  source uuid;
  destination uuid;
  case_id uuid;
  new_task uuid;
  escalated_task app_private.task2_org_tasks;
  upgraded boolean := false;
  response_hours int;
  progress_hours int;
  title text;
begin
  select id into strict actor from public.app_users where is_active and auth_user_id=auth.uid();

  if p_action='directory' then
    return jsonb_build_object('sources',coalesce((
      select jsonb_agg(jsonb_build_object('id',u.id,'path',app_private.task2_org_path(u.id),'desks',(
        select coalesce(jsonb_agg(jsonb_build_object('id',d.unit_id,'path',app_private.task2_org_path(d.unit_id)) order by d.unit_id),'[]'::jsonb)
        from app_private.task2_agent_desks d join app_private.task2_org_units v on v.id=d.unit_id and v.active
        where exists(select 1 from app_private.task2_org_targets(u.id) r where r.unit_id=d.unit_id)
          and exists(select 1 from app_private.task2_org_members n join public.app_users a on a.id=n.user_id and a.is_active
            where n.unit_id=d.unit_id and n.permission='manage')
      )) order by u.name,u.id)
      from app_private.task2_org_units u join app_private.task2_org_members m on m.unit_id=u.id
      where u.active and m.user_id=actor and m.permission in ('dispatch','manage')
    ),'[]'::jsonb),'coordinator',exists(
      select 1 from app_private.task2_agent_desks d join app_private.task2_org_units u on u.id=d.unit_id and u.active
      join app_private.task2_org_members m on m.unit_id=d.unit_id and m.permission='manage' where m.user_id=actor
    ));
  end if;

  if p_action='list' then
    return coalesce((select jsonb_agg(to_jsonb(result) order by result.safety desc,result.due_at,result.id)
      from (
        select c.id,c.category,c.safety,c.policy_version,t.status,
          case when t.status in ('declined','cancelled') then 'reroute'
            when t.status='returned' then 'correction'
            when t.status='submitted' then 'review'
            when c.task_id is null then 'direct'
            when t.status='accepted' and owner.id is null then 'unassigned'
            when not exists(select 1 from app_private.task2_org_events e where e.task_id=t.id and e.action='accept') then 'ack'
            else 'progress' end as stage,
          case when t.status in ('declined','cancelled','returned','submitted') then t.updated_at
            when t.owner_id is null then c.response_due else c.progress_due end as due_at,
          app_private.task2_org_path(t.target_id) as assigned_unit,
          owner.full_name as owner_name,
          ack.first_ack_at,
          coalesce(ack.first_ack_at>c.response_due,false) as ack_was_late
        from app_private.task2_agent_cases c
        left join app_private.task2_org_tasks t on t.id=c.task_id
        left join public.app_users owner on owner.id=t.owner_id and owner.is_active and exists (
          select 1 from app_private.task2_org_members member
          where member.unit_id=t.target_id and member.user_id=owner.id and member.permission in ('dispatch','manage')
        )
        left join lateral (
          select min(e.occurred_at) as first_ack_at
          from app_private.task2_agent_routes r join app_private.task2_org_events e on e.task_id=r.task_id and e.action='accept'
          where r.case_id=c.id
        ) ack on true
        join app_private.task2_org_units u on u.id=c.desk_id and u.active
        join app_private.task2_org_members m on m.unit_id=c.desk_id and m.user_id=actor and m.permission='manage'
        where t.status is distinct from 'closed'
        order by c.safety desc,due_at,c.id limit 100
      ) result),'[]'::jsonb);
  end if;

  if p_action='submit' then
    desk := (p_data->>'desk_id')::uuid;
    source := (p_data->>'source_unit')::uuid;
    if not exists(
      select 1 from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id and u.active
      where m.user_id=actor and m.unit_id=source and m.permission in ('dispatch','manage')
    ) or not exists(
      select 1 from app_private.task2_agent_desks d join app_private.task2_org_units u on u.id=d.unit_id and u.active
      join app_private.task2_org_targets(source) r on r.unit_id=d.unit_id
      where d.unit_id=desk and exists(select 1 from app_private.task2_org_members m
        join public.app_users a on a.id=m.user_id and a.is_active where m.unit_id=desk and m.permission='manage')
    ) then raise exception 'Bu kaydı koordinatöre iletme yetkisi bulunamadı' using errcode='42501'; end if;

    response_hours := case when urgent then 1 when category_name='complaint' then 8 else 24 end;
    progress_hours := case when urgent then 24 when category_name='complaint' then 48 else 72 end;
    insert into app_private.task2_agent_cases(desk_id,source_unit,submitted_by,category,source_ref,summary,safety,received_at,response_due,progress_due)
    values(desk,source,actor,category_name,ref,short_note,urgent,now_at,now_at+make_interval(hours=>response_hours),now_at+make_interval(hours=>progress_hours))
    on conflict(desk_id,source_unit,category,source_ref) do nothing returning id into case_id;
    if case_id is null and urgent then
      select * into entry from app_private.task2_agent_cases c
        where c.desk_id=desk and c.source_unit=source and c.category=category_name and c.source_ref=ref
        for update;
      if found and not entry.safety then
        select * into escalated_task from app_private.task2_org_tasks where id=entry.task_id for update;
        update app_private.task2_agent_cases c set safety=true,risk_note=short_note,
          response_due=least(c.response_due,now_at+interval '1 hour'),
          progress_due=least(c.progress_due,now_at+interval '24 hours'),
          task_id=case when escalated_task.status='closed' then null else c.task_id end where c.id=entry.id;
        if escalated_task.status in ('pending','accepted','returned','submitted') then
          update app_private.task2_org_tasks set priority='urgent',version=version+1,updated_at=clock_timestamp()
            where id=escalated_task.id returning * into escalated_task;
          insert into app_private.task2_org_events(task_id,version,actor_id,action,note)
            values(escalated_task.id,escalated_task.version,actor,'risk_escalated','Kaynak kayıtta araç güvenliği riski bildirildi.');
        end if;
        upgraded := true;
      end if;
    end if;
    return jsonb_build_object('received',true,'duplicate',case_id is null,'risk_upgraded',upgraded);
  end if;

  case_id := (p_data->>'id')::uuid;
  select c.* into strict entry from app_private.task2_agent_cases c
  join app_private.task2_org_units u on u.id=c.desk_id and u.active
  join app_private.task2_org_members m on m.unit_id=c.desk_id and m.user_id=actor and m.permission='manage'
  where c.id=case_id for update of c;

  if p_action='route' then
    if entry.task_id is not null and not exists(
      select 1 from app_private.task2_org_tasks where id=entry.task_id and status in ('declined','cancelled')
    ) then raise exception 'Bu yönlendirme için zaten aktif bir görev var' using errcode='22023'; end if;
    destination := (p_data->>'target_id')::uuid;
    title := case entry.category when 'complaint' then 'Müşteri şikâyeti' when 'finance' then 'Finans incelemesi'
      when 'franchise' then 'Franchise takibi' else 'Yönetim talimatı' end;
    new_task := gen_random_uuid();
    perform app_private.task2_org_action('create', jsonb_build_object(
      'id',new_task,'source_id',entry.desk_id,'target_id',destination,'restricted',true,
      'title',title || ' · ' || entry.source_ref,'description',concat_ws(E'\n\n',entry.summary,
        case when entry.risk_note is distinct from entry.summary then entry.risk_note end),
      'priority',case when entry.safety then 'urgent' else 'normal' end,
      'due_on',(entry.progress_due at time zone 'Europe/Istanbul')::date
    ));
    update app_private.task2_agent_cases c set task_id=new_task,routed_by=actor,routed_at=now_at where c.id=entry.id;
    insert into app_private.task2_agent_routes(case_id,task_id,routed_by) values(entry.id,new_task,actor);
    return jsonb_build_object('task_id',new_task);
  elsif p_action='read' then
    return jsonb_build_object('id',entry.id,'category',entry.category,'source_ref',entry.source_ref,'summary',entry.summary,
      'safety',entry.safety,'risk_note',entry.risk_note,'desk_id',entry.desk_id,'response_due',entry.response_due,'progress_due',entry.progress_due,
      'task_id',entry.task_id,'can_route',entry.task_id is null or exists(
        select 1 from app_private.task2_org_tasks where id=entry.task_id and status in ('declined','cancelled')
      ));
  end if;
  raise exception 'Geçersiz ajan işlemi' using errcode='22023';
exception when no_data_found or too_many_rows then
  raise exception 'Ajan kaydı veya yetkili ERP hesabı doğrulanamadı' using errcode='42501';
end $$;
revoke all on function app_private.task2_agent_intake(text,jsonb) from public,anon,authenticated;
grant execute on function app_private.task2_agent_intake(text,jsonb) to authenticated;
create function public.task2_agent_intake(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select app_private.task2_agent_intake(p_action,p_data)
$$;
revoke all on function public.task2_agent_intake(text,jsonb) from public,anon,authenticated;
grant execute on function public.task2_agent_intake(text,jsonb) to authenticated;
