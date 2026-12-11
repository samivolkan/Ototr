alter table app_private.review_ops_cases
  add column assigned_approver_id uuid references public.app_users(id) on delete set null;

CREATE OR REPLACE FUNCTION public.office_review_operations(p_action text DEFAULT 'read'::text, p_item uuid DEFAULT NULL::uuid, p_revision integer DEFAULT NULL::integer, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor public.app_users;
        c app_private.review_ops_cases;
        w public.google_review_work_items;
        coordinator boolean;
        management boolean;
        note_text text:=btrim(coalesce(p_note,''));
begin
  select * into actor from public.app_users where auth_user_id=auth.uid() and is_active;
  if actor.id is null then raise exception 'ERP oturumu gerekli.' using errcode='42501'; end if;
  coordinator:=exists (select 1 from app_private.reporter_settings s where s.singleton and s.owner_id=actor.id);
  management:=actor.role='GENERAL_MANAGER';
  if not (coordinator or management) then raise exception 'Yorum operasyonu yetkisi gerekli.' using errcode='42501'; end if;
  if p_action='read' then
    return jsonb_build_object(
      'can_coordinate',coordinator,'is_management',management,
      'checked_at',clock_timestamp(),
      'health',(select jsonb_build_object('enabled',enabled,'status',status,'last_success_at',last_success_at,
        'last_google_success_at',last_google_success_at,'reviewed',reviewed,'next_run_at',next_run_at,
        'last_finished_at',last_finished_at)
        from public.google_review_automation where branch_id='branch-google-nilufer'),
      'completed_today',(select count(distinct work_item_id) from app_private.review_ops_events where action in ('published','reply_preserved')
        and at>=date_trunc('day',now(),'Europe/Istanbul')),
      'cases',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
        select case_row.work_item_id,case_row.state,case_row.reason,case_row.revision,case_row.attempts,case_row.opened_at,case_row.decision_note,
          case when case_row.state='automatic' then case_row.next_attempt_at end as next_attempt_at,
          case when case_row.state='management' then left(work_row.review_snapshot->>'comment',180) end as comment_excerpt,
          case when case_row.state='management' then work_row.review_snapshot->>'rating' end as rating,
          case when case_row.state='management' then work_row.review_snapshot->>'review_date' end as review_date,
          case when case_row.state='management' then left(work_row.review_snapshot#>>'{rejection,reason}',120) end as rejection_reason,
          coalesce(case_row.last_attempt_at,(work_row.review_snapshot->>'verification_at')::timestamptz) as last_attempt_at,
          case case_row.state when 'coordinator' then 'COO-01' when 'management' then 'GENERAL_MANAGER' else 'REV-01' end as owner
        from app_private.review_ops_cases case_row join public.google_review_work_items work_row on work_row.id=case_row.work_item_id
        where case_row.state<>'resolved' and (coordinator or case_row.state='management')
        order by case_row.opened_at,case_row.work_item_id
      ) r),
      'queue_entries',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
        select queue_work.id as work_item_id,
          coalesce(queue_case.state,'approval_pending') as state,
          entered.at as queued_at,
          entered.action as queue_event,
          case when approver.id is not null and queue_case.state='coordinator' then
            jsonb_build_object('name',approver.full_name,'role',approver.role)
          end as assigned_approver
        from public.google_review_work_items queue_work
        left join app_private.review_ops_cases queue_case on queue_case.work_item_id=queue_work.id and queue_case.state<>'resolved'
        left join public.app_users approver on approver.id=queue_case.assigned_approver_id and approver.is_active
        left join lateral (
          select e.at,e.action from (
            select at,id,action,state,lag(state) over (order by at,id) as previous_state
            from app_private.review_ops_events
            where work_item_id=queue_work.id and state is not null and queue_case.state in ('coordinator','management')
          ) e where e.state=queue_case.state and e.previous_state is distinct from e.state
          union all
          select e.at,e.action from app_private.review_ops_events e
          where e.work_item_id=queue_work.id and e.state is null and e.action='approval_pending'
            and queue_case.work_item_id is null and queue_work.status='approval_pending'
          order by at desc limit 1
        ) entered on true
        where queue_work.connection_id='ototr-primary' and queue_work.branch_id='branch-google-nilufer' and queue_work.kind='reply'
          and (queue_case.state in ('coordinator','management') or (queue_case.work_item_id is null and queue_work.status='approval_pending'))
      ) q),
      'daily',(select to_jsonb(d) from app_private.review_ops_daily d where management_presented_at is not null order by local_date desc limit 1)
    );
  end if;

  select * into w from public.google_review_work_items where id=p_item and branch_id='branch-google-nilufer'
    and connection_id='ototr-primary' and kind='reply' for update;
  select * into c from app_private.review_ops_cases where work_item_id=p_item for update;
  if p_action='reopen_thanks' and management and c.state='resolved' and c.reason='revision'
     and c.revision=p_revision and w.status='cancelled' and w.approved_at is null and w.approved_by is null
     and w.published_at is null and w.review_snapshot->>'rating' in ('4','5')
     and not (w.review_snapshot ? 'legal_hold') and length(note_text) between 12 and 500 then
    update public.google_review_work_items set status='draft_failed',reply_text='',draft_source='manual',
      review_snapshot=review_snapshot-'rejection'-'ai_analysis',attempt_id=null,last_error=null,
      version=version+1,updated_by=auth.uid(),updated_at=now() where id=w.id;
    update app_private.review_ops_cases set state='automatic',reason='auth_recheck',attempts=0,next_attempt_at=now(),
      last_attempt_at=null,opened_at=now(),revision=revision+1,decision_note=note_text where work_item_id=w.id returning * into c;
    insert into app_private.review_ops_events(work_item_id,action,state,actor_id)
      values (w.id,'management_requested_fresh_draft',c.state,actor.id);
    return jsonb_build_object('state',c.state,'revision',c.revision);
  end if;
  if w.id is null or c.work_item_id is null or c.revision is distinct from p_revision
     or w.status not in ('approval_pending','draft_failed','publish_failed','publish_unknown') then
    raise exception 'İş değişti. Güncel listeyi açın.' using errcode='40001';
  end if;

  if p_action='preserve' and (coordinator and c.state='coordinator' or management and c.state='management')
     and c.reason='conflict' and w.review_snapshot->>'reply_conflict'='true'
     and nullif(btrim(w.review_snapshot->>'current_reply'),'') is not null then
    update public.google_review_work_items
      set status='reply_preserved',attempt_id=null,last_error=null,version=version+1,updated_at=now(),updated_by=auth.uid()
      where id=w.id;
    update app_private.review_ops_cases set state='resolved',revision=revision+1,decision_note=null
      where work_item_id=w.id returning * into c;
  elsif p_action='close_unanswered' and management and c.state='management'
     and c.reason='revision' and w.review_snapshot ? 'rejection'
     and not (w.review_snapshot ? 'legal_hold') and w.approved_at is null and w.approved_by is null
     and w.status='publish_failed' and w.published_at is null and length(note_text) between 12 and 500 then
    update public.google_review_work_items
      set status='cancelled',attempt_id=null,last_error=null,version=version+1,updated_at=now(),updated_by=auth.uid()
      where id=w.id;
    update app_private.review_ops_cases set state='resolved',revision=revision+1,decision_note=note_text
      where work_item_id=w.id returning * into c;
  elsif p_action='escalate' and coordinator and c.state='coordinator' and length(note_text) between 12 and 500 then
    update app_private.review_ops_cases set state='management',revision=revision+1,decision_note=note_text
      where work_item_id=w.id returning * into c;
  elsif p_action='return' and management and c.state='management' and length(note_text) between 12 and 500 then
    update app_private.review_ops_cases set state='coordinator',revision=revision+1,decision_note=note_text
      where work_item_id=w.id returning * into c;
  else
    raise exception 'Bu karar mevcut durum veya yetkiyle uygulanamaz.' using errcode='42501';
  end if;

  insert into app_private.review_ops_events(work_item_id,action,state,actor_id)
    values (w.id,case p_action when 'preserve' then 'existing_reply_preserved' when 'close_unanswered' then 'management_closed_unanswered' when 'escalate' then 'management_requested' else 'management_returned' end,c.state,actor.id);
  return jsonb_build_object('state',c.state,'revision',c.revision);
end $function$;
