create function public.task2_correction_intervene(p_task_id uuid,p_action text default 'read',p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; job app_private.task2_org_tasks; window_row app_private.task2_correction_sla;
  new_owner uuid; hours integer; new_due timestamptz; note_text text; eligible jsonb;
begin
  select id into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
  if p_action='read' then
    select * into job from app_private.task2_org_tasks where id=p_task_id;
  else
    select * into job from app_private.task2_org_tasks where id=p_task_id for update;
  end if;
  select s.* into window_row from app_private.task2_correction_sla s
    where s.task_id=p_task_id order by s.return_version desc limit 1;
  if job.status is distinct from 'returned' or window_row.escalated_at is null or not exists (
    select 1 from app_private.task2_agent_desks d
    join app_private.task2_org_units u on u.id=d.unit_id and u.active
    join app_private.task2_org_members m on m.unit_id=d.unit_id and m.permission='manage' and m.user_id=actor
    where d.unit_id=coalesce((select c.desk_id from app_private.task2_agent_cases c where c.task_id=job.id),job.source_id)
  ) then
    if p_action='read' then return null; end if;
    raise exception 'Gecikmiş düzeltme için Koordinatör yetkisi gerekli' using errcode='42501';
  end if;
  perform public.task2_org_action('read',jsonb_build_object('id',job.id));

  if p_action='read' then
    select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.full_name) order by u.full_name,u.id),'[]') into eligible
    from app_private.task2_org_members m join public.app_users u on u.id=m.user_id and u.is_active
    join app_private.task2_org_units unit on unit.id=m.unit_id and unit.active
    where m.unit_id=job.target_id and m.permission in ('manage','dispatch')
      and u.id is distinct from job.owner_id and u.id<>actor;
    return jsonb_build_object('eligible_owners',eligible,'due_at',window_row.due_at);
  end if;

  if (p_data->>'version')::integer is distinct from job.version then
    raise exception 'Görev güncellendi. Yenileyip tekrar deneyin.' using errcode='40001';
  end if;
  note_text:=btrim(coalesce(p_data->>'note',''));
  if length(note_text) not between 1 and 1000 then
    raise exception '1–1000 karakterlik gerekçe gerekli' using errcode='22023';
  end if;
  if p_action='extend' then
    hours:=(p_data->>'hours')::integer;
    if hours is null or hours not between 1 and 168 then
      raise exception 'Ek süre 1–168 saat olmalı' using errcode='22023';
    end if;
    new_owner:=job.owner_id;
  elsif p_action='reassign' then
    new_owner:=(p_data->>'owner_id')::uuid;
    if new_owner is not distinct from job.owner_id or new_owner=actor or not exists (
      select 1 from app_private.task2_org_members m join public.app_users u on u.id=m.user_id and u.is_active
      join app_private.task2_org_units unit on unit.id=m.unit_id and unit.active
      where m.unit_id=job.target_id and m.user_id=new_owner and m.permission in ('manage','dispatch')
    ) then raise exception 'Alıcı birimden farklı ve aktif bir sorumlu seçin' using errcode='22023';
    end if;
    hours:=24;
  else
    raise exception 'Geçersiz düzeltme işlemi' using errcode='22023';
  end if;

  new_due:=clock_timestamp()+make_interval(hours=>hours);
  update app_private.task2_org_tasks set owner_id=new_owner, version=version+1, updated_at=clock_timestamp()
    where id=job.id returning * into job;
  insert into app_private.task2_correction_sla(task_id,return_version,due_at) values(job.id,job.version,new_due);
  insert into app_private.task2_org_events(task_id,version,actor_id,action,note,owner_id)
  values(job.id,job.version,actor,case when p_action='extend' then 'correction_extended' else 'reassign' end,
    note_text||' · Yeni son teslim '||to_char(new_due at time zone 'Europe/Istanbul','DD.MM.YYYY HH24:MI'),new_owner);
  return public.task2_org_action('read',jsonb_build_object('id',job.id));
exception when no_data_found or too_many_rows then
  raise exception 'Tekil ve aktif ERP hesabı gerekli' using errcode='42501';
end $$;
revoke all on function public.task2_correction_intervene(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.task2_correction_intervene(uuid,text,jsonb) to authenticated;

