import { actors, orgCall } from './fixture.mjs';
import { hierarchy } from './hierarchy-demo.mjs';

export const departments = [
  ['hukuk','Hukuk','LEGAL','Örnek sözleşme maddesini incele'],
  ['ik','İK','HR','Örnek işe alım evrakını kontrol et'],
  ['finans','Finans','FINANCE','Örnek ödeme belgesini incele'],
  ['franchise','Franchise','FRANCHISE_SALES','Örnek bayi başvurusunu değerlendir'],
  ['operasyon','Merkez Operasyon','OPERATIONS','Örnek şube aksiyonunu değerlendir'],
  ['raporlama','Raporlama','OPERATIONS','Örnek haftalık raporu kontrol et'],
  ['seo','SEO','MARKETING','Örnek görünürlük kaydını incele'],
  ['pazarlama','Pazarlama','MARKETING','Örnek kampanya taslağını değerlendir'],
  ['teknik','Teknik Kalite','QUALITY_AUDITOR','Örnek kalite kontrolünü değerlendir'],
  ['destek','BT ve Destek','SUPPORT_AGENT','Örnek destek talebini değerlendir'],
  ['akademi','Akademi','ACADEMY_MANAGER','Örnek eğitim planını incele'],
  ['yorum','Merkez Yorum Yönetimi','CRM_AGENT','Örnek yorum takibini incele'],
  ['satis','Merkez Satış','OPERATIONS','Örnek satış takibini incele'],
  ['sikayet','Merkez Müşteri Şikâyetleri','SUPPORT_AGENT','Örnek müşteri dönüşü planını incele'],
];

const makeId = (prefix,index) => `${prefix}0000000-0000-4000-8000-${String(index).padStart(12,'0')}`;
export const departmentPeople = Object.fromEntries(departments.map(([key, name], index) =>
  [key+'-lead',{name:name+' Demo Sorumlusu',id:makeId(8,index*2+1)}]));

export const departmentMemberGroups = departments.map(([key,name]) => ({
  name,
  leadId:departmentPeople[key+'-lead'].id,
}));

export async function seedDepartmentRoster(db) {
  const desk=hierarchy.gm.unit;
  const existingUnits={ik:hierarchy.hr.unit,finans:hierarchy.finance.unit,franchise:hierarchy.franchise.unit};
  for (const [index,[key,name,role,title]] of departments.entries()) {
    const existing=await db.query('select id,name from app_private.task2_org_units where parent_id=$2 and active and (name=$1 or id=$3)',[name,desk,existingUnits[key]??null]);
    if (existing.rows.length > 1) throw new Error('Birden çok demo birimi bulundu: '+name);
    const current=existing.rows[0];
    const unit=current?.id ?? makeId(9,index+1);
    if(!current) {
      await db.query("insert into app_private.task2_org_units(id,parent_id,name,kind) values($1,$2,$3,'department')",[unit,desk,name]);
    } else if(current.name!==name) {
      await db.query('update app_private.task2_org_units set name=$1 where id=$2',[name,unit]);
    }
    const actor=key+'-lead';
    const person=departmentPeople[actor];
    const email=actor+'@example.invalid';
    await db.query('insert into auth.users values($1,$2)',[person.id,email]);
    await db.query("insert into public.app_users values($1,$1,null,$2,$3,$4,true)",[person.id,person.name,email,role]);
    await db.query("insert into app_private.task2_org_members values($1,$2,'manage')",[unit,person.id]);
    actors[actor]=person.id;
    const task=await orgCall(db,'coordinator','create',{
      id:makeId(6,index+1),source_id:desk,target_id:unit,restricted:true,
      title:'Demo · '+title,due_on:new Date(Date.now()+86400000).toISOString().slice(0,10),
    });
    await orgCall(db,actor,'accept',{id:task.id,version:task.version});
  }
}

export function departmentRosterPage() {
  const rows=departments.map(([key,name,,title])=>
    `<tr><th scope="row">${name}</th><td>${departmentPeople[key+'-lead'].name}</td><td>${title}</td></tr>`).join('');
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>TASK2 demo birim kadrosu</title>
  <style>body{font:16px system-ui;color:#222;background:#f6f6f3;margin:24px}main{max-width:1050px;margin:auto}table{border-collapse:collapse;width:100%;background:white}th,td{text-align:left;padding:10px;border-bottom:1px solid #ddd}div{overflow:auto}</style>
  <main><a href="/isler/app/">TASK2 demosuna dön</a><h1>Demo birim kadrosu</h1>
  <p>Örnek hesaplar Koordinatör üzerinden görev alır. Sorumlu hesabı kendi birimiyle sınırlıdır. Teslimi Koordinatör onaylar.</p>
  <div><table><thead><tr><th scope="col">Birim</th><th scope="col">Sorumlu</th><th scope="col">Örnek görev</th></tr></thead><tbody>${rows}</tbody></table></div></main></html>`;
}
