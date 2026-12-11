alter table app_private.task2_agent_cases
  drop constraint task2_agent_cases_category_check,
  add constraint task2_agent_cases_category_check check(category in ('complaint','finance','franchise','directive','review','sales')),
  add column triage_task_id uuid unique references app_private.task2_org_tasks(id),
  add column source_resolved_at timestamptz,
  add column source_scope text;

create table app_private.task2_source_scope (
  category text not null check(category in ('review','sales')),
  scope text not null,
  desk_id uuid not null references app_private.task2_agent_desks(unit_id),
  enabled boolean not null default true,
  primary key(category,scope)
);
alter table app_private.task2_source_scope enable row level security;
revoke all on app_private.task2_source_scope from public,anon,authenticated;

create function app_private.task2_source_snapshot()
returns table(category text, ref text, desk_id uuid, started timestamptz, deadline timestamptz, priority text, scope_key text)
language sql stable set search_path='' as $$
  select 'review', 'GBR-'||w.id, scope.desk_id, c.opened_at,
    c.opened_at+ interval '8 hours', case when c.state='management' then 'high' else 'normal' end, scope.scope
  from app_private.review_ops_cases c join public.google_review_work_items w on w.id=c.work_item_id
  join app_private.task2_source_scope scope on scope.category='review' and scope.scope=w.branch_id and scope.enabled
  where c.state in ('coordinator','management') and w.status not in ('done','published','reply_preserved')
  union all
  select 'sales', 'SLS-'||s.id, scope.desk_id,s.created_at,
    ((s.due_on+1)::timestamp at time zone 'Europe/Istanbul'),case when s.due_on < (now() at time zone 'Europe/Istanbul')::date then 'high' else 'normal' end, scope.scope
  from public.saha_visit_tasks s
  join app_private.task2_source_scope scope on scope.category='sales' and scope.scope=s.branch and scope.enabled
  where s.state='open' and s.due_on is not null
$$;
revoke all on function app_private.task2_source_snapshot() from public,anon,authenticated;

create function app_private.task2_finish_triage(p_id uuid,p_note text,p_actor uuid)
returns void language plpgsql set search_path='' as $$
declare t app_private.task2_org_tasks;
begin
  update app_private.task2_org_tasks set status='cancelled',version=version+1,updated_at=clock_timestamp()
    where id=p_id and status='pending' returning * into t;
  if found then
    insert into app_private.task2_org_events(task_id,version,actor_id,action,note)
      values(t.id,t.version,p_actor,'cancel',p_note);
  end if;
end $$;
revoke all on function app_private.task2_finish_triage(uuid,text,uuid) from public,anon,authenticated;

create function app_private.task2_on_coordinator_routed()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.triage_task_id is not null and old.task_id is null and new.task_id is not null then
    perform app_private.task2_finish_triage(new.triage_task_id,'Koordinatör ilgili ekibe görev yönlendirdi.',new.routed_by);
  end if;
  return new;
end $$;
revoke all on function app_private.task2_on_coordinator_routed() from public,anon,authenticated;
create trigger task2_close_routed_triage after update of task_id on app_private.task2_agent_cases
  for each row execute function app_private.task2_on_coordinator_routed();

create function app_private.task2_guard_triage()
returns trigger language plpgsql set search_path='' as $$
begin
  if (tg_op='DELETE' or new.status <> 'cancelled') and exists(
    select 1 from app_private.task2_agent_cases where triage_task_id=old.id
  ) then raise exception 'Bu görevi Ajan ve koordinatör ekranından yönlendirin' using errcode='22023'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function app_private.task2_guard_triage() from public,anon,authenticated;
create trigger task2_guard_triage before update of status or delete on app_private.task2_org_tasks
  for each row execute function app_private.task2_guard_triage();

create function app_private.task2_sync_live_sources()
returns integer language plpgsql security definer set search_path='' as $$
declare item record; job uuid; new_case uuid; actor uuid; current_case app_private.task2_agent_cases; imported integer:=0;
  title text; note text; effective_due timestamptz;
begin
  if not pg_try_advisory_xact_lock(734201292) then return 0; end if;
  for item in select * from app_private.task2_source_snapshot() order by deadline,ref loop
    select m.user_id into actor from app_private.task2_org_members m
    join app_private.task2_org_units u on u.id=m.unit_id and u.active
    join public.app_users a on a.id=m.user_id and a.is_active and a.auth_user_id is not null
    where m.unit_id=item.desk_id and m.permission='manage' order by m.user_id limit 1;
    if actor is null then continue; end if;

    title:=case item.category when 'review' then 'Google yorum takibi' else 'Saha satış takibi' end;
    note:=case item.category when 'review' then
      'Google görüşü Yorum Yönetimi ekranında doğrula. Gerekli kararı ve sorumlu ekibi belirle.'
      else 'Saha Satış ekranındaki açık takip kaydını doğrula. Sonraki adımı ve sorumlu ekibi belirle.' end;
    effective_due:=greatest(item.deadline,item.started+interval '1 second');
    select * into current_case from app_private.task2_agent_cases c
      where c.desk_id=item.desk_id and c.source_unit=item.desk_id and c.category=item.category and c.source_ref=item.ref
      for update;
    if found then
      update app_private.task2_agent_cases set response_due=effective_due,progress_due=effective_due,source_resolved_at=null
        where id=current_case.id and (source_resolved_at is not null or response_due is distinct from effective_due);
      if current_case.source_resolved_at is null then continue; end if;
      if current_case.task_id is not null then
        update app_private.task2_agent_cases c set task_id=null,routed_at=null,routed_by=null
          where c.id=current_case.id and exists(
            select 1 from app_private.task2_org_tasks t where t.id=c.task_id and t.status in ('closed','cancelled','declined')
          );
        if not found then continue; end if;
      end if;
      new_case:=current_case.id;
    else
      insert into app_private.task2_agent_cases(desk_id,source_unit,submitted_by,category,source_ref,summary,safety,received_at,response_due,progress_due,source_scope)
      values(item.desk_id,item.desk_id,actor,item.category,item.ref,note,false,item.started,effective_due,effective_due,item.scope_key)
      returning id into new_case;
    end if;

    job:=gen_random_uuid();
    insert into app_private.task2_org_tasks(id,source_id,target_id,created_by,title,description,restricted,priority,due_on)
      values(job,item.desk_id,item.desk_id,actor,title,note,true,item.priority,
        ((effective_due-interval '1 microsecond') at time zone 'Europe/Istanbul')::date);
    insert into app_private.task2_org_events(task_id,version,actor_id,action,note)
      values(job,1,actor,'create','TASK2 kaynak eşitlemesi');
    update app_private.task2_agent_cases set triage_task_id=job where id=new_case;
    imported:=imported+1;
  end loop;

  for current_case in
    select c.* from app_private.task2_agent_cases c
    where c.triage_task_id is not null and c.source_resolved_at is null
      and not exists(select 1 from app_private.task2_source_snapshot() s where s.category=c.category and s.ref=c.source_ref and s.desk_id=c.desk_id)
      and exists(select 1 from app_private.task2_source_scope scope where scope.category=c.category and scope.scope=c.source_scope and scope.desk_id=c.desk_id and scope.enabled)
    for update of c
  loop
    update app_private.task2_agent_cases set source_resolved_at=now() where id=current_case.id;
    perform app_private.task2_finish_triage(current_case.triage_task_id,'Kaynak sistemde işlem bekleyen kayıt kalmadı.',current_case.submitted_by);
  end loop;
  return imported;
end $$;
revoke all on function app_private.task2_sync_live_sources() from public,anon,authenticated;

create or replace function app_private.task2_agent_intake(p_action text,p_data jsonb)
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
          owner.full_name as owner_name, c.source_resolved_at is not null as source_resolved,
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
        where t.status is distinct from 'closed' and (c.source_resolved_at is null or (c.task_id is not null and t.status not in ('cancelled','declined')))
        order by c.safety desc,due_at,c.id limit 100
      ) result),'[]'::jsonb);
  end if;

  if p_action='submit' then
    if category_name is null or category_name not in ('complaint','finance','franchise','directive') then
      raise exception 'Bu kaynak yalnız sunucu eşitlemesiyle alınır' using errcode='42501';
    end if;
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
    if entry.triage_task_id is not null and not exists (select 1 from app_private.task2_source_snapshot() s
      where s.category=entry.category and s.ref=entry.source_ref and s.desk_id=entry.desk_id) then
      raise exception 'Kaynak kayıt artık işlem beklemiyor' using errcode='22023';
    end if;
    if entry.task_id is not null and not exists(
      select 1 from app_private.task2_org_tasks where id=entry.task_id and status in ('declined','cancelled')
    ) then raise exception 'Bu yönlendirme için zaten aktif bir görev var' using errcode='22023'; end if;
    destination := (p_data->>'target_id')::uuid;
    title := case entry.category when 'complaint' then 'Müşteri şikâyeti' when 'finance' then 'Finans incelemesi'
      when 'franchise' then 'Franchise takibi' when 'review' then 'Google yorum takibi' when 'sales' then 'Saha satış takibi' else 'Yönetim talimatı' end;
    new_task := gen_random_uuid();
    perform app_private.task2_org_action('create', jsonb_build_object(
      'id',new_task,'source_id',entry.desk_id,'target_id',destination,'restricted',true,
      'title',title || ' · ' || entry.source_ref,'description',concat_ws(E'\n\n',entry.summary,
        case when entry.risk_note is distinct from entry.summary then entry.risk_note end),
      'priority',case when entry.safety then 'urgent' else 'normal' end,
      'due_on',((entry.progress_due-case when entry.category='sales' then interval '1 microsecond' else interval '0' end) at time zone 'Europe/Istanbul')::date
    ));
    update app_private.task2_agent_cases c set task_id=new_task,routed_by=actor,routed_at=now_at where c.id=entry.id;
    insert into app_private.task2_agent_routes(case_id,task_id,routed_by) values(entry.id,new_task,actor);
    return jsonb_build_object('task_id',new_task);
  elsif p_action='read' then
    return jsonb_build_object('id',entry.id,'category',entry.category,'source_ref',entry.source_ref,'summary',entry.summary,
      'safety',entry.safety,'risk_note',entry.risk_note,'desk_id',entry.desk_id,'response_due',entry.response_due,'progress_due',entry.progress_due,
      'source_resolved',entry.source_resolved_at is not null, 'task_id',entry.task_id,
      'can_route',entry.source_resolved_at is null and (entry.task_id is null or exists(
        select 1 from app_private.task2_org_tasks where id=entry.task_id and status in ('declined','cancelled')
      )));
  end if;
  raise exception 'Geçersiz ajan işlemi' using errcode='22023';
exception when no_data_found or too_many_rows then
  raise exception 'Ajan kaydı veya yetkili ERP hesabı doğrulanamadı' using errcode='42501';
end $$;
