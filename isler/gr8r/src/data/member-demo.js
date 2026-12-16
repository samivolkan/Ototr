import { taskScenario } from './task-scenario.js';
import { dOff } from '../core/utils.js';
import { PSTAT } from '../core/constants.js';
import { demoIdentity } from './demo-directory.mjs';

const demoMode = new URLSearchParams(location.search).get('demo');
export const isHostedDemo = demoMode === 'task';
export const isTaskScenario = isHostedDemo && new URLSearchParams(location.search).get('senaryo') === 'tablo';
export const isMemberDemo = isHostedDemo || (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && demoMode === 'uyelik');
export const hostedDemoSnapshot = {
  date: 'Örnek veri',
  teams: [
    ['hq','Genel Merkez','headquarters'], ['branch','Örnek Şube','branch'],
    ['franchise','Franchise','department'], ['finance','Finans','department'], ['hr','İK','department'],
    ['reviews','Yorum Yönetimi','department'], ['complaints','Müşteri Şikâyetleri','department'],
  ].map(([id,name,kind])=>({id,name,kind})),
  branches: [{id:'hq',name:'Genel Merkez'},{id:'branch',name:'Örnek Şube'}],
  people: [
    ['coord','Admin','hq'], ['volkan','Member','hq'], ['franchise','Member','franchise'],
    ['finance','Member','finance'], ['hr','Member','hr'],
    ['reviews','Member','reviews'], ['complaints','Member','complaints'],
    ['worker','Member','branch'], ['viewer','Guest','branch'],
  ].map(([id,role,team])=>({id:'demo-'+id,name:demoIdentity('demo-'+id).name,role,teams:[team],managerId:id==='coord'?'demo-yonetici':'demo-coord',branchId:team==='branch'?'branch':'hq'})),
  projects: [],
};
export const demoOwner = 'demo-yonetici';
export const personTeams = person => (isMemberDemo && person.demoTeams) || (person.team ? [person.team] : []);

export function memberDemoData(base, snapshot) {
  const makePerson = (id, name, role, teams, title) => ({ id, name, role, team: teams[0] || '', demoTeams: teams, title,
    email: '', status: 'active', last: null, c: '#4e68b6', tz: 'Europe/Istanbul' });
  const people = snapshot.people.map(p => makePerson(p.id, p.name, p.role, p.teams, (isHostedDemo && demoIdentity(p.id)?.title) || 'ERP üyesi'));
  const owner = isHostedDemo ? demoIdentity(demoOwner) : { name: 'Sistem Yöneticisi', title: 'Sistem yöneticisi' };
  const members = [makePerson(demoOwner, owner.name, 'Owner', isHostedDemo ? ['hq'] : [], owner.title), ...people];
  const icons = { headquarters: 'building-2', branch: 'map-pin', department: 'briefcase', team: 'users' };
  const teams = snapshot.teams.map(t => ({ ...t, icon: icons[t.kind] || 'users', c: '#407c71',
    desc: { headquarters: 'Genel merkez', branch: 'Şube', department: 'Departman', team: 'Ekip' }[t.kind] || '' }));
  const makeProject = (project, i) => ({ id: project.id, key: `OTR${i + 1}`, name: project.name,
    desc: project.desc, team: project.team, lead: project.lead || null, members: project.members,
    icon: 'folder-kanban', color: project.sample ? 'teal' : 'indigo', status: Object.hasOwn(PSTAT, project.status) ? project.status : 'active',
    access: 'private', private: true, sample: Boolean(project.sample), milestones: [], last: Date.now() });
  const groups = new Map();
  for (const person of people) {
    if (!groups.has(person.team)) groups.set(person.team, []);
    groups.get(person.team).push(person.id);
  }
  const exampleProjects = [...groups].map(([id, ids], i) => ({ id: `ornek-${i + 1}`,
    name: `${teams.find(t => t.id === id)?.name || 'Ortak Alan'} · Demo`, team: id, members: ids,
    desc: 'Rol ve üyelik denemeleri için örnek proje.', sample: true }));
  const projects = [...snapshot.projects, ...exampleProjects].map(makeProject);
  const tasks = people.map((person, i) => {
    const project = projects.find(p => p.sample && p.members.includes(person.id));
    return { id: `ornek-gorev-${i + 1}`, key: `${project.key}-${i + 1}`, project: project.id,
      title: ['Görev akışını kontrol et', 'Haftalık işi gözden geçir', 'Kontrol listesini tamamla'][i % 3],
      desc: '<p>Bu görev demo için oluşturuldu.</p>', status: ['todo', 'progress', 'review'][i % 3],
      priority: 'medium', assignee: person.id, creator: person.id, helpers: [], due: dOff(2 + i % 5),
      start: dOff(0), labels: [], subtasks: [], attachments: [], deps: [], estimate: null, recur: null,
      order: i + 1, fav: false, created: Date.now(), updated: Date.now() };
  });
  const comments = isTaskScenario ? taskScenario(tasks,demoOwner) : [];
  const ws = { name: 'OTOTR Görev Takip', url: 'ototr-gorevler', c: '#1D1C1A', brand: true };
  return { ...base, ws, workspaces: [{ ...ws, id: 'w1', plan: 'Team' }], me: demoOwner, members, teams, projects,
    projOrder: projects.map(p => p.id), tasks, activity: [], comments, files: [], events: [], notifs: [], savedViews: [],
    demoBranches: snapshot.branches || [],
    recentSearches: [], sessions: [], invoices: [], demoSnapshot: { date: snapshot.date, people: people.length, units: teams.length,
      projects: snapshot.projects.length } };
}
