import { actors, orgCall } from './fixture.mjs';
import { hierarchy } from './hierarchy-demo.mjs';

export const draftSla = {
  review: { title:'Yorum', team:'Yorum Takibi', backup:'Merkez Yorum Yönetimi', accept:4, deliver:24 },
  sales: { title:'Satış', team:'Saha Satış', backup:'Merkez Satış', accept:4, deliver:48 },
  complaint: { title:'Şikâyet', team:'Müşteri İlişkileri', backup:'Merkez Müşteri Şikâyetleri', accept:2, deliver:24 },
};

export const slaDemoPeople = {
  'nilufer-sla': { name:'Nilüfer Demo Ekip Sorumlusu', id:'70000000-0000-4000-8000-000000000001' },
  'gebze-sla': { name:'Gebze Demo Ekip Sorumlusu', id:'70000000-0000-4000-8000-000000000002' },
  'merkez-sla': { name:'Merkez Demo Ekip Sorumlusu', id:'70000000-0000-4000-8000-000000000003' },
};

export async function seedBranchSlaDemo(db, now = new Date()) {
  const desk = hierarchy.gm.unit;
  const uuid = index => '71000000-0000-4000-8000-' + String(index).padStart(12,'0');
  const branches = [
    { name:'Nilüfer', unit:uuid(1), actor:'nilufer-sla' },
    { name:'Gebze', unit:uuid(2), actor:'gebze-sla' },
  ];
  for (const branch of branches) {
    await db.query("insert into app_private.task2_org_units(id,parent_id,name,kind) values($1,$2,$3,'branch')",
      [branch.unit,desk,branch.name]);
  }
  for (const [actor,person] of Object.entries(slaDemoPeople)) {
    const email=actor+'@example.invalid';
    await db.query('insert into auth.users values($1,$2)',[person.id,email]);
    await db.query("insert into public.app_users values($1,$1,null,$2,$3,'OPERATIONS',true)",[person.id,person.name,email]);
    actors[actor]=person.id;
  }
  async function team(unit,parent,name,actor) {
    await db.query("insert into app_private.task2_org_units(id,parent_id,name,kind) values($1,$2,$3,'team')",
      [unit,parent,name]);
    await db.query("insert into app_private.task2_org_members values($1,$2,'manage')",[unit,actors[actor]]);
  }
  async function route(caseId,target) {
    return db.transaction(async tx => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors.coordinator]);
      await tx.exec('set local role authenticated');
      return (await tx.query("select public.task2_agent_intake('route',$1) as data",[{id:caseId,target_id:target}])).rows[0].data;
    });
  }
  const hour=3600000;
  const results=[];
  let index=10;
  for (const [category, policy] of Object.entries(draftSla)) {
    const backup=uuid(index++);
    await team(backup,desk,policy.backup,'merkez-sla');
    for (const branch of branches) {
      const primary=uuid(index++);
      await team(primary,branch.unit,policy.team,branch.actor);
      for (const scenario of ['accept','delivery','fresh']) {
        const elapsed=scenario==='accept'?policy.accept+1:scenario==='delivery'?policy.deliver+1:0;
        const received=new Date(now.getTime()-elapsed*hour);
        const response=new Date(received.getTime()+policy.accept*hour);
        const delivery=new Date(received.getTime()+policy.deliver*hour);
        const ref='SLA-'+String(index++).padStart(3,'0');
        const summary=`Demo süre taslağı · ${branch.name} / ${policy.title}. Birincil ekip: ${policy.team}. Yedek: ${policy.backup}. Kabul: ${policy.accept} sa. Teslim: ${policy.deliver} sa. Süreler kuyruğa girişten itibaren takvim saatidir.`;
        const result=await db.query(`insert into app_private.task2_agent_cases
          (desk_id,source_unit,submitted_by,category,source_ref,summary,safety,received_at,response_due,progress_due)
          values($1,$2,$3,$4,$5,$6,false,$7,$8,$9) returning id`,
          [desk,branch.unit,actors.coordinator,category,ref,summary,received,response,delivery]);
        const caseId=result.rows[0].id;
        const target=scenario==='fresh' && branch.name==='Gebze'?backup:primary;
        const task=await route(caseId,target);
        if (scenario==='delivery') {
          await orgCall(db,branch.actor,'accept',{id:task.task_id,version:1});
          await db.query("update app_private.task2_org_events set occurred_at=$1 where task_id=$2 and action='accept'",
            [new Date(received.getTime()+hour),task.task_id]);
        }
        results.push({caseId,taskId:task.task_id,category,branch:branch.name,scenario,primary,backup,target});
      }
    }
  }
  return results;
}
