import { actors } from './fixture.mjs';

const unitId = number => '30000000-0000-0000-0000-' + String(number).padStart(12,'0');
export const demoUnits = {
  hq: unitId(1), dealer: unitId(2), branch: unitId(3), service: unitId(4),
  finance: unitId(5), franchise: unitId(6), peerDealer: unitId(7), peerBranch: unitId(8),
  coordinator: unitId(9),
};

export async function seedDemoUnits(db) {
  const u = demoUnits;
  const units = [
    [u.hq,null,'Test Genel Merkez','headquarters'],
    [u.dealer,u.hq,'Test Bayi','dealer'],
    [u.branch,u.dealer,'Demo Şube','branch'],
    [u.service,u.branch,'Müşteri İlişkileri','team'],
    [u.finance,u.hq,'Finans','department'],
    [u.franchise,u.hq,'Franchise','department'],
    [u.peerDealer,u.hq,'Demo Bayi B','dealer'],
    [u.peerBranch,u.peerDealer,'Demo Şube B','branch'],
    [u.coordinator,u.hq,'Demo Koordinasyon','department'],
  ];
  for (const unit of units) {
    await db.query('insert into app_private.task2_org_units(id,parent_id,name,kind) values ($1,$2,$3,$4)',unit);
  }
  for (const membership of [
    [u.hq,actors.admin,'manage'], [u.dealer,actors.worker,'manage'],
    [u.branch,actors.worker,'manage'], [u.service,actors.worker,'manage'],
    [u.finance,actors.other,'manage'], [u.franchise,actors.other,'manage'],
    [u.peerDealer,actors.other,'manage'], [u.peerBranch,actors.other,'manage'],
    [u.branch,actors.viewer,'view'], [u.coordinator,actors.admin,'manage'],
  ]) await db.query('insert into app_private.task2_org_members values ($1,$2,$3)',membership);
  for (const route of [
    [u.branch,u.coordinator],[u.peerBranch,u.coordinator],[u.coordinator,u.service],
    [u.coordinator,u.finance],[u.coordinator,u.franchise],
  ]) await db.query('insert into app_private.task2_org_routes values ($1,$2)',route);
  await db.query('insert into app_private.task2_org_config_admins values ($1)',[actors.admin]);
  await db.query('insert into app_private.task2_agent_desks values ($1),($2)',[u.hq,u.coordinator]);
}
