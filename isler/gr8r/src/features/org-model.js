// The same employee may belong to multiple units and a branch. Compute each
// roll-up once, by employee id. Branch links do not define reporting lines.
export const orgKey = (text) =>
  String(text || '')
    .toLocaleLowerCase('tr')
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const rootId = '__org__';
const noUnit = '__other__';
export function orgModel(snapshot, tasks, overdue, accounts = null) {
  const nodes = new Map(),
    people = new Map();
  function add(item) {
    if (!nodes.has(item.id)) nodes.set(item.id, { ...item, children: [], staff: new Set(), tasks: [], late: [], review: [] });
  }
  add({ id: rootId, name: 'Tüm birimler', parentId: null, kind: 'root' });
  for (const unit of snapshot.units) add(unit);
  for (const b of snapshot.branches) add({ ...b, id: 'branch:' + b.id, kind: 'branch', parentId: null });
  for (const row of snapshot.people) {
    if (people.has(row.id)) continue;
    const units = new Set(row.units.map((u) => u.id).filter((id) => nodes.has(id)));
    if (row.branchId && nodes.has('branch:' + row.branchId)) units.add('branch:' + row.branchId);
    if (!units.size) {
      add({ id: noUnit, name: 'Birim bilgisi yok', kind: 'other', parentId: null });
      units.add(noUnit);
    }
    people.set(row.id, { ...row, units: [...units], reports: [], tasks: [] });
  }
  for (const node of nodes.values()) {
    if (node.id === rootId) continue;
    const seen = new Set([node.id]);
    let parent = nodes.get(node.parentId);
    while (parent) {
      if (seen.has(parent.id)) {
        node.parentId = null;
        break;
      }
      seen.add(parent.id);
      parent = nodes.get(parent.parentId);
    }
    if (!nodes.has(node.parentId)) node.parentId = rootId;
    nodes.get(node.parentId).children.push(node.id);
  }
  const byAccount = new Map();
  for (const p of people.values()) {
    p.inScope = Boolean(p.accountId && (!accounts || accounts.has(p.accountId)));
    if (p.inScope) byAccount.set(p.accountId, p);
    if (p.managerId !== p.id) people.get(p.managerId)?.reports.push(p.id);
    for (const id of p.units) {
      let u = nodes.get(id);
      while (u && !u.staff.has(p.id)) {
        u.staff.add(p.id);
        if (!p.inScope) u.outside = (u.outside || 0) + 1;
        u = nodes.get(u.parentId);
      }
    }
  }
  const ids = new Set();
  for (const t of tasks) {
    const p = byAccount.get(t.assignee);
    if (t.archived || !p || t.status === 'done' || ids.has(t.id)) continue;
    ids.add(t.id);
    p.tasks.push(t);
    const counted = new Set();
    for (const id of p.units) {
      let u = nodes.get(id);
      while (u && !counted.has(u.id)) {
        counted.add(u.id);
        u.tasks.push(t);
        if (overdue(t)) u.late.push(t);
        if (t.status === 'review') u.review.push(t);
        u = nodes.get(u.parentId);
      }
    }
  }
  const roots = nodes.get(rootId).children;
  const root = nodes.get(roots.length === 1 ? roots[0] : rootId);
  const visible = [...nodes.values()].filter((u) => u.id !== rootId);
  const order = [],
    stack = [{ node: root, depth: 0 }];
  while (stack.length) {
    const { node, depth } = stack.pop();
    node.depth = depth;
    order.push(node);
    for (const id of [...node.children].reverse()) stack.push({ node: nodes.get(id), depth: depth + 1 });
  }
  return { nodes, people, byAccount, root, visible, order, restricted: snapshot.source === 'task2' };
}

export function assignProject(person, actor, member, projects) {
  if (
    !person?.accountId ||
    person.accountId !== member?.id ||
    member.status !== 'active' ||
    member.role === 'Guest' ||
    !actor ||
    actor.status !== 'active' ||
    actor.role === 'Guest'
  )
    return null;
  const eligible = projects.filter((p) => !p.archived && p.status !== 'complete' && (p.members?.includes(member.id)||!p.private));
  return eligible.find((p) => person.units.includes(p.team)) || eligible[0] || null;
}
