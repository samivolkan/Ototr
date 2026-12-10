create table app_private.task2_org_units (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references app_private.task2_org_units(id),
  name text not null check (length(btrim(name)) between 1 and 120),
  kind text not null check (kind in ('headquarters','dealer','branch','department','team')),
  active boolean not null default true,
  check (parent_id is distinct from id)
);
create index on app_private.task2_org_units(parent_id);
create unique index task2_org_unit_name_per_parent
  on app_private.task2_org_units(parent_id,lower(btrim(name))) where active and parent_id is not null;

create function app_private.task2_org_check_tree()
returns trigger language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(734201291);
  if new.parent_id is null and new.kind <> 'headquarters' then
    raise exception 'Alt birimler bir üst birime bağlanmalıdır' using errcode='23514';
  end if;
  if new.parent_id is not null and new.kind = 'headquarters' then
    raise exception 'Genel merkez kök birim olmalıdır' using errcode='23514';
  end if;
  if exists (
    with recursive lineage(id,parent_id) as (
      select id,parent_id from app_private.task2_org_units where id=new.parent_id
      union
      select u.id,u.parent_id from app_private.task2_org_units u join lineage l on u.id=l.parent_id
    )
    select 1 from lineage where id=new.id
  ) then raise exception 'Birim ağacı döngü içeremez' using errcode='23514'; end if;
  return new;
end $$;
revoke all on function app_private.task2_org_check_tree() from public,anon,authenticated;
create trigger task2_org_check_tree before insert or update of parent_id,kind
  on app_private.task2_org_units for each row execute function app_private.task2_org_check_tree();

create table app_private.task2_org_members (
  unit_id uuid references app_private.task2_org_units(id),
  user_id uuid references public.app_users(id),
  permission text not null check (permission in ('view','dispatch','manage')),
  primary key(unit_id,user_id)
);
create index on app_private.task2_org_members(user_id,unit_id);
create table app_private.task2_org_routes (
  source_id uuid references app_private.task2_org_units(id),
  target_id uuid references app_private.task2_org_units(id),
  primary key(source_id,target_id),
  check (source_id <> target_id)
);

create table app_private.task2_org_tasks (
  id uuid primary key,
  parent_id uuid references app_private.task2_org_tasks(id),
  source_id uuid not null references app_private.task2_org_units(id),
  target_id uuid not null references app_private.task2_org_units(id),
  created_by uuid not null references public.app_users(id),
  owner_id uuid references public.app_users(id),
  submitted_by uuid references public.app_users(id),
  title text not null check (length(title) between 1 and 160),
  description text not null check (length(description) <= 5000),
  restricted boolean not null default false,
  priority text not null check (priority in ('low','normal','high','urgent')),
  due_on date not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','submitted','closed','cancelled','returned')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on app_private.task2_org_tasks(target_id,updated_at desc,id);
create index on app_private.task2_org_tasks(source_id,updated_at desc,id);
create index on app_private.task2_org_tasks(parent_id);
create table app_private.task2_org_events (
  task_id uuid references app_private.task2_org_tasks(id),
  version integer not null,
  actor_id uuid not null references public.app_users(id),
  action text not null,
  note text not null check (length(note) <= 5000),
  occurred_at timestamptz not null default now(),
  owner_id uuid references public.app_users(id),
  primary key(task_id,version)
);

alter table app_private.task2_org_units enable row level security;
alter table app_private.task2_org_members enable row level security;
alter table app_private.task2_org_routes enable row level security;
alter table app_private.task2_org_tasks enable row level security;
alter table app_private.task2_org_events enable row level security;
revoke all on app_private.task2_org_units, app_private.task2_org_members, app_private.task2_org_routes,
  app_private.task2_org_tasks, app_private.task2_org_events from public, anon, authenticated;

create function app_private.task2_org_targets(p_source uuid)
returns table(unit_id uuid) language sql stable set search_path='' as $$
  with recursive ancestors(id,parent_id) as (
    select id,parent_id from app_private.task2_org_units where id=p_source and active
    union
    select u.id,u.parent_id from app_private.task2_org_units u join ancestors a on u.id=a.parent_id where u.active
  ), descendants(id) as (
    select id from app_private.task2_org_units where id=p_source and active
    union
    select u.id from app_private.task2_org_units u join descendants d on u.parent_id=d.id where u.active
  )
  select id from ancestors
  union select id from descendants
  union select r.target_id from app_private.task2_org_routes r where r.source_id=p_source
$$;
revoke all on function app_private.task2_org_targets(uuid) from public,anon,authenticated;

create function app_private.task2_org_path(p_unit uuid)
returns text language sql stable set search_path='' as $$
  with recursive lineage(id,parent_id,name,visited) as (
    select id,parent_id,name,array[id] from app_private.task2_org_units where id=p_unit
    union all
    select u.id,u.parent_id,u.name, l.visited || u.id
    from app_private.task2_org_units u join lineage l on u.id=l.parent_id
    where not u.id=any(l.visited)
  )
  select string_agg(name,' / ' order by cardinality(visited) desc) from lineage
$$;
revoke all on function app_private.task2_org_path(uuid) from public,anon,authenticated;

create function app_private.task2_org_action(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  job app_private.task2_org_tasks;
  parent_job app_private.task2_org_tasks;
  source_unit uuid;
  target_unit uuid;
  parent_task uuid;
  owner uuid;
  task_id uuid;
  sender_permission text;
  recipient_permission text;
  next_status text;
  note_text text := btrim(coalesce(p_data->>'note',''));
  cursor_at timestamptz;
  cursor_id uuid;
  can_send boolean;
  can_receive boolean;
  can_submit boolean;
  valid_actions text[];
  batch_item jsonb;
  batch_result jsonb := '[]'::jsonb;
begin
  select id into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;

  if p_action='directory' then
    return jsonb_build_object('sources',coalesce((
      select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'path',app_private.task2_org_path(u.id),'kind',u.kind,'permission',m.permission,
        'targets', case when m.permission='view' then '[]'::jsonb else coalesce((
          select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'path',app_private.task2_org_path(v.id),'kind',v.kind)
            order by app_private.task2_org_path(v.id),v.id)
          from app_private.task2_org_targets(u.id) r join app_private.task2_org_units v on v.id=r.unit_id
          where v.active and exists (
            select 1 from app_private.task2_org_members n join public.app_users a on a.id=n.user_id
            where n.unit_id=v.id and n.permission='manage' and a.is_active
          )
        ),'[]'::jsonb) end) order by u.kind,u.name,u.id)
      from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id
      where m.user_id=actor and u.active
    ),'[]'::jsonb));
  end if;

  if p_action='create_batch' then
    if jsonb_typeof(p_data->'targets') is distinct from 'array' then
      raise exception 'Hedef birim listesi gerekli' using errcode='22023';
    end if;
    if jsonb_array_length(p_data->'targets') not between 1 and 20
      or (select count(distinct x->>'target_id') from jsonb_array_elements(p_data->'targets') x)
        <> jsonb_array_length(p_data->'targets') then
      raise exception 'Bir defada 1–20 farklı birim seçin' using errcode='22023';
    end if;
    perform 1 from app_private.task2_org_units
      where id=(p_data->>'source_id')::uuid or id in (
        select (x->>'target_id')::uuid from jsonb_array_elements(p_data->'targets') x
      ) order by id for share;
    for batch_item in select x from jsonb_array_elements(p_data->'targets') x order by (x->>'id')::uuid loop
      batch_result := batch_result || jsonb_build_array(app_private.task2_org_action('create',
        (p_data-'targets') || jsonb_build_object('id',batch_item->>'id','target_id',batch_item->>'target_id')));
    end loop;
    return batch_result;
  end if;

  if p_action='report' then
    source_unit := (p_data->>'unit_id')::uuid;
    if not exists (
      select 1 from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id and u.active
      where m.unit_id=source_unit and m.user_id=actor and m.permission='manage'
    ) then raise exception 'Rapor için birim yöneticisi yetkisi gerekli' using errcode='42501'; end if;
    return coalesce((
      with recursive descendants(id) as (
        select source_unit
        union
        select u.id from app_private.task2_org_units u join descendants d on u.parent_id=d.id where u.active
      ), totals as (
        select target_id,
          count(*) filter (where status='pending') as pending,
          count(*) filter (where status in ('accepted','returned')) as in_progress,
          count(*) filter (where status='submitted') as submitted,
          count(*) filter (where status='closed') as closed,
          count(*) filter (where status in ('declined','cancelled')) as stopped,
          count(*) filter (where due_on < (now() at time zone 'Europe/Istanbul')::date
            and status in ('pending','accepted','returned','submitted')) as overdue
        from app_private.task2_org_tasks t join descendants d on d.id=t.target_id group by target_id
      )
      select jsonb_agg(jsonb_build_object('unit_id',u.id,'path',app_private.task2_org_path(u.id),
        'pending',coalesce(t.pending,0),'in_progress',coalesce(t.in_progress,0),'submitted',coalesce(t.submitted,0),
        'closed',coalesce(t.closed,0),'stopped',coalesce(t.stopped,0),'overdue',coalesce(t.overdue,0))
        order by app_private.task2_org_path(u.id),u.id)
      from descendants d join app_private.task2_org_units u on u.id=d.id left join totals t on t.target_id=d.id
    ),'[]'::jsonb);
  end if;

  if p_action='list' then
    cursor_at := (p_data->>'before_at')::timestamptz;
    cursor_id := (p_data->>'before_id')::uuid;
    if (cursor_at is null) <> (cursor_id is null) or coalesce(p_data->>'direction','all') not in ('all','incoming','outgoing') then
      raise exception 'Geçersiz liste filtresi' using errcode='22023';
    end if;
    return coalesce((
      select jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id desc) from (
        select t.id,t.title,t.due_on,t.priority,t.status,t.updated_at,s.name as source_name,d.name as target_name,
          t.due_on < (now() at time zone 'Europe/Istanbul')::date and t.status in ('pending','accepted','returned','submitted') as overdue
        from app_private.task2_org_tasks t
        join app_private.task2_org_units s on s.id=t.source_id
        join app_private.task2_org_units d on d.id=t.target_id
        where (cursor_at is null or (t.updated_at,t.id)<(cursor_at,cursor_id))
          and (coalesce(p_data->>'filter','all')='all'
            or (p_data->>'filter'='mine' and t.owner_id=actor and t.status in ('accepted','returned'))
            or (p_data->>'filter'='overdue' and t.due_on < (now() at time zone 'Europe/Istanbul')::date
              and t.status in ('pending','accepted','returned','submitted'))
            or t.status=p_data->>'filter')
          and (coalesce(p_data->>'search','')='' or strpos(lower(t.title),lower(left(p_data->>'search',160)))>0)
          and exists (
            select 1 from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id and u.active
            where m.user_id=actor and (
              (coalesce(p_data->>'direction','all')<>'incoming' and m.unit_id=t.source_id)
              or (coalesce(p_data->>'direction','all')<>'outgoing' and m.unit_id=t.target_id)
            )
            and (not t.restricted or m.permission='manage' or actor in (t.created_by,t.owner_id))
          )
        order by t.updated_at desc,t.id desc limit 30
      ) x
    ),'[]'::jsonb);
  end if;

  task_id := (p_data->>'id')::uuid;
  if task_id is null then raise exception 'Görev kimliği gerekli' using errcode='22023'; end if;

  if p_action='create' then
    source_unit := (p_data->>'source_id')::uuid;
    target_unit := (p_data->>'target_id')::uuid;
    parent_task := (p_data->>'parent_id')::uuid;
    perform 1 from app_private.task2_org_units where id in (source_unit,target_unit) order by id for share;
    if not exists (
      select 1 from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id and u.active
      where m.user_id=actor and m.unit_id=source_unit and m.permission in ('dispatch','manage')
    ) or not exists (
      select 1 from app_private.task2_org_targets(source_unit) route
      join app_private.task2_org_units u on u.id=route.unit_id and u.active
      join app_private.task2_org_members m on m.unit_id=u.id and m.permission='manage'
      join public.app_users a on a.id=m.user_id and a.is_active
      where route.unit_id=target_unit
    ) then raise exception 'Bu birimler arasında atama yetkisi bulunamadı' using errcode='42501'; end if;

    if parent_task is not null then
      select * into parent_job from app_private.task2_org_tasks where id=parent_task for update;
      if not found or parent_job.target_id<>source_unit or parent_job.status not in ('accepted','returned')
        or (parent_job.owner_id<>actor and not exists (
          select 1 from app_private.task2_org_members
          where unit_id=source_unit and user_id=actor and permission='manage'
        )) then raise exception 'Bu görev için alt iş açılamıyor' using errcode='42501'; end if;
      if (p_data->>'due_on')::date > parent_job.due_on then
        raise exception 'Alt işin termini ana işin terminini geçemez' using errcode='22023';
      end if;
    end if;

    insert into app_private.task2_org_tasks(id,parent_id,source_id,target_id,created_by,title,description,restricted,priority,due_on)
    values(task_id,parent_task,source_unit,target_unit,actor,btrim(p_data->>'title'),
      btrim(coalesce(p_data->>'description','')),coalesce((p_data->>'restricted')::boolean,false) or coalesce(parent_job.restricted,false),
      coalesce(p_data->>'priority','normal'),(p_data->>'due_on')::date)
    on conflict(id) do nothing;
    if found then
      insert into app_private.task2_org_events values(task_id,1,actor,'create','',now());
    elsif not exists (
      select 1 from app_private.task2_org_tasks t
      where t.id=task_id and t.created_by=actor and t.source_id=source_unit and t.target_id=target_unit
        and t.parent_id is not distinct from parent_task and t.title=btrim(p_data->>'title')
        and t.description=btrim(coalesce(p_data->>'description',''))
        and t.restricted=(coalesce((p_data->>'restricted')::boolean,false) or coalesce(parent_job.restricted,false))
        and t.priority=coalesce(p_data->>'priority','normal') and t.due_on=(p_data->>'due_on')::date
    ) then raise exception 'Atama kimliği zaten kullanılıyor' using errcode='23505'; end if;
  end if;

  select * into job from app_private.task2_org_tasks t where t.id=task_id and exists (
    select 1 from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id and u.active
    where m.user_id=actor and m.unit_id in (t.source_id,t.target_id)
      and (not t.restricted or m.permission='manage' or actor in (t.created_by,t.owner_id))
  ) for update;
  if not found then raise exception 'Görev erişimi yok' using errcode='42501'; end if;

  select m.permission into sender_permission from app_private.task2_org_members m
    join app_private.task2_org_units u on u.id=m.unit_id and u.active
    where m.unit_id=job.source_id and m.user_id=actor;
  select m.permission into recipient_permission from app_private.task2_org_members m
    join app_private.task2_org_units u on u.id=m.unit_id and u.active
    where m.unit_id=job.target_id and m.user_id=actor;

  can_send := coalesce(sender_permission='manage' or (sender_permission='dispatch' and actor=job.created_by),false);
  can_receive := coalesce(recipient_permission='manage',false);
  can_submit := can_receive or coalesce(recipient_permission='dispatch' and actor=job.owner_id,false);
  valid_actions := array_remove(array[
    case when can_receive and job.status='pending' then 'accept' end,
    case when can_receive and job.status='pending' then 'decline' end,
    case when can_submit and job.status in ('accepted','returned') then 'submit' end,
    case when can_send and job.status='submitted' and actor is distinct from job.owner_id
      and actor is distinct from job.submitted_by then 'close' end,
    case when can_send and job.status='submitted' and actor is distinct from job.owner_id
      and actor is distinct from job.submitted_by then 'return' end,
    case when can_receive and job.status in ('accepted','returned') then 'reassign' end,
    case when (can_send or can_submit) and job.status in ('pending','accepted','returned','submitted') then 'note' end,
    case when can_send and job.status in ('pending','accepted','returned','declined') then 'cancel' end
  ],null);

  if p_action not in ('read','create') then
    if not coalesce(p_action=any(valid_actions),false) then
      raise exception 'Bu görev adımı için yetki veya durum uygun değil' using errcode='42501';
    end if;
    if (p_data->>'version')::int is distinct from job.version then
      raise exception 'Görev güncellendi. Yenileyip tekrar deneyin.' using errcode='40001';
    end if;
    if p_action in ('decline','submit','return','cancel','reassign','note') and note_text='' then
      raise exception 'Bu işlem için açıklama gerekli' using errcode='22023';
    end if;
    if p_action in ('submit','cancel') and exists (
      select 1 from app_private.task2_org_tasks t where t.parent_id=job.id and
      (p_action='submit' and t.status not in ('closed','cancelled') or p_action='cancel' and t.status not in ('closed','declined','cancelled'))
    ) then raise exception 'Açık veya sonuçlanmamış alt işler var' using errcode='22023'; end if;
    if p_action='submit' and not exists (
      select 1 from app_private.task2_org_members m join public.app_users a on a.id=m.user_id and a.is_active
      join app_private.task2_org_units u on u.id=m.unit_id and u.active
      where m.unit_id=job.source_id and a.id<>actor and a.id is distinct from job.owner_id
        and (m.permission='manage' or (m.permission='dispatch' and a.id=job.created_by))
    ) then
      raise exception 'Gönderen birimde bu teslimi bağımsız onaylayabilecek aktif bir yetkili bulunamadı' using errcode='22023';
    end if;
    if p_action in ('accept','reassign') then
      owner := coalesce((p_data->>'owner_id')::uuid,actor);
      if not exists (
        select 1 from app_private.task2_org_members m join public.app_users a on a.id=m.user_id and a.is_active
        where m.unit_id=job.target_id and m.user_id=owner and m.permission in ('manage','dispatch')
      ) then raise exception 'Alıcı birimde aktif görev yetkisi gerekli' using errcode='42501'; end if;
      if p_action='reassign' and owner=job.owner_id then
        raise exception 'Devir için farklı bir görev sorumlusu seçin' using errcode='22023';
      end if;
    end if;
    next_status := case p_action when 'accept' then 'accepted' when 'decline' then 'declined'
      when 'submit' then 'submitted' when 'close' then 'closed' when 'return' then 'returned'
      when 'cancel' then 'cancelled' when 'reassign' then job.status when 'note' then job.status end;
    update app_private.task2_org_tasks set status=next_status,version=job.version+1,
      owner_id=case when p_action in ('accept','reassign') then owner else job.owner_id end,
      submitted_by=case when p_action='submit' then actor else job.submitted_by end,updated_at=clock_timestamp()
      where id=job.id returning * into job;
    insert into app_private.task2_org_events values(job.id,job.version,actor,p_action,note_text,now(),owner);
    -- Return fresh capabilities for the new state.
    return app_private.task2_org_action('read',jsonb_build_object('id',job.id));
  end if;

  return (to_jsonb(job)-'created_by'-'owner_id'-'submitted_by'-'parent_id') || jsonb_build_object(
    'source_name',(select name from app_private.task2_org_units where id=job.source_id),
    'target_name',(select name from app_private.task2_org_units where id=job.target_id),
    'source_path',app_private.task2_org_path(job.source_id),
    'target_path',app_private.task2_org_path(job.target_id),
    'actions',to_jsonb(valid_actions),
    'owner_name',(select full_name from public.app_users where id=job.owner_id),
    'eligible_owners',case when can_receive and job.status in ('pending','accepted','returned') then coalesce((
      select jsonb_agg(jsonb_build_object('id',a.id,'name',a.full_name) order by a.full_name,a.id)
      from app_private.task2_org_members m join public.app_users a on a.id=m.user_id and a.is_active
      where m.unit_id=job.target_id and m.permission in ('manage','dispatch') and a.id is distinct from job.owner_id
    ),'[]'::jsonb) else '[]'::jsonb end,
    'can_delegate',can_submit and job.status in ('accepted','returned'),
    'child_counts',(
      select jsonb_build_object('total',count(*),'open',count(*) filter (where status not in ('closed','cancelled')))
      from app_private.task2_org_tasks where parent_id=job.id
    ),
    'children',coalesce((
      select jsonb_agg(jsonb_build_object('id',child.id,'title',child.title,'status',child.status) order by child.created_at,child.id)
      from app_private.task2_org_tasks child where child.parent_id=job.id and exists (
        select 1 from app_private.task2_org_members m join app_private.task2_org_units u on u.id=m.unit_id and u.active
        where m.user_id=actor and m.unit_id in (child.source_id,child.target_id)
          and (not child.restricted or m.permission='manage' or actor in (child.created_by,child.owner_id))
      )
    ),'[]'::jsonb),
    'events',coalesce((
      select jsonb_agg(jsonb_build_object('action',e.action,'note',e.note,'occurred_at',e.occurred_at,
        'actor_name',a.full_name,'owner_name',person.full_name) order by e.version)
      from app_private.task2_org_events e join public.app_users a on a.id=e.actor_id
      left join public.app_users person on person.id=e.owner_id where e.task_id=job.id
    ),'[]'::jsonb)
  );
exception when no_data_found or too_many_rows then
  raise exception 'Tekil ve aktif ERP hesabı gerekli' using errcode='42501';
end $$;

revoke all on function app_private.task2_org_action(text,jsonb) from public,anon,authenticated;
grant execute on function app_private.task2_org_action(text,jsonb) to authenticated;
create function public.task2_org_action(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select app_private.task2_org_action(p_action,p_data)
$$;
revoke all on function public.task2_org_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.task2_org_action(text,jsonb) to authenticated;


-- The first configuration administrator is provisioned by the database owner.
create table app_private.task2_org_config_admins (
  user_id uuid primary key references public.app_users(id)
);
create table app_private.task2_org_config_events (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.app_users(id),
  action text not null,
  payload jsonb not null,
  occurred_at timestamptz not null default now()
);
alter table app_private.task2_org_config_admins enable row level security;
alter table app_private.task2_org_config_events enable row level security;
revoke all on app_private.task2_org_config_admins,app_private.task2_org_config_events from public,anon,authenticated;

create function app_private.task2_org_config(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  unit uuid;
  other_unit uuid;
  member uuid;
  role_to_grant text;
  audit_data jsonb;
begin
  select id into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
  if not exists (select 1 from app_private.task2_org_config_admins where user_id=actor) then
    if p_action='read' then return jsonb_build_object('allowed',false); end if;
    raise exception 'Birim yapılandırma yetkisi gerekli' using errcode='42501';
  end if;
  if p_action='read' then
    return jsonb_build_object('allowed',true,
      'units',coalesce((select jsonb_agg(
        jsonb_build_object('id',u.id,'name',u.name,'path',app_private.task2_org_path(u.id),
          'parent_id',u.parent_id,'kind',u.kind,'active',u.active)
        order by app_private.task2_org_path(u.id),u.id)
        from app_private.task2_org_units u),'[]'::jsonb),
      'routes',coalesce((select jsonb_agg(to_jsonb(r) order by r.source_id,r.target_id)
        from app_private.task2_org_routes r),'[]'::jsonb),
      'members',coalesce((select jsonb_agg(jsonb_build_object('unit_id',m.unit_id,'name',a.full_name,
        'active',a.is_active,'permission',m.permission) order by m.unit_id,a.full_name,m.user_id)
        from app_private.task2_org_members m join public.app_users a on a.id=m.user_id),'[]'::jsonb)
    );
  end if;

  unit := (p_data->>'unit_id')::uuid;
  other_unit := (p_data->>'target_id')::uuid;
  if p_action='create_unit' then
    if unit is not null and not exists(select 1 from app_private.task2_org_units where id=unit and active) then
      raise exception 'Aktif bir üst birim seçin' using errcode='22023';
    end if;
    insert into app_private.task2_org_units(parent_id,name,kind)
      values(unit,btrim(p_data->>'name'),p_data->>'kind') returning id into unit;
    audit_data := jsonb_build_object('unit_id',unit);
  elsif p_action in ('grant_member','revoke_member') then
    if unit is null then raise exception 'Birim seçin' using errcode='22023'; end if;
    perform 1 from app_private.task2_org_units where id=unit for update;
    if not found then raise exception 'Birim bulunamadı' using errcode='22023'; end if;
    select id into strict member from public.app_users
      where lower(email)=lower(btrim(p_data->>'email')) and (is_active or p_action='revoke_member');
    role_to_grant := p_data->>'permission';
    if (p_action='revoke_member' or role_to_grant<>'manage') and exists (
      select 1 from app_private.task2_org_members m join public.app_users a on a.id=m.user_id
      where m.unit_id=unit and m.user_id=member and m.permission='manage' and a.is_active
    ) and not exists (
      select 1 from app_private.task2_org_members m join public.app_users a on a.id=m.user_id
      where m.unit_id=unit and m.user_id<>member and m.permission='manage' and a.is_active
    ) and exists (
      select 1 from app_private.task2_org_tasks t where (t.source_id=unit or t.target_id=unit)
      and t.status not in ('closed','cancelled','declined')
    ) then raise exception 'Açık işler varken birimin son aktif yöneticisi kaldırılamaz' using errcode='22023'; end if;
    if p_action='grant_member' then
      if not exists(select 1 from app_private.task2_org_units where id=unit and active) then
        raise exception 'Aktif birim seçin' using errcode='22023';
      end if;
      insert into app_private.task2_org_members values(unit,member,role_to_grant)
        on conflict(unit_id,user_id) do update set permission=excluded.permission;
    else
      delete from app_private.task2_org_members where unit_id=unit and user_id=member;
    end if;
    audit_data := jsonb_build_object('unit_id',unit,'user_id',member,'permission',role_to_grant);
  elsif p_action='rename_unit' then
    update app_private.task2_org_units set name=btrim(p_data->>'name') where id=unit;
    if not found then raise exception 'Birim bulunamadı' using errcode='22023'; end if;
    audit_data := jsonb_build_object('unit_id',unit,'name',btrim(p_data->>'name'));
  elsif p_action in ('grant_route','revoke_route') then
    if unit is null or other_unit is null or unit=other_unit then
      raise exception 'İki farklı birim seçin' using errcode='22023';
    end if;
    if p_action='grant_route' then
      if (select count(*) from app_private.task2_org_units where id in (unit,other_unit) and active)<>2 then
        raise exception 'İki aktif birim seçin' using errcode='22023';
      end if;
      insert into app_private.task2_org_routes values(unit,other_unit) on conflict do nothing;
    else
      delete from app_private.task2_org_routes where source_id=unit and target_id=other_unit;
    end if;
    audit_data := jsonb_build_object('source_id',unit,'target_id',other_unit);
  else
    raise exception 'Geçersiz yapılandırma işlemi' using errcode='22023';
  end if;
  insert into app_private.task2_org_config_events(actor_id,action,payload) values(actor,p_action,audit_data);
  return app_private.task2_org_config('read','{}'::jsonb);
exception when no_data_found or too_many_rows then
  raise exception 'Tekil ERP hesabı bulunamadı' using errcode='42501';
end $$;
revoke all on function app_private.task2_org_config(text,jsonb) from public,anon,authenticated;
grant execute on function app_private.task2_org_config(text,jsonb) to authenticated;

create function public.task2_org_config(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select app_private.task2_org_config(p_action,p_data)
$$;
revoke all on function public.task2_org_config(text,jsonb) from public,anon,authenticated;
grant execute on function public.task2_org_config(text,jsonb) to authenticated;
