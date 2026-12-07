-- Nilüfer comment operations. Google writes remain in the existing guarded worker.
alter table public.google_review_work_items
  drop constraint google_review_work_status,
  add constraint google_review_work_status check (
    (kind = 'reply' and status in ('approval_pending','publishing','published','publish_failed','publish_unknown') and char_length(reply_text) > 0)
    or (kind = 'reply' and status in ('preparing','draft_failed') and reply_text = '' and approved_by is null and approved_at is null
        and published_at is null and (status = 'preparing') = (attempt_id is not null))
    or (kind = 'reply' and status = 'reply_preserved' and attempt_id is null and published_at is null)
    or (kind <> 'reply' and status in ('open','done'))
  );

create table app_private.review_ops_cases (
  work_item_id uuid primary key references public.google_review_work_items(id),
  state text not null check (state in ('automatic','coordinator','management','resolved')),
  reason text not null,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  opened_at timestamptz not null default now(),
  revision integer not null default 1,
  decision_note text
);

create table app_private.review_ops_events (
  id bigint generated always as identity primary key,
  work_item_id uuid not null references public.google_review_work_items(id),
  action text not null,
  state text,
  actor_id uuid references public.app_users(id),
  at timestamptz not null default clock_timestamp()
);
create index review_ops_events_period on app_private.review_ops_events(at,work_item_id);
create index review_ops_events_case on app_private.review_ops_events(work_item_id,at desc,id desc) where state is not null;

create table app_private.review_ops_daily (
  local_date date primary key,
  snapshot jsonb not null,
  generated_at timestamptz not null,
  coordinator_processed_at timestamptz,
  management_presented_at timestamptz
);

alter table app_private.review_ops_cases enable row level security;
alter table app_private.review_ops_events enable row level security;
alter table app_private.review_ops_daily enable row level security;
revoke all on app_private.review_ops_cases, app_private.review_ops_events, app_private.review_ops_daily from public,anon,authenticated;

create function app_private.review_ops_work_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.kind='reply' and new.branch_id='branch-google-nilufer' and new.connection_id='ototr-primary' then
    if new.status in ('published','draft_failed','publish_failed','reply_preserved')
       and (tg_op='INSERT' or old.status is distinct from new.status)
       and not (new.status in ('draft_failed','publish_failed') and exists (
         select 1 from app_private.review_ops_events e where e.work_item_id=new.id and e.action=new.status
           and e.at >= date_trunc('day',now(),'Europe/Istanbul')
       )) then
      insert into app_private.review_ops_events(work_item_id,action) values (new.id,new.status);
    end if;
  end if;
  return new;
end $$;
revoke all on function app_private.review_ops_work_event() from public,anon,authenticated;
create trigger review_ops_work_event after insert or update of status on public.google_review_work_items
  for each row execute function app_private.review_ops_work_event();

create function app_private.review_ops_refresh() returns void
language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(631845,1);
  with candidates as (
    select w.id, case
      when w.review_snapshot->>'legal_hold'='true' then 'legal'
      when w.review_snapshot ? 'rejection' then 'revision'
      when w.review_snapshot->>'reply_conflict'='true' then 'conflict'
      when w.review_snapshot->>'google_reply_state'='REJECTED' then 'google_rejected'
      when w.status='publish_unknown' or w.status='publishing' and w.updated_at<now()-interval '90 seconds' then
        case when w.approved_by is null or w.approved_at is null then 'publication_error' else 'verify' end
      when w.status='draft_failed' and g.failure_code ~ '^(timeout|provider_error|provider_429|provider_5[0-9]{2}|validation_502)$' then 'draft_retry'
      when w.status='draft_failed' then 'draft_technical'
      when w.status='publish_failed' then 'publication_error'
      when w.status='approval_pending' and (
        w.draft_source<>'openai' or w.review_snapshot->'ai_analysis'->>'requires_human_review' is distinct from 'false'
        or nullif(w.review_snapshot->'ai_analysis'->>'generation_id','') is null
        or coalesce(w.review_snapshot->>'rating','') not in ('4','5')
        or w.review_snapshot->>'manual_replacement'='true'
        or w.review_snapshot->>'edited_review'='true'
        or coalesce(w.review_snapshot->>'comment','') ~* 'avukat|dava|hukuk|mahkeme|tazminat|dolandır|kişisel veri|ayrımcılık|güvenlik|can güven|ücret iade|ciddi teknik'
        or not coalesce(p.auto_reply_enabled,false)
      ) then 'human_approval'
    end as reason
    from public.google_review_work_items w
    left join public.google_review_policies p on p.connection_id=w.connection_id
    left join lateral (
      select a.failure_code from public.google_review_ai_generations a
      where w.status='draft_failed' and a.connection_id=w.connection_id and a.branch_id=w.branch_id and a.review_id=w.review_id
        and a.created_at<=w.updated_at and a.created_at>=w.updated_at-interval '3 minutes'
      order by a.created_at desc limit 1
    ) g on true
    where w.connection_id='ototr-primary' and w.branch_id='branch-google-nilufer' and w.kind='reply'
      and w.status not in ('published','reply_preserved','preparing')
  ), changed as (
    insert into app_private.review_ops_cases as c(work_item_id,state,reason)
    select id,case when reason in ('verify','draft_retry') then 'automatic' else 'coordinator' end,reason
    from candidates where reason is not null
    on conflict(work_item_id) do update set
      state=excluded.state, reason=excluded.reason, attempts=0, next_attempt_at=now(), last_attempt_at=null,
      opened_at=case when c.state='resolved' then now() else c.opened_at end,
      revision=c.revision+1, decision_note=null
    where c.reason is distinct from excluded.reason or c.state='resolved'
    returning work_item_id,state
  )
  insert into app_private.review_ops_events(work_item_id,action,state)
  select work_item_id,case when state='automatic' then 'automatic_followup_started' else 'coordinator_assigned' end,state from changed;

  with changed as (
    update app_private.review_ops_cases c set state='coordinator',revision=c.revision+1
    where c.state='automatic' and c.next_attempt_at<=now()
      and c.attempts>=case c.reason when 'verify' then 6 else 2 end
      and exists (select 1 from public.google_review_work_items w where w.id=c.work_item_id and
        (c.reason='verify' and w.status in ('publishing','publish_unknown') or
         c.reason='draft_retry' and w.status='draft_failed'))
    returning work_item_id,state
  )
  insert into app_private.review_ops_events(work_item_id,action,state)
  select work_item_id,'retry_exhausted',state from changed;

  with changed as (
    update app_private.review_ops_cases c set state='resolved',revision=c.revision+1
    from public.google_review_work_items w
    where c.work_item_id=w.id and c.state<>'resolved' and (
      w.status in ('published','reply_preserved')
      or (c.state IN ('automatic','coordinator') and c.reason in ('draft_retry','draft_technical') and w.status='approval_pending'
        and w.draft_source='openai' and w.review_snapshot->'ai_analysis'->>'requires_human_review'='false')
    ) returning c.work_item_id,c.state
  )
  insert into app_private.review_ops_events(work_item_id,action,state)
  select work_item_id,'case_resolved',state from changed;
end $$;
revoke all on function app_private.review_ops_refresh() from public,anon,authenticated;

create function public.google_review_ops_claim(p_kind text)
returns table(id uuid,version integer,account_id text,location_id text,review_id text)
language plpgsql security definer set search_path='' as $$
begin
  if p_kind is null or p_kind not in ('verify','draft') then raise exception 'Invalid recovery kind'; end if;
  perform app_private.review_ops_refresh();
  return query
  with picked as (
    select c.work_item_id from app_private.review_ops_cases c join public.google_review_work_items w on w.id=c.work_item_id
    where c.state='automatic' and c.next_attempt_at<=now() and (
      p_kind='verify' and c.reason='verify' and c.attempts<6 and w.approved_by is not null and w.approved_at is not null
        and (w.status='publish_unknown' or w.status='publishing' and w.updated_at<now()-interval '90 seconds')
      or p_kind='draft' and c.reason='draft_retry' and c.attempts<2 and w.status='draft_failed'
    )
    order by c.next_attempt_at,c.work_item_id limit 1 for update of c skip locked
  ), claimed as (
    update app_private.review_ops_cases c set attempts=c.attempts+1,last_attempt_at=now(),
      next_attempt_at=now()+make_interval(mins => (case p_kind when 'verify' then 5 else 15 end) * (1 << least(c.attempts,4)))
    from picked where c.work_item_id=picked.work_item_id returning c.work_item_id
  ), recorded as (
    insert into app_private.review_ops_events(work_item_id,action)
    select work_item_id,case when p_kind='verify' then 'verification_attempt' else 'draft_retry_attempt' end from claimed
  )
  select w.id,w.version,w.account_id,w.location_id,w.review_id
  from claimed c join public.google_review_work_items w on w.id=c.work_item_id;
end $$;
revoke all on function public.google_review_ops_claim(text) from public,anon,authenticated;
grant execute on function public.google_review_ops_claim(text) to service_role;

create function app_private.review_ops_day(p_day date) returns void
language plpgsql security definer set search_path='' as $$
declare start_at timestamptz:=p_day::timestamp at time zone 'Europe/Istanbul';
        end_at timestamptz:=(p_day+1)::timestamp at time zone 'Europe/Istanbul';
begin
  if end_at>now() then raise exception 'Report period has not closed'; end if;
  insert into app_private.review_ops_daily(local_date,snapshot,generated_at)
  select p_day,jsonb_build_object(
    'verified',(select count(*) from (
      select work_item_id from app_private.review_ops_events where action='published' and at>=start_at and at<end_at
      union
      select w.id from public.google_review_audit_log a join public.google_review_work_items w on a.entity_id=w.id::text
      where w.branch_id='branch-google-nilufer' and w.connection_id='ototr-primary' and w.kind='reply'
        and a.connection_id=w.connection_id and a.created_at>=start_at and a.created_at<end_at
        and a.action in ('publish_reply','verify_reply','auto_publish_safe') and a.after_state->>'status'='published'
        and a.before_state->>'status' is distinct from 'published'
        and (a.before_state ? 'status' or w.published_at>=start_at and w.published_at<end_at)
    ) v),
    'actions',(select coalesce(jsonb_object_agg(action,n),'{}'::jsonb) from (
      select action,count(*) n from app_private.review_ops_events where at>=start_at and at<end_at group by action
    ) a),
    'open_at_close',(select count(*) from (
      select distinct on (work_item_id) state from app_private.review_ops_events where state is not null and at<end_at
      order by work_item_id,at desc,id desc
    ) s where state<>'resolved'),
    'carried_open',(select count(*) from (
      select distinct on (work_item_id) work_item_id,state from app_private.review_ops_events where state is not null and at<end_at
      order by work_item_id,at desc,id desc
    ) s where state<>'resolved' and exists (
      select 1 from app_private.review_ops_events e where e.work_item_id=s.work_item_id and e.state is not null and e.at<start_at
    )),
    'coverage_since',(select min(at) from app_private.review_ops_events where state is not null)
  ),clock_timestamp() on conflict(local_date) do nothing;
  -- COO-01 reviews the operational digest with deterministic rules. Human decisions remain open.
  update app_private.review_ops_daily set coordinator_processed_at=clock_timestamp()
    where local_date=p_day and coordinator_processed_at is null;
  update app_private.review_ops_daily set management_presented_at=clock_timestamp()
    where local_date=p_day and coordinator_processed_at is not null and management_presented_at is null;
end $$;
revoke all on function app_private.review_ops_day(date) from public,anon,authenticated;

create function app_private.review_ops_tick() returns void
language plpgsql security definer set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Europe/Istanbul';
begin
  perform app_private.review_ops_refresh();
  if local_now::time >= time '00:15' then perform app_private.review_ops_day(local_now::date-1); end if;
end $$;
revoke all on function app_private.review_ops_tick() from public,anon,authenticated;
select cron.schedule('ototr-review-operations','*/5 * * * *','select app_private.review_ops_tick()');

create function public.office_review_operations(
  p_action text default 'read', p_item uuid default null, p_revision integer default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path='' as $$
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
          coalesce(case_row.last_attempt_at,(work_row.review_snapshot->>'verification_at')::timestamptz) as last_attempt_at,
          case case_row.state when 'coordinator' then 'COO-01' when 'management' then 'GENERAL_MANAGER' else 'REV-01' end as owner
        from app_private.review_ops_cases case_row join public.google_review_work_items work_row on work_row.id=case_row.work_item_id
        where case_row.state<>'resolved' and (coordinator or case_row.state='management')
        order by case_row.opened_at,case_row.work_item_id
      ) r),
      'daily',(select to_jsonb(d) from app_private.review_ops_daily d where management_presented_at is not null order by local_date desc limit 1)
    );
  end if;

  select * into w from public.google_review_work_items where id=p_item and branch_id='branch-google-nilufer'
    and connection_id='ototr-primary' and kind='reply' for update;
  select * into c from app_private.review_ops_cases where work_item_id=p_item for update;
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
    values (w.id,case p_action when 'preserve' then 'existing_reply_preserved' when 'escalate' then 'management_requested' else 'management_returned' end,c.state,actor.id);
  return jsonb_build_object('state',c.state,'revision',c.revision);
end $$;
revoke all on function public.office_review_operations(text,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.office_review_operations(text,uuid,integer,text) to authenticated;
