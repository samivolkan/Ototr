-- One existing TASK2 task, linked to a review. No Google publication or reply mutation.
create table app_private.review_contact_branches (
 branch_id text primary key,
 target_id uuid not null references app_private.task2_org_units(id),
 desk_id uuid not null references app_private.task2_agent_desks(unit_id)
);
create table app_private.review_contact_tasks (
 work_item_id uuid primary key references public.google_review_work_items(id),
 task_id uuid not null unique references app_private.task2_org_tasks(id),
 requested_owner uuid not null references public.app_users(id),
 created_at timestamptz not null default now()
);
alter table app_private.review_contact_branches enable row level security;
alter table app_private.review_contact_tasks enable row level security;
revoke all on app_private.review_contact_branches,app_private.review_contact_tasks from public,anon,authenticated;
insert into app_private.review_contact_branches
select 'branch-google-nilufer',u.id,d.unit_id from app_private.task2_org_units u
join app_private.task2_agent_desks d on true
join app_private.task2_org_units desk on desk.id=d.unit_id and desk.active and desk.kind='headquarters' and desk.name='OTOTR Genel Merkez'
where u.name='OTOTR Bursa Nilüfer · OTOTR-BRS-001' and u.kind='branch' and u.active;

create function public.review_contact_task(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; w public.google_review_work_items; binding app_private.review_contact_branches;
 link app_private.review_contact_tasks; result jsonb; directory jsonb; sources jsonb; person uuid;
 source_id uuid; task_id uuid; agent_id uuid; due date; note text; permitted boolean;
begin
 select id into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
 select * into strict w from public.google_review_work_items where id=(p_data->>'work_item_id')::uuid and connection_id='ototr-primary' and kind='reply';
 select * into binding from app_private.review_contact_branches where branch_id=w.branch_id;
 if not found then raise exception 'Bu şubenin görüşme görevi yönlendirmesi henüz yapılandırılmadı.' using errcode='22023'; end if;
 directory:=app_private.task2_org_action('directory','{}');
 select coalesce(jsonb_agg(s),'[]'::jsonb) into sources from jsonb_array_elements(directory->'sources') s
 where exists(select 1 from jsonb_array_elements(s->'targets') t where t->>'id'=binding.target_id::text);
 permitted:=jsonb_array_length(sources)>0 or exists(select 1 from app_private.task2_org_members where user_id=actor and unit_id=binding.target_id);
 if not permitted then raise exception 'Bu şubenin görüşme görevine erişiminiz yok.' using errcode='42501'; end if;
 select * into link from app_private.review_contact_tasks where work_item_id=w.id;
 if p_action='read' then
  return jsonb_build_object('task',case when link.task_id is not null then app_private.task2_org_action('read',jsonb_build_object('id',link.task_id)) else null end,
   'sources',sources,'target_id',binding.target_id,'owners',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.full_name) order by a.full_name)
    from app_private.task2_org_members m join public.app_users a on a.id=m.user_id and a.is_active where m.unit_id=binding.target_id and m.permission in ('manage','dispatch')),'[]'::jsonb));
 end if;
 if p_action<>'create' then raise exception 'Desteklenmeyen görüşme işlemi.' using errcode='22023'; end if;
 -- Serialize two browsers creating the same review contact task.
 perform pg_advisory_xact_lock(hashtextextended('review-contact:'||w.id::text,0));
 select * into link from app_private.review_contact_tasks where work_item_id=w.id;
 if found then return jsonb_build_object('task',app_private.task2_org_action('read',jsonb_build_object('id',link.task_id)),'existing',true); end if;
 source_id:=(p_data->>'source_id')::uuid;person:=(p_data->>'owner_id')::uuid;due:=(p_data->>'due_on')::date;note:=btrim(coalesce(p_data->>'note',''));
 if not exists(select 1 from jsonb_array_elements(sources) s where s->>'id'=source_id::text) then raise exception 'Gönderen birim yetkisi yok.' using errcode='42501'; end if;
 if not exists(select 1 from app_private.task2_org_members m join public.app_users a on a.id=m.user_id and a.is_active where m.unit_id=binding.target_id and m.user_id=person and m.permission in ('manage','dispatch')) then raise exception 'Şubeden aktif görev sorumlusu seçin.' using errcode='42501'; end if;
 if due is null or due<(now() at time zone 'Europe/Istanbul')::date or due>(now() at time zone 'Europe/Istanbul')::date+30 or length(note) not between 10 and 1500 then raise exception 'Görüşme talimatı ve bugün ile 30 gün arasında son tarih gerekli.' using errcode='22023'; end if;
 task_id:=gen_random_uuid();
 result:=app_private.task2_org_action('create',jsonb_build_object('id',task_id,'source_id',source_id,'target_id',binding.target_id,
  'title','Müşteriyle görüş · Google yorumu','description',note||E'\n\nYorum: '||coalesce(w.review_snapshot->>'rating','?')||' yıldız · '||left(coalesce(w.review_snapshot->>'comment','Yorum metni yok.'),1200)||E'\nYorum kaydı: '||w.id||E'\nGoogle yanıtı korunacak. Kimlik/iletişim bilgisi yalnız doğrulanmış müşteri kaydından kullanılacak. Görüşme sonucu, yapılan işlem ve sonraki adım kaydedilecek.',
  'priority','normal','restricted',true,'due_on',due));
 -- Assignment uses the existing target-manager permission and audit trail.
 if not (result->'actions' ? 'accept') then raise exception 'Şube adına kişi atamak için alıcı birimde görev yönetme yetkisi gerekli.' using errcode='42501'; end if;
 result:=app_private.task2_org_action('accept',jsonb_build_object('id',task_id,'version',(result->>'version')::int,'owner_id',person));
 insert into app_private.review_contact_tasks(work_item_id,task_id,requested_owner) values(w.id,task_id,person);
 insert into app_private.task2_agent_cases(desk_id,source_unit,submitted_by,category,source_ref,summary,safety,received_at,response_due,progress_due,task_id,routed_by,routed_at)
 values(binding.desk_id,source_id,actor,'review','RVC-'||w.id,'Şubeye müşteri görüşmesi atandı. Google yanıtı ayrı korunur; görüşme sonucu ve bağımsız kapanış takip edilir.',false,now(),least(now()+interval '24 hours',(due+1)::timestamp at time zone 'Europe/Istanbul'),(due+1)::timestamp at time zone 'Europe/Istanbul',task_id,actor,now()) returning id into agent_id;
 insert into app_private.task2_agent_routes(case_id,task_id,routed_by) values(agent_id,task_id,actor);
 return jsonb_build_object('task',result,'existing',false);
exception when no_data_found or too_many_rows then raise exception 'Aktif ERP hesabı ve tekil yorum kaydı gerekli.' using errcode='42501';
end $$;
revoke all on function public.review_contact_task(text,jsonb) from public,anon;
grant execute on function public.review_contact_task(text,jsonb) to authenticated;
