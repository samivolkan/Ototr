import { hierarchy } from './hierarchy-demo.mjs';

export async function seedSourceParityDemo(db) {
  const desk=hierarchy.gm.unit;
  await db.query(`insert into app_private.task2_source_scope(category,scope,desk_id,target_unit) values
    ('review','demo-google-nilufer',$1,null),('sales','Nilüfer',$1,null),
    ('complaint','demo-itiraz-formu',$1,null),('finance','erp-transactions',$1,$2),
    ('franchise','demo-franchise-formu',$1,$3)`,[desk,hierarchy.finance.unit,hierarchy.franchise.unit]);

  await db.exec(`
    insert into public.google_review_work_items values('74000000-0000-4000-8000-000000000001','demo-google-nilufer','approval_pending');
    insert into app_private.review_ops_cases values('74000000-0000-4000-8000-000000000001','coordinator',now()-interval '9 hours');
    insert into public.saha_visit_tasks values('74000000-0000-4000-8000-000000000002','Nilüfer','open',current_date-1,now()-interval '2 days');
    insert into public.public_complaints values('74000000-0000-4000-8000-000000000003','demo-itiraz-formu','new',now()-interval '9 hours','{}');
    insert into public.finance_transactions values('74000000-0000-4000-8000-000000000004','OVERDUE',current_date-1,now()-interval '3 days');
    insert into public.public_franchise_applications values('74000000-0000-4000-8000-000000000005','demo-franchise-formu','new',now()-interval '30 hours','{}');
  `);
  const first=await db.query('select app_private.task2_sync_live_sources() as count');
  const second=await db.query('select app_private.task2_sync_live_sources() as count');
  if (first.rows[0].count!==5 || second.rows[0].count!==0) throw new Error('Beş yerel kaynak tekilleştirilerek içe alınamadı');
}
