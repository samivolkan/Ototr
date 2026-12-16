// Display identities for the public task demo. These never create ERP accounts.
export const DEMO_IDENTITIES = Object.freeze({
  'demo-yonetici': { name: 'Sami Volkan Korkmaz', title: 'CEO', named: true, previous: ['Deniz Soydan', 'Demo Yöneticisi'] },
  'demo-coord': { name: 'OTOTR Genel Müdürü', title: 'Genel Müdür', previous: ['Kerem Erden', 'Demo Koordinatörü'] },
  'demo-volkan': { name: 'OTOTR Yönetim Uzmanı', title: 'Yönetim Uzmanı', previous: ['Volkan Korkmaz'] },
  'demo-franchise': { name: 'OTOTR Franchise Müdürü', title: 'Franchise Müdürü', previous: ['Baran Önder', 'Demo Franchise Sorumlusu'] },
  'demo-finance': { name: 'OTOTR Finans Müdürü', title: 'Finans Müdürü', previous: ['Ece Alkan', 'Demo Finans Sorumlusu'] },
  'demo-hr': { name: 'OTOTR İK Müdürü', title: 'İK Müdürü', previous: ['Selin Uslu', 'Demo İK Sorumlusu'] },
  'demo-reviews': { name: 'OTOTR Müşteri Deneyimi Müdürü', title: 'Müşteri Deneyimi Müdürü', previous: ['Aylin Demiröz', 'Demo Yorum Sorumlusu'] },
  'demo-complaints': { name: 'OTOTR Müşteri İlişkileri Uzmanı', title: 'Müşteri İlişkileri Uzmanı', previous: ['Emre Bilge', 'Demo Şikâyet Sorumlusu'] },
  'demo-worker': { name: 'OTOTR Şube Müdürü', title: 'Şube Müdürü', previous: ['Ozan Taner', 'Demo Şube Çalışanı'] },
  'demo-viewer': { name: 'OTOTR Şube Çalışanı', title: 'Şube Uzmanı', previous: ['İpek Başar', 'Demo İzleyici'] },
  'demo-tech-branch': { name: 'OTOTR Ekspertiz Uzmanı', title: 'Ekspertiz Uzmanı', previous: ['Arda Ilgaz'] },
  'demo-nilufer': { name: 'Nezire Hanım', title: 'Şube Sahibi', named: true, previous: ['Duru Aydın'] },
  'demo-tech-nilufer': { name: 'OTOTR Nilüfer Ekspertiz Uzmanı', title: 'Ekspertiz Uzmanı', previous: ['İdil Sarp'] },
  'demo-osmangazi': { name: 'OTOTR Osmangazi Şube Müdürü', title: 'Şube Müdürü', previous: ['Can Aksoy'] },
  'demo-tech-osmangazi': { name: 'OTOTR Osmangazi Ekspertiz Uzmanı', title: 'Ekspertiz Uzmanı', previous: ['Mert Özgür'] },
  'demo-gebze': { name: 'Yusuf Esen', title: 'Şube Sahibi', named: true, previous: [] },
  'demo-tech-gebze': { name: 'OTOTR Gebze Ekspertiz Uzmanı', title: 'Ekspertiz Uzmanı', previous: [] },
  'demo-sales': { name: 'OTOTR Satış Müdürü', title: 'Satış Müdürü', previous: ['Mert Yalçın'] },
  'demo-marketing': { name: 'OTOTR Pazarlama Müdürü', title: 'Pazarlama Müdürü', previous: ['Elif Eren'] },
});

export const DEMO_BRANCHES = Object.freeze([
  { id: 'branch', name: 'Örnek Şube', key: 'SUB', lead: 'demo-worker', previous: [] },
  { id: 'nilufer', name: 'Nilüfer Şubesi', key: 'NLF', lead: 'demo-nilufer', previous: ['Örnek Nilüfer'] },
  { id: 'osmangazi', name: 'Osmangazi Şubesi', key: 'OSM', lead: 'demo-osmangazi', previous: ['Örnek Osmangazi'] },
  { id: 'gebze', name: 'Gebze Şubesi', key: 'GBZ', lead: 'demo-gebze', previous: [] },
]);

export const demoIdentity = (id) => DEMO_IDENTITIES[id] || null;
const previousNames = new Map(Object.values(DEMO_IDENTITIES).flatMap((p) => p.previous.map((name) => [name, p.name])));
const previousBranches = new Map(DEMO_BRANCHES.flatMap((b) => b.previous.map((name) => [name, b.name])));

export function currentDemoName(id, storedName) {
  const profile = demoIdentity(id);
  return profile && (!storedName || storedName === profile.name || profile.previous.includes(storedName)) ? profile.name : storedName;
}

// Update display labels only, preserving IDs, assignments, permissions and user edits.
export function applyDemoNames(data) {
  if (data?.demoSnapshot?.date !== 'Örnek veri') return data;
  for (const person of data.members) {
    const profile = demoIdentity(person.id);
    if (!profile) continue;
    const name = currentDemoName(person.id, person.name);
    if (name === profile.name) { person.name = name; person.title = profile.title; }
    if (person.id === 'demo-yonetici' && !person.team && !person.demoTeams?.length) {
      person.team = 'hq'; person.demoTeams = ['hq'];
    }
  }
  for (const item of [...(data.teams || []), ...(data.demoBranches || []), ...(data.projects || [])]) {
    const branch = DEMO_BRANCHES.find((b) => b.id === (item.team || item.id));
    if (!branch) continue;
    for (const oldName of branch.previous) {
      if (item.name === oldName) item.name = branch.name;
      else if (item.sample && item.name === oldName + ' · Demo') item.name = branch.name + ' · Demo';
    }
  }
  const generated = new Set(['Görevi atadı', 'Sonraki sorumluya devretti', 'İK sorumluluk devrini kaydetti']);
  const label = (value) => typeof value === 'string' ? value.split(' → ').map(currentDemoLabel).join(' → ') : value;
  for (const item of [...(data.activity || []), ...(data.tasks || []).flatMap((t) => t.workflowHistory || [])]) {
    if (generated.has(item.verb)) item.extra = label(item.extra);
  }
  for (const item of data.notifs || []) if (generated.has(item.text)) item.snippet = label(item.snippet);
  return data;
}

export function currentDemoLabel(label) {
  if (typeof label !== 'string') return label;
  return label.split(' · ').map((part) => previousNames.get(part) || previousBranches.get(part) || part).join(' · ');
}
