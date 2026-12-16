import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_IDENTITIES, DEMO_BRANCHES, applyDemoNames, currentDemoLabel } from '../isler/gr8r/src/data/demo-directory.mjs';

test('Bilinen kişiler tekil, diğer demo çalışanları OTOTR rol adlarıyla tanımlı', () => {
  assert.equal(DEMO_IDENTITIES['demo-yonetici'].name, 'Sami Volkan Korkmaz');
  assert.equal(DEMO_IDENTITIES['demo-yonetici'].title, 'CEO');
  assert.equal(DEMO_IDENTITIES['demo-nilufer'].name, 'Nezire Hanım');
  assert.equal(DEMO_IDENTITIES['demo-gebze'].name, 'Yusuf Esen');
  assert.equal(DEMO_IDENTITIES['demo-gebze'].title, 'Şube Sahibi');
  assert.equal(new Set(Object.values(DEMO_IDENTITIES).map((p) => p.name)).size, Object.keys(DEMO_IDENTITIES).length);
  for (const person of Object.values(DEMO_IDENTITIES)) if (!person.named) assert.ok(person.name.startsWith('OTOTR '));
  assert.deepEqual(DEMO_BRANCHES.map((b) => b.id), ['branch', 'nilufer', 'osmangazi', 'gebze']);
});

test('Eski demo güncellenirken görev kimlikleri, onay ayrımı ve kullanıcı düzenlemeleri korunur', () => {
  const data = {
    demoSnapshot: { date: 'Örnek veri' },
    members: [
      { id: 'demo-yonetici', name: 'Deniz Soydan', role: 'Owner', team: '', demoTeams: [], status: 'active' },
      { id: 'demo-volkan', name: 'Volkan Korkmaz', role: 'Member', team: 'hq', status: 'active' },
      { id: 'demo-nilufer', name: 'Duru Aydın', role: 'Member', team: 'nilufer', status: 'deactivated' },
      { id: 'demo-franchise', name: 'Kullanıcının verdiği ad', role: 'Admin', team: 'finance' },
    ],
    teams: [{ id: 'nilufer', name: 'Örnek Nilüfer' }, { id: 'osmangazi', name: 'Özel şube adı' }],
    projects: [{ id: 'p1', team: 'nilufer', name: 'Örnek Nilüfer · Demo', sample: true, members: ['demo-nilufer'] }],
    tasks: [{ id: 'task-1', assignee: 'demo-nilufer', reviewerId: 'demo-yonetici', status: 'review' }],
    activity: [{ verb: 'Görevi atadı', extra: 'FRA-1 · 1/6 · Baran Önder' }, { verb: 'Teslimi onayladı', extra: 'Baran Önder hakkında kullanıcı notu' }],
  };
  const tasks = JSON.stringify(data.tasks);
  applyDemoNames(data);
  assert.equal(data.members[0].name, 'Sami Volkan Korkmaz');
  assert.deepEqual(data.members[0].demoTeams, ['hq']);
  assert.equal(data.members[1].name, 'OTOTR Yönetim Uzmanı');
  assert.equal(data.members[2].status, 'deactivated');
  assert.equal(data.members[3].name, 'Kullanıcının verdiği ad');
  assert.equal(data.members[3].role, 'Admin');
  assert.equal(data.members[3].team, 'finance');
  assert.equal(data.teams[0].name, 'Nilüfer Şubesi');
  assert.equal(data.teams[1].name, 'Özel şube adı');
  assert.equal(data.projects[0].name, 'Nilüfer Şubesi · Demo');
  assert.equal(JSON.stringify(data.tasks), tasks);
  assert.equal(data.activity[0].extra, 'FRA-1 · 1/6 · OTOTR Franchise Müdürü');
  assert.equal(data.activity[1].extra, 'Baran Önder hakkında kullanıcı notu');
  const once = JSON.stringify(data); applyDemoNames(data); assert.equal(JSON.stringify(data), once);
});

test('Canlı ERP veya başka veri kopyaları isim geçişinden etkilenmez', () => {
  for (const demoSnapshot of [undefined, { date: '2026-12-16' }]) {
    const data = { demoSnapshot, members: [{ id: 'demo-yonetici', name: 'Gerçek kullanıcı' }] };
    const before = JSON.stringify(data); applyDemoNames(data); assert.equal(JSON.stringify(data), before);
  }
  assert.equal(currentDemoLabel('Genel Merkez · Deniz Soydan'), 'Genel Merkez · Sami Volkan Korkmaz');
  assert.equal(currentDemoLabel('Sami Volkan Korkmaz'), 'Sami Volkan Korkmaz');
});
