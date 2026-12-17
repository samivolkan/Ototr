import assert from 'node:assert/strict';
import test from 'node:test';
import { FLOW_PLANS, startFlow, advanceFlow, defaultFlowOwners, flowVisible, flowActions, reassignFlowPerson, reconcileFlowPeople, isFlowTask } from '../isler/gr8r/src/features/workflow-engine.mjs';

const makeData = () => {
  const units = ['hq', 'franchise', 'finance', 'hr', 'branch', 'sales', 'complaints', 'marketing'];
  const members = [{ id: 'admin', name: 'Yönetici', role: 'Owner', status: 'active', team: 'hq' },
    ...units.map((unit) => ({ id: unit, name: `${unit} çalışanı`, role: 'Member', status: 'active', team: unit })),
    { id: 'vekil', name: 'Vekil', role: 'Member', status: 'active', team: 'franchise' },
    { id: 'observer', name: 'Gözlemci', role: 'Member', status: 'active', team: 'hq' },
    { id: 'guest', name: 'İzleyici', role: 'Guest', status: 'active', team: 'hq' }];
  return { members, teams: units.map((id) => ({ id, name: id })), tasks: [], projects: [], projOrder: [], activity: [], notifs: [] };
};
const input = (data, plan = 'franchise', extra = {}) => ({ plan, sourceRef: 'ERP-100', summary: 'Kontrol kanıtı ve teslim şartı', origin: 'module',
  owners: defaultFlowOwners(data, plan, 'admin'), reviewer: 'admin', observers: ['observer'], ...extra });
const act = (data, task, action, actor, note = 'Kanıt: işlem tamamlandı') => advanceFlow(data, task.id, action, { version: task.workflowMeta.version, note }, actor, 1800000000000);

test('Özel projeye üye olmayan yetkili bağımsız yönetici onay görevini görür ve sonraki adımı başlatır',()=>{
  const d=makeData();d.operatingDirectory=[{id:'vekil',role:'department',profiles:['department'],units:d.teams.map(t=>t.id)}];
  const {task}=startFlow(d,input(d,'franchise',{reviewer:'vekil'}),'admin');
  const project=d.projects.find(p=>p.id===task.project); project.private=true;project.members=project.members.filter(id=>id!=='vekil');
  act(d,task,'accept',task.assignee);act(d,task,'agentResult',task.assignee);
  assert.equal(flowVisible(d,task,'vekil'),true);assert.ok(flowActions(d,task,'vekil').includes('approve'));
  const r=act(d,task,'approve','vekil');assert.equal(task.status,'done');assert.notEqual(r.next.id,task.id);assert.equal(r.next.workflowMeta.step,1);
});

for (const plan of Object.keys(FLOW_PLANS)) {
  test(`${plan}: ajan → çalışan → bağımsız onay → sonraki birim → kapanış`, () => {
    let data = makeData();
    let { task } = startFlow(data, input(data, plan), 'admin', 1800000000000);
    const runId = task.workflowMeta.run.id;
    for (let index = 0; index < FLOW_PLANS[plan].steps.length; index++) {
      const assignee = task.assignee;
      assert.equal(task.workflowMeta.step, index);
      assert.equal(data.tasks.filter((t) => t.status !== 'done').length, 1, 'Sadece bir aktif adım');
      assert.equal(flowVisible(data, task, assignee), true);
      assert.equal(flowVisible(data, task, 'observer'), true);
      assert.equal(flowVisible(data, task, 'guest'), false);
      assert.deepEqual(flowActions(data, task, 'observer'), []);
      act(data, task, 'accept', assignee);
      assert.throws(() => act(data, task, 'approve', assignee), /uygun değil/);
      act(data, task, task.workflowMeta.execution === 'agent' ? 'agentResult' : 'submit', assignee);
      assert.equal(task.status, 'review');
      assert.ok(task.workflowMeta.result);
      const { next } = act(data, task, 'approve', 'admin');
      assert.equal(task.status, 'done');
      assert.ok(task.completedAt);
      assert.equal(task.workflowMeta.approvedBy, 'admin');
      assert.throws(() => act(data, task, 'approve', 'admin'), /uygun değil/);
      if (next) {
        assert.equal(task.nextTaskId, next.id);
        assert.equal(next.workflowMeta.run.id, runId);
        assert.equal(next.sourceId, task.id);
        assert.ok(next.observers.includes(assignee), 'Önceki sorumlu gözlemci olarak takibi sürdürür');
        assert.ok(data.notifs.some((n) => n.task === next.id && n.recipient === next.assignee));
        // Simulate a persistent store reload between every handoff.
        data = JSON.parse(JSON.stringify(data));
        task = data.tasks.find((t) => t.id === next.id);
      } else assert.equal(index, FLOW_PLANS[plan].steps.length - 1);
    }
    assert.equal(data.tasks.length, FLOW_PLANS[plan].steps.length);
    assert.ok(data.tasks.every((t) => t.status === 'done'));
    assert.ok(data.tasks.every((t) => t.workflowHistory.length >= 4));
  });
}

test('Mükerrer kaynak, eski sürüm, eksik kanıt ve yetkisiz geçiş veri değiştirmez', () => {
  const d = makeData(), f = input(d);
  const { task } = startFlow(d, f, 'admin');
  assert.equal(startFlow(d, f, 'admin').duplicate, true);
  assert.equal(d.tasks.length, 1);
  const before = JSON.stringify(d);
  assert.throws(() => startFlow(d, { ...f, sourceRef: 'NEW' }, 'franchise'), /yöneticide/);
  assert.throws(() => advanceFlow(d, task.id, 'accept', { version: 0 }, task.assignee), /güncellendi/);
  assert.throws(() => act(d, task, 'accept', 'finance'), /erişiminiz yok/);
  assert.throws(() => act(d, task, 'accept', 'guest'), /aktif bir çalışan/);
  assert.equal(JSON.stringify(d), before);
  act(d, task, 'accept', task.assignee);
  const accepted = JSON.stringify(d);
  assert.throws(() => act(d, task, 'agentResult', task.assignee, ''), /karakter/);
  assert.equal(JSON.stringify(d), accepted);
});

test('Ajan hatası, yeniden deneme ve yönetici revizyonu tam iz bırakır', () => {
  const d = makeData(), { task } = startFlow(d, input(d), 'admin');
  act(d, task, 'accept', task.assignee);
  act(d, task, 'agentError', task.assignee, 'Kaynak verisine erişilemedi');
  assert.deepEqual(flowActions(d, task, task.assignee), ['retry']);
  act(d, task, 'retry', task.assignee);
  act(d, task, 'agentResult', task.assignee);
  act(d, task, 'return', 'admin', 'İkinci evrakı ekleyin');
  assert.equal(task.status, 'progress');
  assert.equal(d.tasks.length, 1);
  act(d, task, 'agentResult', task.assignee);
  assert.ok(act(d, task, 'approve', 'admin').next);
  assert.equal(task.workflowMeta.attempts, 2);
});

test('İK pasif çalışanı bulur; geçersiz devir kapanışı engeller; vekil zinciri düzeltir', () => {
  const d = makeData(), { task } = startFlow(d, input(d), 'admin');
  act(d, task, 'accept', task.assignee); act(d, task, 'agentResult', task.assignee);
  // The next role is the same department in the second franchise step.
  d.members.find((p) => p.id === 'franchise').status = 'deactivated';
  const issues = reconcileFlowPeople(d);
  assert.equal(issues.length, 1);
  assert.deepEqual(flowActions(d, task, 'admin'), []);
  assert.throws(() => act(d, task, 'approve', 'admin'), /uygun değil/);
  const before = JSON.stringify(d);
  assert.throws(() => reassignFlowPerson(d, 'franchise', 'admin', 'admin'), /onaylayıcı/);
  assert.equal(JSON.stringify(d), before);
  assert.equal(reassignFlowPerson(d, 'franchise', 'vekil', 'admin'), 1);
  assert.equal(task.assignee, 'vekil');
  assert.equal(task.workflowMeta.blocked, '');
  act(d,task,'accept','vekil');act(d,task,'agentResult','vekil');
  const { next } = act(d, task, 'approve', 'admin');
  assert.equal(next.assignee, 'vekil');
  assert.ok(d.notifs.some((n) => n.recipient === 'vekil'));
});

test('Sıradaki kişi pasifse onay atomik kalır; rol değişikliği ve arşiv yetkiyi kaldırır', () => {
  const d = makeData(), f = input(d, 'sales');
  const { task } = startFlow(d, f, 'admin');
  act(d, task, 'accept', task.assignee); act(d, task, 'agentResult', task.assignee);
  d.members.find((p) => p.id === f.owners[1]).status = 'deactivated';
  const before = JSON.stringify(d);
  assert.throws(() => act(d, task, 'approve', 'admin'), /pasif/);
  assert.equal(JSON.stringify(d), before);
  d.projects[0].archived = true;
  assert.equal(flowVisible(d, task, 'admin'), false);
});

test('Hazırlayan ve onaylayıcı ayrımı başlangıçta da doğrulanır', () => {
  const d = makeData();
  assert.throws(() => startFlow(d, input(d, 'franchise', { reviewer: 'franchise' }), 'admin'), /farklı/);
  assert.equal(d.tasks.length, 0); assert.equal(d.projects.length, 0);
});

test('Eksik veya bozuk akış metaverisi arayüzü akış görevi gibi açtırmaz', () => {
  for (const meta of [null, {}, { managed: true }, { managed: true, run: { plan: 'unknown' } }]) {
    assert.equal(isFlowTask({ workflowMeta: meta }), false);
  }
  const d = makeData(), { task } = startFlow(d, input(d), 'admin');
  d.members.find((p) => p.id === task.assignee).status = 'deactivated';
  assert.equal(flowVisible(d, task, task.assignee), false);
});

test('Arşivli projenin içine yeni akış görevi yazılmaz', () => {
  const d = makeData(), { task } = startFlow(d, input(d), 'admin');
  const archived = d.projects.find((p) => p.id === task.project);
  archived.archived = true;
  const { task: second } = startFlow(d, input(d, 'franchise', { sourceRef: 'ERP-SECOND' }), 'admin');
  assert.notEqual(second.project, task.project);
  assert.equal(archived.archived, true);
  assert.ok(flowVisible(d, second, second.assignee));
});
