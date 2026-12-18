create schema if not exists ototr_legal_private;
revoke all on schema ototr_legal_private from public, anon, authenticated;

create table ototr_legal_private.reviewers (
  user_id uuid primary key references auth.users(id),
  role text not null check (role in ('lawyer','admin')),
  active boolean not null default true
);
create table ototr_legal_private.versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  document jsonb not null,
  created_at timestamptz not null default now()
);
create table ototr_legal_private.reviews (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references ototr_legal_private.versions(id),
  clause_id text not null,
  reviewer uuid not null references auth.users(id),
  decision text not null check (decision in ('comment','changes','accepted')),
  choice integer,
  note text not null check (length(note) <= 5000),
  created_at timestamptz not null default now()
);
alter table ototr_legal_private.reviewers enable row level security;
alter table ototr_legal_private.versions enable row level security;
alter table ototr_legal_private.reviews enable row level security;
revoke all on all tables in schema ototr_legal_private from public, anon, authenticated;

create function public.franchise_legal_review_load() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r text; v ototr_legal_private.versions;
begin
  select role into r from ototr_legal_private.reviewers where user_id=u and active;
  if r is null then raise exception 'Hukuk inceleme yetkisi yok' using errcode='42501'; end if;
  select * into v from ototr_legal_private.versions order by created_at desc limit 1;
  if v.id is null then return jsonb_build_object('role',r,'version',null,'reviews','[]'::jsonb); end if;
  return jsonb_build_object('role',r,'id',v.id,'version',v.document,'reviews',
    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from
      (select id,clause_id,reviewer,decision,choice,note,created_at from ototr_legal_private.reviews
       where version_id=v.id and (reviewer=u or r='admin')) x), '[]'::jsonb),
    'user_id',u);
end $$;

create function public.franchise_legal_review_save(p_version uuid, p_clause text,
 p_decision text, p_choice integer, p_note text, p_expected uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v ototr_legal_private.versions; c jsonb; last_id uuid; result uuid;
begin
  if not exists(select 1 from ototr_legal_private.reviewers where user_id=u and active) then
    raise exception 'Hukuk inceleme yetkisi yok' using errcode='42501'; end if;
  select * into v from ototr_legal_private.versions order by created_at desc limit 1;
  if v.id is null or v.id <> p_version then raise exception 'Sürüm değişti; yeniden yükleyin'; end if;
  select value into c from jsonb_array_elements(v.document->'clauses') where value->>'id'=p_clause;
  if c is null then raise exception 'Madde bulunamadı'; end if;
  if p_decision not in ('comment','changes','accepted') or p_decision is null
     or p_note is null or length(p_note)>5000
     or (p_decision in ('comment','changes') and length(trim(p_note))=0)
     or (p_choice is not null and (p_choice<0 or p_choice>=jsonb_array_length(c->'options'))) then
    raise exception 'Geçersiz inceleme'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text || p_version::text || p_clause,0));
  select id into last_id from ototr_legal_private.reviews
    where version_id=p_version and clause_id=p_clause and reviewer=u order by created_at desc,id desc limit 1;
  if last_id is distinct from p_expected then raise exception 'Kayıt değişti; yeniden yükleyin'; end if;
  insert into ototr_legal_private.reviews(version_id,clause_id,reviewer,decision,choice,note)
    values(p_version,p_clause,u,p_decision,p_choice,p_note) returning id into result;
  return result;
end $$;
revoke all on function public.franchise_legal_review_load() from public, anon;
revoke all on function public.franchise_legal_review_save(uuid,text,text,integer,text,uuid) from public, anon;
grant execute on function public.franchise_legal_review_load() to authenticated;
grant execute on function public.franchise_legal_review_save(uuid,text,text,integer,text,uuid) to authenticated;
