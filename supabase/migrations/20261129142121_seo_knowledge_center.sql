create table public.seo_knowledge_documents (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 revision integer not null default 1 check(revision between 1 and 100), approved_revision integer,
 archived boolean not null default false, updated_at timestamptz not null default now()
);
create index seo_knowledge_owner on public.seo_knowledge_documents(owner_id,updated_at desc);
create table public.seo_knowledge_revisions (
 document_id uuid not null references public.seo_knowledge_documents(id), version integer not null,
 content jsonb not null check(jsonb_typeof(content)='object' and length(content->>'body') between 1 and 20000 and length(content->>'title') between 1 and 180),
 created_at timestamptz not null default now(), primary key(document_id,version)
);
alter table public.seo_knowledge_documents add constraint seo_knowledge_approved_fk foreign key(id,approved_revision) references public.seo_knowledge_revisions(document_id,version);
create table public.seo_knowledge_events (
 id bigint generated always as identity primary key, document_id uuid not null references public.seo_knowledge_documents(id),
 actor_id uuid not null references auth.users(id), action text not null check(action in ('save','approve','archive','restore')),
 version integer not null, created_at timestamptz not null default now()
);
create index seo_knowledge_event_doc on public.seo_knowledge_events(document_id,id desc);
create table public.seo_knowledge_tests (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 query text not null check(length(query) between 1 and 3000), branch text not null, agent text not null,
 sources jsonb not null, conflicts jsonb not null, rating text check(rating in ('useful','needs_work')),
 created_at timestamptz not null default now()
);
create index seo_knowledge_test_owner on public.seo_knowledge_tests(owner_id,created_at desc);
alter table public.seo_knowledge_documents enable row level security;
alter table public.seo_knowledge_revisions enable row level security;
alter table public.seo_knowledge_events enable row level security;
alter table public.seo_knowledge_tests enable row level security;
revoke all on public.seo_knowledge_documents,public.seo_knowledge_revisions,public.seo_knowledge_events,public.seo_knowledge_tests from public,anon,authenticated;
grant all on public.seo_knowledge_documents,public.seo_knowledge_revisions,public.seo_knowledge_events,public.seo_knowledge_tests to service_role;
grant usage,select on sequence public.seo_knowledge_events_id_seq to service_role;

create function public.seo_knowledge_write(p_actor uuid,p_action text,p_id uuid default null,p_expected integer default 0,p_content jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.seo_knowledge_documents; v integer; begin
 if p_action not in ('save','approve','archive','restore') then raise exception 'INVALID_ACTION';end if;
 if p_action='save' then
  if jsonb_typeof(p_content)<>'object' or coalesce(length(trim(p_content->>'title')),0) not between 1 and 180 or coalesce(length(trim(p_content->>'body')),0) not between 1 and 20000 or coalesce(length(trim(p_content->>'change_note')),0) not between 1 and 1500 then raise exception 'INVALID_CONTENT';end if;
 end if;
 if p_id is null then
  if p_action<>'save' or p_expected<>0 then raise exception 'INVALID_ACTION';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text,0));
  if (select count(*) from public.seo_knowledge_documents where owner_id=p_actor)>=200 then raise exception 'LIBRARY_LIMIT';end if;
  insert into public.seo_knowledge_documents(owner_id) values(p_actor) returning * into d;v:=1;
 else
  select * into d from public.seo_knowledge_documents where id=p_id and owner_id=p_actor for update;
  if not found then raise exception 'NOT_FOUND';end if;
  if d.revision<>p_expected then raise exception 'REVISION_CONFLICT';end if;
  v:=d.revision;
  if p_action in ('save','approve') and d.archived then raise exception 'ARCHIVED';end if;
  if p_action='save' then v:=v+1;end if;
 end if;
 if p_action='save' then
  insert into public.seo_knowledge_revisions(document_id,version,content) values(d.id,v,p_content);
  update public.seo_knowledge_documents set revision=v,updated_at=now() where id=d.id;
 elsif p_action='approve' then
  if coalesce((select content->>'valid_until' from public.seo_knowledge_revisions where document_id=d.id and version=v),'')<>'' and (select (content->>'valid_until')::date from public.seo_knowledge_revisions where document_id=d.id and version=v)<(now() at time zone 'Europe/Istanbul')::date then raise exception 'EXPIRED';end if;
  update public.seo_knowledge_documents set approved_revision=v,updated_at=now() where id=d.id;
 else
  update public.seo_knowledge_documents set archived=(p_action='archive'),updated_at=now() where id=d.id;
 end if;
 insert into public.seo_knowledge_events(document_id,actor_id,action,version) values(d.id,p_actor,p_action,v);
 return jsonb_build_object('id',d.id,'revision',v);
end $$;
revoke all on function public.seo_knowledge_write(uuid,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.seo_knowledge_write(uuid,text,uuid,integer,jsonb) to service_role;

create function public.seo_knowledge_list(p_actor uuid) returns jsonb language sql security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'revision',d.revision,'approved_revision',d.approved_revision,'archived',d.archived,'updated_at',d.updated_at,'latest',l.content,'approved',a.content) order by d.updated_at desc),'[]'::jsonb)
 from public.seo_knowledge_documents d join public.seo_knowledge_revisions l on l.document_id=d.id and l.version=d.revision
 left join public.seo_knowledge_revisions a on a.document_id=d.id and a.version=d.approved_revision where d.owner_id=p_actor;
$$;
revoke all on function public.seo_knowledge_list(uuid) from public,anon,authenticated;
grant execute on function public.seo_knowledge_list(uuid) to service_role;
