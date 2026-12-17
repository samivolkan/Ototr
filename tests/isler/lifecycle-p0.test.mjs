import assert from 'node:assert/strict';
import test from 'node:test';
import {ensureLifecycle,advanceLifecycle,configureLifecycle,evidenceCurrent,stageDeadline,scanEscalations,extendLifecycle,reassignLifecycle,deliverNotifications,markNotificationSeen} from '../../isler/gr8r/src/features/task-lifecycle.mjs';
const now=Date.parse('2026-12-16T10:00:00+03:00');
function data(kind='operation'){
 const members=[['manager','Owner'],['worker','Member'],['replacement','Member'],['other','Member'],['viewer','Guest']].map(([id,role])=>({id,role,status:'active',team:kind,name:id}));
 const projects=[{id:'project',team:kind,private:true,members:['worker','replacement','manager']}];
 const task={id:'task',project:'project',title:'Kontrollü iş',desc:'Kaynak belgenin güncel incelemesi',assignee:'worker',creator:'manager',reviewerId:kind==='operation'?'':'manager',status:'todo',workKind:kind,created:now,subtasks:[],attachments:[]};
 const d={members,projects,tasks:[task],activity:[],notifs:[],teams:[{id:kind}]};ensureLifecycle(d,task,now);return d;
}
const act=(d,action,actor,note='Güncel kaynak kanıtı kaydedildi',at=now)=>advanceLifecycle(d,'task',action,{version:d.tasks[0].lifecycle.version,note},actor,at);
for(const kind of ['finance','hr','legal'])test(`G03/G04 ${kind}: accept → evidence → return → resubmit → independent manager closure`,()=>{
 const d=data(kind);act(d,'accept','worker');assert.equal(d.tasks[0].status,'progress');
 const before=JSON.stringify(d);assert.throws(()=>act(d,'approve','worker'));assert.equal(JSON.stringify(d),before);
 assert.throws(()=>act(d,'submit','worker',''));act(d,'submit','worker');assert.equal(evidenceCurrent(d.tasks[0]),true);
 act(d,'return','manager','Eksik belgeyi tamamlayın');assert.equal(d.tasks[0].lifecycle.stage,'correction');act(d,'submit','worker','Yeni belge sürümüyle sonuç kaydedildi');
 act(d,'approve','manager');assert.equal(d.tasks[0].lifecycle.stage,'closed');assert.equal(d.tasks[0].lifecycle.submissions.length,2);assert.ok(d.tasks[0].lifecycle.submissions[0].returnedAt);
 assert.equal(d.tasks[0].lifecycle.approvedBy,'manager');assert.equal(d.tasks.length,1);
});
test('G04 stale source evidence, unauthorized reviewer and offline approval fail without changing data',()=>{
 const d=data('finance');act(d,'accept','worker');act(d,'submit','worker');d.tasks[0].desc='Kaynak belge teslimden sonra değişti';const before=JSON.stringify(d);
 assert.throws(()=>act(d,'approve','manager'));assert.throws(()=>act(d,'approve','other'));
 assert.throws(()=>advanceLifecycle(d,'task','approve',{version:d.tasks[0].lifecycle.version,note:'Onay',online:false},'manager'),/Çevrimdışında/);assert.equal(JSON.stringify(d),before);
});
test('G04 self review and downgrade of a controlled project are rejected',()=>{
 const d=data('hr'),before=JSON.stringify(d);assert.throws(()=>configureLifecycle(d,'task',{reviewerId:'worker',kind:'hr'},'manager'));
 assert.throws(()=>configureLifecycle(d,'task',{reviewerId:'manager',kind:'operation'},'manager'));assert.equal(JSON.stringify(d),before);
});
test('G03 explicitly defined small operation policy permits evidence-backed direct closure',()=>{
 const d=data();act(d,'accept','worker');act(d,'submit','worker');assert.equal(d.tasks[0].status,'done');assert.equal(d.tasks[0].lifecycle.directClosePolicy,'demo-v1');
});
test('G08 escalation is unique per stage; extensions and reassignment retain overdue history',()=>{
 const d=data();d.tasks[0].lifecycle.assignedAt=now-25*3600000;
 extendLifecycle(d,'task',8,'Demo ek süre','manager',now);assert.equal(d.taskOperations.escalations.length,1);assert.equal(scanEscalations(d,now),0);
 const original=d.taskOperations.escalations[0].originalDueAt;assert.ok(stageDeadline(d,d.tasks[0]).dueAt>now);
 reassignLifecycle(d,'task','replacement','Vekâlet','manager',now);assert.equal(d.taskOperations.escalations[0].originalDueAt,original);assert.equal(d.tasks[0].lifecycle.previousCycles.length,1);
 act(d,'accept','replacement');assert.equal(scanEscalations(d,now+49*3600000),1);assert.equal(scanEscalations(d,now+49*3600000),0);
});
test('G08 sent, seen and acceptance are different facts; failed in-app delivery remains visible',()=>{
 const d=data();configureLifecycle(d,'task',{kind:'operation',reviewerId:''},'manager');const notice=d.taskOperations.outbox[0];
 assert.equal(notice.state,'queued');assert.equal(deliverNotifications(d,{failIds:['worker']}),0);assert.equal(notice.state,'failed');assert.equal(notice.seenAt,null);
 notice.state='queued';assert.equal(deliverNotifications(d),1);assert.equal(notice.state,'sent');assert.equal(notice.seenAt,null);assert.equal(d.tasks[0].lifecycle.acceptedAt,undefined);
 assert.throws(()=>markNotificationSeen(d,notice.id,'other'));markNotificationSeen(d,notice.id,'worker',now);assert.equal(notice.seenAt,now);assert.equal(d.tasks[0].lifecycle.acceptedAt,undefined);
 act(d,'accept','worker');assert.equal(d.tasks[0].lifecycle.acceptedAt,now);
});
test('G13 active read-only observers receive notifications without acquiring task actions',()=>{
 const d=data();d.tasks[0].observers=['viewer'];act(d,'accept','worker');deliverNotifications(d);const n=d.taskOperations.outbox.find(n=>n.recipient==='viewer');assert.equal(n.state,'sent');markNotificationSeen(d,n.id,'viewer');assert.ok(n.seenAt);assert.throws(()=>act(d,'submit','viewer'));d.tasks[0].observers=[];d.projects[0].members=d.projects[0].members.filter(id=>id!=='viewer');const current=d.taskOperations.outbox.find(x=>x.id===n.id);current.state='queued';deliverNotifications(d);assert.equal(current.state,'failed');
});
