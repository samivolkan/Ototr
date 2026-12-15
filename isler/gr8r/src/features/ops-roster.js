import { demoProfile } from './org-profiles.js';

const branches = [
  { id: 'nilufer', name: 'Örnek Nilüfer', key: 'NLF' },
  { id: 'osmangazi', name: 'Örnek Osmangazi', key: 'OSM' },
];

// Only called by the hosted synthetic demo. Never add people on the ERP path.
export function ensureOpsRoster(data) {
  const snapshot = data?.demoSnapshot;
  if (snapshot?.date !== 'Örnek veri' || !data.members?.some((m) => m.id === 'demo-yonetici')) return data;

  // The branch picker is initialized from the base snapshot on each visit.
  // Do not mutate that shared snapshot or resurrect a team removed by the user.
  const addBranches = () => {
    const extra = branches.filter(
      (b) => data.teams.some((t) => t.id === b.id) && !data.demoBranches.some((d) => d.id === b.id),
    );
    if (extra.length) data.demoBranches = [...data.demoBranches, ...extra.map(({ id, name }) => ({ id, name }))];
  };
  if (snapshot.opsRoster) {
    addBranches();
    return data;
  }

  function addPerson(id, team) {
    if (data.members.some((m) => m.id === id)) return false;
    const { name, title } = demoProfile(id);
    data.members.push({
      id,
      name,
      title,
      team,
      branchId: team,
      demoTeams: [team],
      role: 'Member',
      email: '',
      status: 'active',
      last: null,
      c: '#4e68b6',
      tz: 'Europe/Istanbul',
    });
    snapshot.people++;
    return true;
  }

  if (data.teams.some((t) => t.id === 'branch') && addPerson('demo-tech-branch', 'branch')) {
    const existing = data.projects.find((p) => p.sample && p.team === 'branch' && !p.archived);
    if (existing && !existing.members.includes('demo-tech-branch')) existing.members.push('demo-tech-branch');
  }

  for (const { id, name, key } of branches) {
    if (!data.teams.some((t) => t.id === id)) {
      data.teams.push({ id, name, kind: 'branch', desc: 'Şube', icon: 'map-pin', c: '#407c71' });
      snapshot.units++;
    }
    const members = [];
    for (const personId of ['demo-' + id, 'demo-tech-' + id]) {
      if (addPerson(personId, id)) members.push(personId);
    }
    const projectId = 'ornek-' + id;
    if (data.projects.some((p) => p.id === projectId)) continue;
    data.projects.push({
      id: projectId,
      key,
      name: name + ' · Demo',
      team: id,
      lead: null,
      members,
      desc: 'Rol ve üyelik denemeleri için örnek proje.',
      sample: true,
      icon: 'folder-kanban',
      color: 'teal',
      status: 'active',
      access: 'private',
      private: true,
      milestones: [],
      last: Date.now(),
    });
    if (!data.projOrder.includes(projectId)) data.projOrder.push(projectId);
  }
  snapshot.opsRoster = true;
  addBranches();
  return data;
}
