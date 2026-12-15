import { employeeFields } from './employee-fields.js';
// This projection is for display only. Assignment still requires a current
// workspace member and server authorization. Never persist it in S.data.
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const idOf = (value) =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) ? value : null;
const permission = (value) => (['view', 'dispatch', 'manage'].includes(value) ? value : null);
const unavailable = () => ({
  source: 'unavailable',
  people: [],
  branches: [],
  units: [],
  message: 'Organizasyon bilgisi alınamadı. ERP oturumunuzu ve erişim yetkinizi kontrol edin.',
});

function personnel(data) {
  const rows = data.people.filter((p) => idOf(p?.id) && text(p.name));
  const active = new Map(rows.map((p) => [p.id, p]));
  const manager = (p) => (active.has(p.manager_id) && p.manager_id !== p.id ? p.manager_id : null);
  const branches = data.branches
    .filter((b) => b?.active && idOf(b.id) && text(b.name))
    .map((b) => ({
      id: b.id,
      name: text(b.name),
      managerId: active.get(b.manager_id)?.branch_id === b.id ? b.manager_id : null,
    }));
  const branchNames = new Map(branches.map((b) => [b.id, b.name]));
  const tree = new Map();
  function membership(item) {
    // HR provides paths, not unit UUIDs. These path keys are never RPC targets.
    const path = item?.path;
    if (!Array.isArray(path) || !path.length || !path.every((part) => text(part))) return null;
    let parentId = null;
    for (let i = 0; i < path.length; i++) {
      const prefix = path.slice(0, i + 1);
      const id = 'hr-' + encodeURIComponent(JSON.stringify(prefix));
      if (!tree.has(id)) tree.set(id, { id, parentId, name: path[i], path: prefix, kind: 'unit', permission: null });
      parentId = id;
    }
    return { id: parentId, path: [...path], permission: permission(item.permission) };
  }
  const people = rows.map((p) => ({
    // Both HR personnel and TASK2 /users select public.app_users.id.
    id: p.id,
    accountId: p.id,
    name: text(p.name),
    role: text(p.role),
    managerId: manager(p),
    // Future approved department records are kept off the searchable/exportable directory fields.
    workProfile: employeeFields(p.id, { records: p.employee_profile }),
    branchId: idOf(p.branch_id),
    branch: branchNames.get(p.branch_id) || null,
    units: Array.isArray(p.units) ? p.units.map(membership).filter(Boolean) : [],
  }));
  return { source: 'hr', people, branches, units: [...tree.values()], message: '' };
}

function directory(data) {
  // A dispatch target is not proof of membership. Only show the actor's own units.
  const units = data.sources
    .filter((u) => idOf(u?.id) && text(u.name) && permission(u.permission))
    .map((u) => ({
      id: u.id,
      parentId: null,
      name: text(u.name),
      path: (text(u.path) || text(u.name)).split(' / '),
      kind: text(u.kind),
      permission: u.permission,
    }));
  const paths = new Map();
  for (const u of units) {
    const key = JSON.stringify(u.path);
    paths.set(key, paths.has(key) ? null : u.id);
  }
  for (const u of units) u.parentId = paths.get(JSON.stringify(u.path.slice(0, -1))) || null;
  return {
    source: 'task2',
    units,
    people: [],
    branches: [],
    message: units.length
      ? 'Yalnızca üyesi olduğunuz görev birimleri gösteriliyor.'
      : 'Görüntüleyebileceğiniz bir görev birimi bulunamadı.',
  };
}

export async function loadOrgData(read = async () => (await import('../erp-bridge.js')).readOrgSnapshot()) {
  try {
    const result = await read();
    const data = result?.data;
    if (result?.source === 'hr' && Array.isArray(data?.people) && Array.isArray(data.branches)) return personnel(data);
    if (result?.source === 'task2' && Array.isArray(data?.sources)) return directory(data);
  } catch {
    // Do not display service error text, sample staff or a previous user's snapshot.
  }
  return unavailable();
}
