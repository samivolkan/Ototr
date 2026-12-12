import { actors, orgCall } from './fixture.mjs';

const id = (prefix, number) => `${prefix}0000000-0000-0000-0000-${String(number).padStart(12,'0')}`;
const rows = [
  ['ceo','CEO',null,'headquarters','CEO'],
  ['gm','Genel Müdür','ceo','department','GENERAL_MANAGER'],
  ['franchise','Franchise Sorumlusu','gm','department','FRANCHISE_SALES'],
  ['hr','İK Sorumlusu','gm','department','HR'],
  ['finance','Finans Sorumlusu','gm','department','FINANCE'],
  ['manager','Şube Müdürü','gm','branch','BRANCH_MANAGER'],
  ['sales','Satış','manager','team','OPERATIONS'],
  ['secretary','Sekreter','manager','team','CRM_AGENT'],
  ['master','Ustalar','manager','team','INSPECTION_TECHNICIAN'],
];

export const hierarchy = Object.fromEntries(rows.map(([key,name,parent,kind,role],index) =>
  [key,{name,parent,kind,role,unit:id(4,index+1),user:id(5,index+1)}]));

const demoStaff = [
  ['coordinator', 'Koordinatör', 'gm', 'OPERATIONS', 'manage'],
  ['complaint-agent', 'Şikâyet Ajanı', 'manager', 'SUPPORT_AGENT', 'dispatch'],
  ['finance-agent', 'Finans Ajanı', 'finance', 'FINANCE', 'dispatch'],
  ['franchise-agent', 'Franchise Ajanı', 'franchise', 'FRANCHISE_SALES', 'dispatch'],
  ['review-agent', 'Yorum Ajanı', 'manager', 'CRM_AGENT', 'dispatch'],
  ['sales-agent', 'Satış Ajanı', 'sales', 'CRM_AGENT', 'dispatch'],
];
const demoPeople = {
  ...hierarchy,
  ...Object.fromEntries(demoStaff.map(([key,name,manager,role,permission], index) =>
    [key, {name,manager,role,permission,user:id(5,rows.length + index + 1)}])),
};

export async function seedHierarchy(db) {
  for (const [key, row] of Object.entries(hierarchy)) {
    const email=key+'@example.invalid';
    const branch=['manager','sales','secretary','master'].includes(key) ? hierarchy.manager.unit : null;
    await db.query('insert into auth.users values($1,$2)',[row.user,email]);
    await db.query('insert into public.app_users values($1,$1,$2,$3,$4,$5,true)',[row.user,branch,row.name,email,row.role]);
    await db.query('insert into app_private.task2_org_units(id,parent_id,name,kind) values($1,$2,$3,$4)',
      [row.unit,hierarchy[row.parent]?.unit??null,row.name,row.kind]);
    await db.query("insert into app_private.task2_org_members values($1,$2,'manage')",[row.unit,row.user]);
    actors[key]=row.user;
  }
  for (const [key, person] of Object.entries(demoPeople)) {
    if (!person.manager) continue;
    const email = key + '@example.invalid';
    const {unit} = hierarchy[person.manager];
    const branch = ['manager','sales'].includes(person.manager) ? hierarchy.manager.unit : null;
    await db.query('insert into auth.users values($1,$2)',[person.user,email]);
    await db.query('insert into public.app_users values($1,$1,$2,$3,$4,$5,true)',
      [person.user,branch,person.name,email,person.role]);
    await db.query('insert into app_private.task2_org_members values($1,$2,$3)',
      [unit,person.user,person.permission]);
    actors[key]=person.user;
  }
  const routes = [
    ['finance','manager'],['manager','finance'],['hr','manager'],['franchise','manager'],
    ['sales','secretary'],['secretary','master'],
  ];
  for (const [from,to] of routes) {
    await db.query('insert into app_private.task2_org_routes values($1,$2)',[hierarchy[from].unit,hierarchy[to].unit]);
  }
  await db.query('insert into app_private.task2_agent_desks values($1)',[hierarchy.gm.unit]);
}

export async function seedAgentWorkload(db) {
  const intake = (actor, action, data) => db.transaction(async tx => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actor]]);
    await tx.exec('set local role authenticated');
    return (await tx.query('select public.task2_agent_intake($1,$2) as data',[action,data])).rows[0].data;
  });
  const examples = [
    {reference:'DEMO-SIKAYET', category:'complaint', summary:'Geri arama için şube sorumlusunu belirle.'},
    {reference:'DEMO-FINANS', category:'finance', summary:'Örnek belgeyi incelemeye al.', team:'finance'},
    {reference:'DEMO-FRANCHISE', category:'franchise', summary:'Örnek başvurunun evrak listesini kontrol et.', team:'franchise', agent:'franchise-agent'},
    {reference:'DEMO-ONAY', category:'directive', summary:'Örnek şube kontrolünün sonucunu değerlendir.', team:'manager', agent:'review-agent', submitted:true},
  ];
  for (const example of examples) {
    await intake('secretary','submit',{
      category:example.category, source_ref:example.reference, summary:example.summary,
      source_unit:hierarchy.secretary.unit, desk_id:hierarchy.gm.unit,
    });
    if (!example.team) continue;
    const entry = await db.query('select id from app_private.task2_agent_cases where source_ref=$1',[example.reference]);
    const routed = await intake('coordinator','route',{id:entry.rows[0].id,target_id:hierarchy[example.team].unit});
    if (!example.agent) continue;
    const accepted = await orgCall(db,example.team,'accept',{id:routed.task_id,version:1,owner_id:actors[example.agent]});
    if (example.submitted) {
      await orgCall(db,example.agent,'submit',{id:routed.task_id,version:accepted.version,note:'Örnek şube kontrolü tamamlandı.'});
    }
  }
}

export function demoPage() {
  return '<!doctype html><html lang="tr"><meta charset="utf-8"><title>TASK2 hiyerarşi demosu</title><meta http-equiv="refresh" content="0;url=/isler/app/"><a href="/isler/app/">Demo panosunu aç</a></html>';
}

export function demoRoleScript(extraPeople = {}, memberGroups = []) {
  return `
window.OTOTRDemoMemberGroups=${JSON.stringify(memberGroups)};
const manualLogin=new URLSearchParams(location.search).get('login')==='1';
if(!manualLogin){
const demoRoles=${JSON.stringify(Object.fromEntries(Object.entries({...demoPeople,...Object.fromEntries(Object.entries(extraPeople).map(([key,row])=>[key,{name:row.name,user:row.id}]))}).map(([key,row])=>[key,{name:row.name,id:row.user}])))};
const roleKey='ototr-local-hierarchy-role';
const sessionKey='ototr-dealer-supabase-session-v1';
const currentRole=Object.hasOwn(demoRoles,localStorage.getItem(roleKey))?localStorage.getItem(roleKey):'gm';
function activateRole(role) {
  const expires=Date.now()+3600000;
  const claims=btoa(JSON.stringify({sub:demoRoles[role].id,exp:Math.floor(expires/1000)})).replace(/=+$/g,'');
  localStorage.removeItem('sb-127-auth-token');
  localStorage.setItem(roleKey,role);
  localStorage.setItem(sessionKey,JSON.stringify({
    access_token:'eyJhbGciOiJub25lIn0.'+claims+'.test',refresh_token:role,email:role+'@example.invalid',expires_at:expires,
  }));
}
let session;
try{session=JSON.parse(localStorage.getItem(sessionKey));}catch{}
if(session?.email!==currentRole+'@example.invalid'||session.expires_at<=Date.now())activateRole(currentRole);
const style=document.createElement('style');
style.textContent='.hierarchy-demo-role{max-width:190px;min-width:0;border:1px solid var(--border-strong);border-radius:7px;background:var(--surface);color:var(--text);font:inherit;padding:5px 7px}.hierarchy-demo-role:focus-visible{outline:2px solid var(--accent)}@media(max-width:560px){.hierarchy-demo-role{max-width:128px;font-size:12px}}';
document.head.append(style);
function addRoleSelect(){
  const search=document.querySelector('.topbar .topsearch');
  if(!search||search.nextElementSibling?.matches('.hierarchy-demo-role'))return;
  const select=document.createElement('select');
  select.className='hierarchy-demo-role';
  select.setAttribute('aria-label','Demo rolü');
  for(const [key,person] of Object.entries(demoRoles))select.add(new Option(person.name,key,false,key===currentRole));
  select.addEventListener('change',()=>{activateRole(select.value);location.assign('/isler/app/');});
  search.after(select);
}
new MutationObserver(addRoleSelect).observe(document.documentElement,{subtree:true,childList:true});
addRoleSelect();
}
`;
}
