create table ototr_legal_private.ai_proposals (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references ototr_legal_private.versions(id),
  clause_id text not null, part_id text not null,
  proposed_text text not null check(length(proposed_text) between 1 and 12000),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table ototr_legal_private.ai_acceptances (
  proposal_id uuid not null references ototr_legal_private.ai_proposals(id),
  reviewer uuid not null references auth.users(id), review_role text not null,
  accepted_at timestamptz not null default now(), primary key(proposal_id,reviewer)
);
alter table ototr_legal_private.ai_proposals enable row level security;
alter table ototr_legal_private.ai_acceptances enable row level security;
revoke all on ototr_legal_private.ai_proposals,ototr_legal_private.ai_acceptances from public,anon,authenticated;

create function public.franchise_legal_ai_store(p_actor uuid,p_version uuid,p_clause text,p_part text,p_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if p_actor is null or p_clause !~ '^[0-9]{1,3}$' or p_part !~ '^[0-9]{1,3}(\.[0-9]{1,3}[a-z]?)?$'
    or length(p_text) not between 1 and 12000 then raise exception 'Geçersiz öneri'; end if;
  insert into ototr_legal_private.ai_proposals(version_id,clause_id,part_id,proposed_text,created_by)
  values(p_version,p_clause,p_part,p_text,p_actor) returning id into result;
  return result;
end $$;
revoke all on function public.franchise_legal_ai_store(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.franchise_legal_ai_store(uuid,uuid,text,text,text) to service_role;

create function public.franchise_legal_ai_list() returns jsonb
language plpgsql security definer set search_path='' as $$
declare access_info jsonb; u uuid:=auth.uid();
begin
  access_info:=public.franchise_legal_review_load();
  return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'clause_id',p.clause_id,
    'part_id',p.part_id,'text',p.proposed_text,'created_at',p.created_at,
    'accepted',exists(select 1 from ototr_legal_private.ai_acceptances a where a.proposal_id=p.id and a.reviewer=u
      and not exists(select 1 from ototr_legal_private.ai_acceptances b join ototr_legal_private.ai_proposals q on q.id=b.proposal_id
        where b.reviewer=u and q.version_id=p.version_id and q.clause_id=p.clause_id and q.part_id=p.part_id
          and b.accepted_at>a.accepted_at)))
    order by p.created_at) from ototr_legal_private.ai_proposals p
    where p.version_id=(access_info->>'id')::uuid and (p.created_by=u or access_info->>'role' in ('manager','admin'))),'[]'::jsonb);
end $$;

create function public.franchise_legal_ai_accept(p_proposal uuid,p_confirm boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare access_info jsonb; u uuid:=auth.uid(); p ototr_legal_private.ai_proposals;
begin
  access_info:=public.franchise_legal_review_load();
  select * into p from ototr_legal_private.ai_proposals where id=p_proposal;
  if u is null or access_info->>'role'='viewer' or not coalesce(p_confirm,false) or p.id is null or p.version_id is distinct from (access_info->>'id')::uuid
     or not (p.created_by=u or access_info->>'role' in ('manager','admin')) then
    raise exception 'Öneri onay yetkisi yok' using errcode='42501'; end if;
  insert into ototr_legal_private.ai_acceptances(proposal_id,reviewer,review_role)
    values(p.id,u,access_info->>'role') on conflict(proposal_id,reviewer)
      do update set accepted_at=now(),review_role=excluded.review_role;
  return true;
end $$;
revoke all on function public.franchise_legal_ai_list(),public.franchise_legal_ai_accept(uuid,boolean) from public,anon;
grant execute on function public.franchise_legal_ai_list(),public.franchise_legal_ai_accept(uuid,boolean) to authenticated;
