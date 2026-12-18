-- TASK2 controlled completion and private proof. Applied to the isolated demo first.
create table app_private.task2_controlled_units (
  unit_id uuid primary key references app_private.task2_org_units(id)
);
create table app_private.task2_controlled_personal (
  scope text not null, task_id text not null, primary key(scope,task_id)
);
create table app_private.task2_proof_files (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('unit','personal')),
  scope text not null,
  task_id text not null,
  revision text not null,
  uploader_id uuid not null references public.app_users(id),
  name text not null check(length(name) between 1 and 120),
  mime text not null check(mime in ('application/pdf','image/png','image/jpeg','text/plain')),
  content bytea not null check(octet_length(content) between 1 and 1048576),
  uploaded_at timestamptz not null default clock_timestamp()
);
create index task2_proof_by_task on app_private.task2_proof_files(kind,scope,task_id,revision,uploaded_at desc);
insert into app_private.task2_controlled_units (unit_id)
select id from app_private.task2_org_units where active and name in ('Hukuk','İK','Finans');

alter table app_private.task2_controlled_units enable row level security;
alter table app_private.task2_controlled_personal enable row level security;
alter table app_private.task2_proof_files enable row level security;
revoke all on app_private.task2_controlled_units,app_private.task2_controlled_personal,app_private.task2_proof_files
from public,anon,authenticated;

create function app_private.task2_unit_needs_proof(p_target uuid)
returns boolean language sql stable set search_path='' as $$
  with recursive unit_tree(id,parent_id) as (
    select id,parent_id from app_private.task2_org_units where id=p_target
    union
    select u.id,u.parent_id from app_private.task2_org_units u join unit_tree t on t.parent_id=u.id
  )
  select exists(select 1 from unit_tree t join app_private.task2_controlled_units p on p.unit_id=t.id)
$$;
create function app_private.task2_personal_needs_proof(p_scope text,p_task jsonb,p_projects jsonb)
returns boolean language sql stable set search_path='' as $$
  select coalesce(p_task->'control_required'='true'::jsonb,false)
    or exists(select 1 from app_private.task2_controlled_personal where scope=p_scope and task_id=p_task->>'id')
    or exists(select 1 from public.app_users where id::text=p_task->>'assignee' and role in ('LEGAL','HR','FINANCE'))
    or exists(select 1 from jsonb_array_elements(coalesce(p_projects,'[]'::jsonb)) p
      where p->>'id'=p_task->>'project' and btrim(p->>'name') in ('Hukuk','İK','Finans'))
$$;

alter table app_private.task2_org_tasks add column proof_id uuid references app_private.task2_proof_files(id);

create function app_private.task2_unit_proof_gate()
returns trigger language plpgsql set search_path='' as $$
declare actor uuid;
begin
  if not app_private.task2_unit_needs_proof(new.target_id) then return new; end if;
  if tg_op='INSERT' then
    if new.status<>'pending' or new.proof_id is not null then
      raise exception 'Denetimli görev kabul aşamasında başlamalıdır' using errcode='42501';
    end if;
    return new;
  end if;
  if new.status=old.status then return new; end if;
  if new.status='submitted' then
    if old.status not in ('accepted','returned') then
      raise exception 'Önce görevi kabul edin' using errcode='42501';
    end if;
    if new.submitted_by is distinct from old.owner_id then
      raise exception 'Kanıtlı teslimi yalnız güncel görev sorumlusu yapabilir' using errcode='42501';
    end if;
    if not exists(select 1 from app_private.task2_org_members m
      join public.app_users a on a.id=m.user_id and a.is_active
      join app_private.task2_org_units u on u.id=m.unit_id and u.active
      where m.unit_id=old.source_id and m.permission='manage' and a.id<>new.submitted_by) then
      raise exception 'Gönderen birimde bağımsız bir yönetici tanımlanmalı' using errcode='22023';
    end if;
    select id into new.proof_id from app_private.task2_proof_files
    where kind='unit' and scope='' and task_id=old.id::text and revision=old.version::text
      and uploader_id=new.submitted_by order by uploaded_at desc, id limit 1;
    if new.proof_id is null then
      raise exception 'Güncel teslim için önce kanıt dosyası yükleyin' using errcode='22023';
    end if;
  elsif new.status='closed' then
    select id into actor from public.app_users where auth_user_id=auth.uid() and is_active;
    if old.status<>'submitted' or old.proof_id is null or actor is null
      or (actor is not distinct from old.owner_id or actor is not distinct from old.submitted_by)
      or not exists(select 1 from app_private.task2_org_members m
        join app_private.task2_org_units u on u.id=m.unit_id and u.active
        where m.unit_id=old.source_id and m.user_id=actor and m.permission='manage') then
      raise exception 'Kapanış için kanıt ve gönderen birimden bağımsız yönetici onayı gerekir' using errcode='42501';
    end if;
  elsif new.status='returned' then
    new.proof_id:=null;
  end if;
  return new;
end $$;
create trigger task2_unit_proof_gate before insert or update of status on app_private.task2_org_tasks
for each row execute function app_private.task2_unit_proof_gate();

create function app_private.task2_personal_proof_gate()
returns trigger language plpgsql set search_path='' as $$
declare item jsonb; previous jsonb; previous_tasks jsonb:='[]'::jsonb; previous_projects jsonb:='[]'::jsonb;
begin
  if tg_op='UPDATE' then
    previous_tasks:=coalesce(old.data->'tasks','[]'::jsonb);
    previous_projects:=coalesce(old.data->'projects','[]'::jsonb);
  end if;
  for item in select value from jsonb_array_elements(coalesce(new.data->'tasks','[]'::jsonb)) loop
    select value into previous from jsonb_array_elements(previous_tasks) where value->>'id'=item->>'id';
    if not (app_private.task2_personal_needs_proof(new.scope,item,new.data->'projects') or
      (previous is not null and app_private.task2_personal_needs_proof(new.scope,previous,previous_projects))) then continue; end if;
    insert into app_private.task2_controlled_personal values(new.scope,item->>'id') on conflict do nothing;
    if previous->>'status'='done' and item->>'status' is distinct from 'done' then
      raise exception 'Kapanmış denetimli görev yeniden açılamaz. Takip için yeni görev açın.' using errcode='42501';
    end if;
    if item->>'status'='done' and (previous->>'status' is distinct from 'done' or
      app_private.task2_assignment_revision(previous) is distinct from app_private.task2_assignment_revision(item))
      and not exists(select 1 from app_private.task2_deliveries d
        join app_private.task2_proof_files f on d.evidence_reference='TASK2-KANIT:'||f.id::text
          and f.kind='personal' and f.scope=d.scope and f.task_id=d.task_id and f.revision=d.source_revision
          and f.uploader_id=d.producer_id
        where d.scope=new.scope and d.task_id=item->>'id' and d.state='closed'
          and d.source_revision=app_private.task2_assignment_revision(item) and d.reviewer_id<>d.producer_id) then
      raise exception 'Denetimli görev hızlı kapatılamaz. Kanıt ve bağımsız yönetici onayı gerekir.' using errcode='42501';
    end if;
    if item->'archived'='true'::jsonb and previous->'archived' is distinct from 'true'::jsonb and item->>'status'<>'done' then
      raise exception 'Açık denetimli görev arşivlenemez.' using errcode='42501';
    end if;
  end loop;
  if exists(select 1 from jsonb_array_elements(previous_tasks) p
    where p->>'status'<>'done' and app_private.task2_personal_needs_proof(new.scope,p,previous_projects)
      and not exists(select 1 from jsonb_array_elements(coalesce(new.data->'tasks','[]'::jsonb)) n where n->>'id'=p->>'id')) then
    raise exception 'Açık denetimli görev silinemez.' using errcode='42501';
  end if;
  return new;
end $$;
create trigger task2_personal_proof_gate before insert or update of data on app_private.task2_workspace
for each row execute function app_private.task2_personal_proof_gate();

create function app_private.task2_personal_delivery_proof()
returns trigger language plpgsql set search_path='' as $$
declare payload jsonb; task jsonb; last_return timestamptz;
begin
  if new.state<>'submitted' then return new; end if;
  select data into payload from app_private.task2_workspace where scope=new.scope;
  select value into task from jsonb_array_elements(coalesce(payload->'tasks','[]'::jsonb)) where value->>'id'=new.task_id;
  if not app_private.task2_personal_needs_proof(new.scope,task,payload->'projects') then return new; end if;
  if tg_op='UPDATE' and old.state='rejected' then last_return:=old.reviewed_at; end if;
  if not exists(select 1 from app_private.task2_proof_files f
    where f.kind='personal' and f.scope=new.scope and f.task_id=new.task_id and f.revision=new.source_revision
      and f.uploader_id=new.producer_id and 'TASK2-KANIT:'||f.id::text=new.evidence_reference
      and (last_return is null or f.uploaded_at>last_return)) then
    raise exception 'Güncel teslim için yetkili kanıt dosyası gerekir' using errcode='22023';
  end if;
  return new;
end $$;
create trigger task2_personal_delivery_proof before insert or update of state on app_private.task2_deliveries
for each row execute function app_private.task2_personal_delivery_proof();

create function public.task2_proof(p_kind text,p_task_id text,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor public.app_users; unit_task app_private.task2_org_tasks; task jsonb; payload jsonb;
 scope_key text:=''; revision_key text; required boolean; can_read boolean; can_upload boolean;
 reviewer boolean; file_row app_private.task2_proof_files; content_bytes bytea; file_mime text;
begin
 if auth.uid() is null then raise exception 'ERP oturumu gerekli' using errcode='42501'; end if;
 select * into actor from public.app_users where auth_user_id=auth.uid() and is_active;
 if actor.id is null then raise exception 'Aktif ERP üyeliği gerekli' using errcode='42501'; end if;
 if p_kind is null or p_action is null or p_kind not in ('unit','personal') or p_action not in ('list','upload','download')
   or length(coalesce(p_task_id,'')) not between 1 and 100 then
   raise exception 'Geçersiz kanıt işlemi' using errcode='22023';
 end if;
 if p_kind='unit' then
   select * into unit_task from app_private.task2_org_tasks where id=p_task_id::uuid for update;
   if not found then raise exception 'Dosya erişim yetkisi gerekli' using errcode='42501'; end if;
   required:=app_private.task2_unit_needs_proof(unit_task.target_id);
   can_read:=exists(select 1 from app_private.task2_org_members m
     join app_private.task2_org_units u on u.id=m.unit_id and u.active
     where m.user_id=actor.id and (
       (m.unit_id=unit_task.target_id and actor.id=unit_task.owner_id and m.permission in ('manage','dispatch'))
       or (m.unit_id=unit_task.source_id and m.permission='manage'
         and not exists(select 1 from app_private.task2_org_events e
           where e.task_id=unit_task.id and e.owner_id=actor.id))));
   can_upload:=unit_task.status in ('accepted','returned') and actor.id=unit_task.owner_id;
   revision_key:=unit_task.version::text;
 else
   scope_key:=coalesce(actor.branch_id::text,'hq');
   select data into payload from app_private.task2_workspace where scope=scope_key for update;
   select value into task from jsonb_array_elements(coalesce(payload->'tasks','[]'::jsonb)) where value->>'id'=p_task_id;
   if not found then raise exception 'Dosya erişim yetkisi gerekli' using errcode='42501'; end if;
   required:=app_private.task2_personal_needs_proof(scope_key,task,payload->'projects');
   reviewer:=coalesce((select role='yonetici' from app_private.kokpit_roles where user_id=actor.id),
     actor.role in ('CEO','GENERAL_MANAGER','BRANCH_MANAGER'));
   can_upload:=task->>'assignee'=actor.id::text and task->>'status' in ('todo','backlog','progress')
     and task->'archived' is distinct from 'true'::jsonb;
   can_read:=reviewer or task->>'assignee'=actor.id::text;
   revision_key:=app_private.task2_assignment_revision(task);
 end if;
 if not coalesce(can_read,false) then raise exception 'Dosya erişim yetkisi gerekli' using errcode='42501'; end if;
 if p_action='list' then
   return jsonb_build_object('required',required,'can_upload',required and can_upload,
     'files',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'mime',mime,
       'bytes',octet_length(content),'revision',revision) order by uploaded_at desc)
       from app_private.task2_proof_files where kind=p_kind and scope=scope_key and task_id=p_task_id),'[]'::jsonb));
 end if;
 if p_action='download' then
   select * into file_row from app_private.task2_proof_files where kind=p_kind and scope=scope_key
      and task_id=p_task_id and id=(p_data->>'id')::uuid;
   if not found then raise exception 'Dosya bulunamadı' using errcode='22023'; end if;
   return jsonb_build_object('name',file_row.name,'mime',file_row.mime,'content',encode(file_row.content,'base64'));
 end if;
 if not required or not coalesce(can_upload,false) then
   raise exception 'Kanıt yüklemek için güncel görev sorumlusu olmalısınız' using errcode='42501';
 end if;
 file_mime:=p_data->>'mime';
 if jsonb_typeof(p_data) is distinct from 'object' or p_data-'mime'-'name'-'content'<>'{}'::jsonb
   or coalesce(length(p_data->>'content'),0) not between 4 and 1398104
   or coalesce(length(btrim(p_data->>'name')),0) not between 1 and 120
   or coalesce(p_data->>'name','') ~ '[[:cntrl:]/\\]'
   or file_mime is null or file_mime not in ('application/pdf','image/png','image/jpeg','text/plain') then
   raise exception 'En fazla 1 MB PDF, PNG, JPEG veya metin dosyası ekleyin' using errcode='22023';
 end if;
 content_bytes:=decode(p_data->>'content','base64');
 insert into app_private.task2_proof_files(kind,scope,task_id,revision,uploader_id,name,mime,content)
 values(p_kind,scope_key,p_task_id,revision_key,actor.id,btrim(p_data->>'name'),file_mime,content_bytes)
 returning * into file_row;
 return jsonb_build_object('id',file_row.id,'name',file_row.name);
end $$;
-- Trigger helpers are private. Only the narrow proof RPC is callable by logged-in users.
revoke all on function app_private.task2_unit_needs_proof(uuid),
 app_private.task2_personal_needs_proof(text,jsonb,jsonb),app_private.task2_unit_proof_gate(),
 app_private.task2_personal_proof_gate(),app_private.task2_personal_delivery_proof() from public,anon,authenticated;
revoke all on function public.task2_proof(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.task2_proof(text,text,text,jsonb) to authenticated;

