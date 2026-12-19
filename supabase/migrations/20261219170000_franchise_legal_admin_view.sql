-- Headquarters administrators may inspect all reviews, but cannot sign as lawyers.
create or replace function public.franchise_legal_review_load() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r text; v ototr_legal_private.versions;
begin
  select role into r from ototr_legal_private.reviewers where user_id=u and active;
  if u is not null and app_private.franchise_office_manager() then
    r := 'viewer';
  end if;
  if r is null then raise exception 'Hukuk inceleme yetkisi yok' using errcode='42501'; end if;
  select * into v from ototr_legal_private.versions order by created_at desc limit 1;
  if v.id is null then return jsonb_build_object('role',r,'version',null,'reviews','[]'::jsonb); end if;
  return jsonb_build_object('role',r,'id',v.id,'version',v.document,'reviews',
    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from
      (select id,clause_id,reviewer,decision,choice,note,created_at from ototr_legal_private.reviews
       where version_id=v.id and (reviewer=u or r in ('admin','viewer'))) x), '[]'::jsonb),
    'user_id',u);
end $$;
