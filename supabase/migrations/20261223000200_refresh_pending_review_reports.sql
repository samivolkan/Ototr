-- Recalculate only the review section of unreviewed, closed-period reports.
-- Presented reports and coordinator decisions remain unchanged.
do $$
declare r app_private.reporter_reports; sections jsonb; span interval;
begin
  if not exists(select 1 from app_private.nilufer_review_reporting) then
    raise exception 'Doğrulanmış Nilüfer kaydı gerekli';
  end if;
  for r in select * from app_private.reporter_reports
    where period in ('daily','weekly','monthly') and status='coordinator_pending'
      and reviewed_at is null
      and exists(select 1 from jsonb_array_elements(snapshot->'sections') s
        where s->>'id'='reviews' and s->>'coverage'='missing')
    for update
  loop
    span:=case r.period when 'daily' then interval '1 day'
      when 'weekly' then interval '1 week' else interval '1 month' end;
    select jsonb_agg(case when s->>'id'='reviews' then s||jsonb_build_object(
      'rows',app_private.reporter_review_metrics(r.period_start,r.period_end),
      'previous_rows',app_private.reporter_review_metrics((r.period_start-span)::date,r.period_start),
      'coverage','partial','source','Doğrulanmış Google yorum kaydı',
      'limitation','Yalnız doğrulanmış şubeler. Yanıt durumu son senkronizasyon anına aittir.'
    ) else s end order by ord) into sections
    from jsonb_array_elements(r.snapshot->'sections') with ordinality as x(s,ord);
    update app_private.reporter_reports set snapshot=snapshot||jsonb_build_object(
      'sections',sections,'review_source_refreshed_at',now()),version=version+1
      where id=r.id;
    insert into app_private.reporter_events(report_id,action,payload)
      values(r.id,'review_source_refreshed',jsonb_build_object('source','nilufer_review_reporting'));
  end loop;
end $$;
