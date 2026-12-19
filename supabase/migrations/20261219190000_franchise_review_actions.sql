-- Dealer access must be explicitly assigned to one published version.
alter table ototr_legal_private.reviewers add column version_id uuid references ototr_legal_private.versions(id);
alter table ototr_legal_private.reviewers drop constraint reviewers_role_check;
alter table ototr_legal_private.reviewers add constraint reviewers_role_check
  check (role in ('lawyer','admin','dealer') and (role <> 'dealer' or version_id is not null));
alter table ototr_legal_private.reviews drop constraint reviews_decision_check;
alter table ototr_legal_private.reviews add constraint reviews_decision_check
  check (decision in ('comment','changes','accepted','suggested','commercial_accepted'));

create or replace function public.franchise_legal_review_load() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r text; scope_id uuid; v ototr_legal_private.versions;
begin
  select * into v from ototr_legal_private.versions order by created_at desc limit 1;
  select role,version_id into r,scope_id from ototr_legal_private.reviewers where user_id=u and active;
  if u is not null and app_private.franchise_office_manager() then r := 'viewer'; end if;
  if r is null or (r='dealer' and scope_id is distinct from v.id) then
    raise exception 'İnceleme yetkisi yok' using errcode='42501'; end if;
  if v.id is null then return jsonb_build_object('role',r,'version',null,'reviews','[]'::jsonb); end if;
  return jsonb_build_object('role',r,'id',v.id,'version',v.document,'reviews',
    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from
      (select id,clause_id,reviewer,decision,choice,note,created_at from ototr_legal_private.reviews
       where version_id=v.id and (reviewer=u or r in ('admin','viewer'))) x), '[]'::jsonb),'user_id',u);
end $$;

create or replace function public.franchise_legal_review_save(p_version uuid, p_clause text,
 p_decision text, p_choice integer, p_note text, p_expected uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r text; scope_id uuid; v ototr_legal_private.versions;
 c jsonb; last_id uuid; result uuid;
begin
  select role,version_id into r,scope_id from ototr_legal_private.reviewers where user_id=u and active;
  select * into v from ototr_legal_private.versions order by created_at desc limit 1;
  if r is null or (r='dealer' and scope_id is distinct from v.id) then
    raise exception 'İnceleme yetkisi yok' using errcode='42501'; end if;
  if v.id is null or v.id <> p_version then raise exception 'Sürüm değişti; yeniden yükleyin'; end if;
  select value into c from jsonb_array_elements(v.document->'clauses') where value->>'id'=p_clause;
  if c is null then raise exception 'Madde bulunamadı'; end if;
  if p_decision is null or p_decision not in ('comment','changes','accepted','suggested','commercial_accepted')
     or (p_decision='accepted' and (r not in ('lawyer','admin') or p_choice is distinct from 0))
     or (p_decision='commercial_accepted' and r <> 'dealer')
     or (p_decision='suggested' and p_choice is distinct from 0)
     or p_note is null or length(p_note)>5000
     or (p_decision in ('comment','changes','suggested') and length(trim(p_note))=0)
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
