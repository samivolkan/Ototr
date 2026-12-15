-- A distribution identifies exactly one atomic create_batch. Historical jobs
-- stay ungrouped: matching titles, dates and senders cannot prove membership.
alter table app_private.task2_org_tasks add column batch_id uuid;
create unique index task2_org_batch_target
  on app_private.task2_org_tasks(batch_id,target_id) where batch_id is not null;

-- Keep the existing task checks, event writer, visibility and action rules.
-- Its recursive 'create' and 'read' calls resolve through the new dispatcher.
alter function app_private.task2_org_action(text,jsonb) rename to task2_org_action_core;
revoke all on function app_private.task2_org_action_core(text,jsonb) from public,anon,authenticated;

create function app_private.task2_org_action(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  answer jsonb;
  item jsonb;
  job_ids uuid[];
  task_key uuid;
  anchor uuid;
  distribution uuid;
  prior_count int;
  related_count int;
  visible_anchor boolean := false;
begin
  if p_action = 'batch' then
    anchor := (p_data->>'id')::uuid;
    if anchor is null then raise exception 'Görev kimliği gerekli' using errcode='22023'; end if;
    -- Never accept a batch UUID as proof of access. A single or legacy job
    -- still goes through the original read checks, including missing records.
    select t.batch_id into distribution from app_private.task2_org_tasks t where t.id=anchor;
    if distribution is null then
      return jsonb_build_array(app_private.task2_org_action('read',jsonb_build_object('id',anchor)));
    end if;
    answer := '[]'::jsonb;
    -- Core read locks each visible job. Use the same order from every anchor.
    for task_key in
      select t.id from app_private.task2_org_tasks t where t.batch_id=distribution order by t.id
    loop
      begin
        item := app_private.task2_org_action('read',jsonb_build_object('id',task_key));
      exception when insufficient_privilege then
        if task_key=anchor then raise; end if;
        continue;
      end;
      if task_key=anchor then visible_anchor := true; end if;
      answer := answer || jsonb_build_array(item);
    end loop;
    if not visible_anchor then raise exception 'Görev erişimi yok' using errcode='42501'; end if;
    return answer;
  end if;

  if p_action='create_batch' then
    if jsonb_typeof(p_data->'targets') is distinct from 'array' then
      raise exception 'Hedef birim listesi gerekli' using errcode='22023';
    end if;
    if jsonb_array_length(p_data->'targets') not between 1 and 20 then
      raise exception 'Bir defada 1–20 farklı birim seçin' using errcode='22023';
    end if;
    select array_agg(distinct (entry->>'id')::uuid order by (entry->>'id')::uuid)
      into job_ids from jsonb_array_elements(p_data->'targets') entry;
    if cardinality(job_ids)<>jsonb_array_length(p_data->'targets') or array_position(job_ids,null) is not null then
      raise exception 'Her hedef için ayrı görev kimliği gerekli' using errcode='22023';
    end if;
    -- Serialize overlapping retries, including a concurrent single create.
    foreach task_key in array job_ids loop
      perform pg_advisory_xact_lock(hashtextextended('task2-create/'||task_key::text,0));
    end loop;
    select count(*) into prior_count from app_private.task2_org_tasks t where t.id=any(job_ids);
    -- Check original actor, exact payload, routing and target permissions
    -- before considering any existing records for an idempotent retry.
    answer := app_private.task2_org_action_core(p_action,p_data-'batch_id');
    if prior_count = 0 then
      distribution := gen_random_uuid();
      update app_private.task2_org_tasks t set batch_id=distribution where t.id=any(job_ids) and t.batch_id is null;
      get diagnostics related_count = row_count;
      if related_count<>cardinality(job_ids) then
        raise exception 'Dağıtım kaydedilemedi' using errcode='40001';
      end if;
    else
      select t.batch_id into distribution from app_private.task2_org_tasks t where t.id=job_ids[1];
      if prior_count<>cardinality(job_ids) or distribution is null or
         (select array_agg(t.id order by t.id) from app_private.task2_org_tasks t where t.batch_id=distribution)
           is distinct from job_ids then
        raise exception 'Görev kimlikleri başka bir atamada kullanılmış' using errcode='23505';
      end if;
    end if;
  elsif p_action='create' then
    task_key := (p_data->>'id')::uuid;
    perform pg_advisory_xact_lock(hashtextextended('task2-create/'||task_key::text,0));
    answer := app_private.task2_org_action_core(p_action,p_data-'batch_id');
  else
    answer := app_private.task2_org_action_core(p_action,p_data);
  end if;

  -- Enrich only rows returned by the authorized function, retaining its
  -- pagination order, detail field projection and status-specific actions.
  if p_action in ('list','create_batch') then
    return coalesce((
      select jsonb_agg(row_data.value || jsonb_build_object('batch_id',t.batch_id,'target_kind',u.kind)
        order by row_data.ordinality)
      from jsonb_array_elements(answer) with ordinality as row_data
      join app_private.task2_org_tasks t on t.id=(row_data.value->>'id')::uuid
      join app_private.task2_org_units u on u.id=t.target_id
    ),'[]'::jsonb);
  elsif p_action in ('read','create') then
    return answer || jsonb_build_object('target_kind',
      (select u.kind from app_private.task2_org_units u where u.id=(answer->>'target_id')::uuid));
  end if;
  return answer;
end $$;
revoke all on function app_private.task2_org_action(text,jsonb) from public,anon,authenticated;
grant execute on function app_private.task2_org_action(text,jsonb) to authenticated;

-- Rebind the invoker to the new dispatcher, preserving the existing API.
create or replace function public.task2_org_action(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select app_private.task2_org_action(p_action,p_data)
$$;
revoke all on function public.task2_org_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.task2_org_action(text,jsonb) to authenticated;
