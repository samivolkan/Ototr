-- User-authorized integration: Review Management may dispatch to Nilüfer.
-- No memberships, branch acceptance rights, or Google permissions change.
with added as (
 insert into app_private.task2_org_routes(source_id,target_id)
 select s.id,b.target_id from app_private.task2_org_units s
 join app_private.review_contact_branches b on b.branch_id='branch-google-nilufer'
 where s.name='Yorum Yönetimi' and s.kind='department' and s.active
 on conflict do nothing returning source_id,target_id
)
insert into app_private.task2_org_config_events(actor_id,action,payload)
select a.id,'grant_route',jsonb_build_object('source_id',r.source_id,'target_id',r.target_id,'origin','review_contact_migration','reason','Kullanıcı görüşme görevini ERP ve ajanlara bağlama talimatı verdi; şube kabul ve bağımsız kapanış yetkileri korundu.')
from added r join public.google_business_connections c on c.id='ototr-primary'
join public.app_users a on a.auth_user_id=c.connected_by and a.is_active;
