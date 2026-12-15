import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignProject, orgModel, orgKey } from '../../isler/gr8r/src/features/org-model.js';

const people = [
  { id: 'a', accountId: 'a', units: [{ id: 'dept' }, { id: 'other' }], branchId: 'b', managerId: 'manager' },
  { id: 'manager', accountId: 'manager', units: [{ id: 'hq' }] },
  { id: 'floating', accountId: 'floating', units: [] },
];
const units = [{ id: 'hq' }, { id: 'dept', parentId: 'hq' }, { id: 'other', parentId: 'hq' }];

test('İK • farklı üyeliklerde görev ve personel bir defa sayılır', () => {
  const item = { id: 1, assignee: 'a', status: 'review' };
  const m = orgModel(
    { units, people, branches: [{ id: 'b', managerId: 'a' }] },
    [item, item, { ...item, id: 2, archived: true }, { ...item, id: 3, status: 'done' }, { ...item, id: 4, assignee: 'unknown' }],
    () => true,
  );
  assert.equal(m.root.staff.size, 3);
  assert.equal(m.nodes.get('hq').staff.size, 2);
  assert.equal(m.nodes.get('hq').tasks.length, 1);
  assert.equal(m.nodes.get('branch:b').managerId, 'a');
  assert.equal(m.nodes.get('branch:b').late.length, 1);
  assert.deepEqual(m.people.get('manager').reports, ['a']);
  assert.deepEqual(m.root.tasks, [item]);
  assert.deepEqual(m.root.review, [item]);
  assert.equal(m.visible.length, 5);
});

test('İK • eksik veya döngülü üst bağlantı her birimi erişilebilir tutar', () => {
  const broken = [
    { id: 'a', parentId: 'b' },
    { id: 'b', parentId: 'a' },
    { id: 'c', parentId: 'c' },
    { id: 'd', parentId: 'missing' },
  ];
  const m = orgModel({ units: broken, people: [], branches: [], source: 'task2' }, [], () => false);
  assert.equal(m.restricted, true);
  assert.equal(new Set(m.order.map((n) => n.id)).size, 5);
  assert.equal(m.order.length, 5);
  assert.equal(orgKey('  ŞİKÂYETLER '), 'sikayetler');
  assert.equal(orgKey('ISPARTA'), 'isparta');
});

test('İK • atama için eşleşen aktif üyelik, rol ve açık proje gerekir', () => {
  const m = orgModel({ units, people, branches: [] }, [], () => false);
  const p = m.people.get('a');
  const actor = { role: 'Admin', status: 'active' };
  const member = { id: 'a', role: 'Member', status: 'active' };
  const project = { id: 'p', members: ['a'], team: 'dept' };
  assert.equal(assignProject(p, actor, member, [{ ...project, id: 'generic', team: 'x' }, project]), project);
  for (const item of [
    { ...project, members: ['b'] },
    { ...project, status: 'complete' },
    { ...project, archived: true },
  ])
    assert.equal(assignProject(p, actor, member, [item]), null);
  for (const patch of [{ role: 'Guest' }, { status: 'deactivated' }, { status: 'invited' }, { id: 'b' }])
    assert.equal(assignProject(p, actor, { ...member, ...patch }, [project]), null);
  assert.equal(assignProject(p, { ...actor, role: 'Guest' }, member, [project]), null);
});

test('İK • diğer çalışma alanlarındaki personel için sıfır iş yükü varsayılmaz', () => {
  const m = orgModel(
    { units, people, branches: [{ id: 'b' }] },
    [{ id: 1, assignee: 'a', status: 'todo' }],
    () => true,
    new Set(['manager']),
  );
  assert.equal(m.people.get('a').inScope, false);
  assert.equal(m.nodes.get('branch:b').outside, 1);
  assert.equal(m.nodes.get('hq').outside, 1);
  assert.equal(m.root.outside, 2);
  assert.equal(m.root.tasks.length, 0);
});
