import assert from 'node:assert/strict';
import test from 'node:test';
import {operatingContext,scopedTasks,taskTotals,istanbulDay,overdue,taskStage,assignmentIssues} from '../../isler/gr8r/src/features/operations-context.mjs';
const now=Date.parse('2026-12-16T12:00:00+03:00');
function fixture(){
 const members=[['demo-yonetici','Owner','hq'],['demo-coord','Admin','hq'],['demo-volkan','Member','hq'],['demo-finance','Member','finance'],['demo-worker','Member','branch'],['staff','Member','branch'],['other','Member','other'],['readonly','Guest','branch']].map(([id,role,team])=>({id,role,team,status:'active',name:id}));
 const projects=[['hq',['demo-volkan','demo-coord']],['finance',['demo-finance']],['branch',['demo-worker','staff','readonly']],['other',['other']]].map(([team,ids])=>({id:team,team,private:true,members:ids}));
 const tasks=members.filter(p=>p.role!=='Guest').map((p,index)=>({id:p.id,project:p.team,assignee:p.id,creator:p.id,status:index%2?'review':'todo',reviewerId:index%2?'demo-yonetici':null,created:now,due:'2026-12-16'}));
 return {demoSnapshot:{date:'Örnek veri'},members,projects,tasks};
}
test('G01 explicit roles provide employee, branch, department, coordinator and executive contexts',()=>{
 const d=fixture();for(const [id,role] of [['staff','employee'],['demo-worker','branch'],['demo-finance','department'],['demo-volkan','coordinator'],['demo-coord','executive']])assert.equal(operatingContext(d,id).role,role);
 assert.equal(operatingContext(d,'demo-yonetici','administrator').role,'administrator');
 assert.equal(operatingContext(d,'staff','executive').role,'employee');
});
test('G01 role scopes never expand private task access or reveal another branch',()=>{
 const d=fixture();assert.deepEqual(scopedTasks(d,'demo-worker').map(t=>t.id).sort(),['demo-worker','staff']);
 assert.deepEqual(scopedTasks(d,'staff').map(t=>t.id),['staff']);
 assert.deepEqual(scopedTasks(d,'demo-finance').map(t=>t.id),['demo-finance']);
 assert.deepEqual(scopedTasks(d,'demo-volkan').map(t=>t.id).sort(),['demo-coord','demo-volkan','demo-yonetici']);
 assert.ok(scopedTasks(d,'demo-yonetici').some(t=>t.id==='other'));
});
test('G01 names and account labels do not manufacture an executive role; inactive accounts see no work',()=>{
 const d=fixture();delete d.demoSnapshot;d.members.find(p=>p.id==='staff').name='CEO';assert.equal(operatingContext(d,'staff').source,'unmapped');
 assert.equal(operatingContext(d,'staff').role,'employee');d.members.find(p=>p.id==='staff').status='deactivated';assert.deepEqual(scopedTasks(d,'staff'),[]);
});
test('G01 totals use the same selected scope and creation period, with no percentage for an empty scope',()=>{
 const d=fixture(),tasks=scopedTasks(d,'demo-worker',{period:'today',now});assert.equal(taskTotals(tasks,'demo-worker',now).total,2);
 assert.equal(taskTotals([],'staff',now).completion,null);d.tasks[0].created=now-40*86400000;
 assert.ok(!scopedTasks(d,'demo-yonetici',{period:'month',now}).some(t=>t.id===d.tasks[0].id));
});
test('G01 Istanbul midnight and explicit due time are deterministic; malformed dates do not become overdue',()=>{
 assert.equal(istanbulDay(Date.parse('2026-12-15T22:00:00Z')),'2026-12-16');
 assert.equal(overdue({status:'todo',due:'2026-12-16',dueTime:'11:00'},now),true);
 assert.equal(overdue({status:'todo',due:'2026-12-16'},now),false);
 assert.equal(overdue({status:'todo',due:'2026-02-31'},now),false);assert.equal(taskStage({status:'invalid'}),'unknown');
});
test('G06 cross-unit assignments stay on their recipient dashboard without exposing unrelated HQ work',()=>{
 const d=fixture();d.tasks.push({id:'cross-unit',project:'hq',assignee:'demo-finance',creator:'demo-yonetici',status:'todo',created:now});
 const visible=scopedTasks(d,'demo-finance');assert.ok(visible.some(t=>t.id==='cross-unit'));assert.ok(!visible.some(t=>t.id==='demo-volkan'));
});

test('G07 missing HR manager, missing unit and inactive assignees are explicit blockers',()=>{const d=fixture();const issues=assignmentIssues(d,scopedTasks(d,'staff'));assert.ok(issues[0].reasons.includes('İK yönetici eşlemesi gerekli'));d.members.find(m=>m.id==='staff').managerId='demo-coord';assert.equal(assignmentIssues(d,scopedTasks(d,'staff')).length,0);});
test('G01 observer tasks remain in related scope while unrelated private tasks stay hidden',()=>{const d=fixture();assert.equal(scopedTasks(d,'readonly').length,0);d.tasks[0].observers=['readonly'];assert.deepEqual(scopedTasks(d,'readonly').map(t=>t.id),[d.tasks[0].id]);});
