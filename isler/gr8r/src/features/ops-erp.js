// task2_org_action's list returns 30 summaries and has no target-kind filter.
// A detail call locks rows, so bound both the count and concurrency of reads.
const PAGE_SIZE = 30;
const MAX_PAGES = 4;
const MAX_READS = 12;
const CONCURRENCY = 3;
const operations = new Set(['accept', 'decline', 'reassign', 'submit', 'return', 'close', 'cancel', 'note']);
const notesRequired = new Set(['decline', 'reassign', 'submit', 'return', 'cancel', 'note']);
const validId = (id) => typeof id === 'string' && !!id.trim();
const validVersion = (v) => Number.isSafeInteger(v) && v > 0;

// Project only workbench fields. The RPC strips actor IDs and gives eligible
// owners per job, not a staff directory, manager identity or global ACL.
function project(row) {
  const {
    id,
    batch_id,
    title,
    description,
    status,
    priority,
    due_on,
    version,
    created_at,
    updated_at,
    source_id,
    source_name,
    target_id,
    target_name,
    owner_name,
    restricted,
  } = row;
  const actions = row.actions.filter((action) => operations.has(action));
  const eligible_owners = actions.some((a) => a === 'accept' || a === 'reassign')
    ? (row.eligible_owners || [])
        .filter((person) => validId(person?.id) && person.name)
        .map(({ id, name }) => ({ id, name }))
    : [];
  const events = row.events.map(({ action, note, occurred_at, actor_name, owner_name }) => ({
    action,
    note,
    occurred_at,
    actor_name,
    owner_name,
  }));
  return {
    id,
    batch_id: batch_id ?? null,
    title,
    description,
    status,
    priority,
    due_on,
    version,
    created_at,
    updated_at,
    source_id,
    source_name,
    target_id,
    target_name,
    target_kind: 'branch',
    owner_name,
    restricted,
    events,
    actions,
    eligible_owners,
  };
}

function validDetail(row) {
  return (
    validId(row?.id) &&
    validId(row.source_id) &&
    validId(row.target_id) &&
    row.target_name &&
    validVersion(row.version) &&
    Array.isArray(row.events) &&
    Array.isArray(row.actions)
  );
}

function command(job, action, payload) {
  if (
    !operations.has(action) ||
    job?.target_kind !== 'branch' ||
    !validId(job.id) ||
    !Array.isArray(job.actions) ||
    !job.actions.includes(action)
  ) {
    throw Error('Bu şube görevinde işlem yetkisi yok. Listeyi yenileyin.');
  }
  if (!validVersion(job.version)) throw Error('Görev sürümü doğrulanamadı. Listeyi yenileyin.');
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    (payload.note != null && typeof payload.note !== 'string')
  )
    throw Error('Geçerli bir açıklama girin.');
  const note = (payload.note ?? '').trim();
  if (!note && notesRequired.has(action)) throw Error('Bu işlem için açıklama gerekli.');
  if ([...note].length > 5000) throw Error('Açıklama en fazla 5.000 karakter olabilir.');
  const data = { id: job.id, version: job.version, note };
  const owner = payload.owner_id;
  if (owner != null && owner !== '') {
    if (
      !['accept', 'reassign'].includes(action) ||
      !validId(owner) ||
      !job.eligible_owners?.some((person) => person.id === owner)
    ) {
      throw Error('Bu görev için uygun bir sorumlu seçin.');
    }
    data.owner_id = owner;
  } else if (action === 'reassign') {
    throw Error('Devir için yeni bir sorumlu seçin.');
  }
  // Omission on accept means the authenticated actor, resolved by the server.
  return data;
}

export function erpOperations(call) {
  async function load() {
    const { sources } = await call('directory', {});
    if (!Array.isArray(sources)) throw Error('Yetkili birimler okunamadı.');
    const memberships = new Set(sources.map((unit) => unit.id));
    const units = new Map();
    const senders = new Set();
    const branches = new Map();
    function addBranch(id, name) {
      if (!branches.has(id)) branches.set(id, { id, name, leadId: null, people: [] });
      return branches.get(id);
    }
    for (const source of sources) {
      units.set(source.id, source.kind);
      if (source.kind === 'branch') addBranch(source.id, source.name);
      if (!['manage', 'dispatch'].includes(source.permission)) continue;
      for (const target of source.targets) {
        units.set(target.id, target.kind);
        if (target.kind !== 'branch') continue;
        addBranch(target.id, target.name);
        senders.add(source.id);
      }
    }

    let partial = false;
    let cursor = {};
    const anchors = new Map();
    const listed = new Set();
    for (let page = 0; memberships.size && page < MAX_PAGES; page++) {
      const rows = await call('list', { direction: 'all', filter: 'all', ...cursor });
      if (!Array.isArray(rows)) throw Error('Birim görevleri okunamadı.');
      for (const row of rows) {
        if (row?.target_kind && row.target_kind !== 'branch') continue;
        if (!validId(row?.id)) {
          partial = true;
          continue;
        }
        listed.add(row.id);
        // Only an actual batch_id proves grouping. The batch RPC takes a
        // *visible task id* as anchor, never the batch id itself.
        const key = row.batch_id ? 'batch:' + row.batch_id : 'job:' + row.id;
        if (!anchors.has(key)) anchors.set(key, row);
      }
      if (rows.length < PAGE_SIZE) break;
      const last = rows.at(-1);
      if (
        page + 1 === MAX_PAGES ||
        anchors.size >= MAX_READS ||
        !last?.updated_at ||
        !validId(last.id) ||
        last.id === cursor.before_id
      ) {
        partial = true;
        break;
      }
      cursor = { before_id: last.id, before_at: last.updated_at };
    }

    const jobs = new Map();
    async function hydrate(anchor) {
      const request = { id: anchor.id };
      const rows = anchor.batch_id ? await call('batch', request) : [await call('read', request)];
      const first = rows.find((row) => row?.id === anchor.id);
      if (!first || (first.batch_id ?? null) !== (anchor.batch_id ?? null)) {
        partial = true;
        return;
      }
      for (const row of rows) {
        if (
          !row ||
          row.source_id !== first.source_id ||
          row.batch_id !== first.batch_id ||
          !(memberships.has(row.source_id) || memberships.has(row.target_id))
        ) {
          partial = true;
          continue;
        }
        // Before the distribution migration only directory IDs establish a
        // unit's type. Names are never evidence, even if they are unique.
        const knownKind = units.get(row.target_id);
        const kind = row.target_kind ?? knownKind;
        if (!kind || (knownKind && knownKind !== kind)) {
          partial = true;
          continue;
        }
        if (kind !== 'branch') {
          listed.delete(row.id);
          continue;
        }
        if (!validDetail(row)) {
          partial = true;
          continue;
        }
        jobs.set(row.id, project(row));
      }
    }

    const reads = [...anchors.values()].slice(0, MAX_READS);
    if (reads.length < anchors.size) partial = true;
    for (let i = 0; i < reads.length; i += CONCURRENCY) {
      const results = await Promise.allSettled(reads.slice(i, i + CONCURRENCY).map(hydrate));
      // A concurrent permission change must not leave the old list title
      // visible if the server no longer allows reading the task.
      if (results.some((result) => result.status === 'rejected')) partial = true;
    }
    if ([...listed].some((id) => !jobs.has(id))) partial = true;
    const ordered = [...jobs.values()].sort(
      (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) || b.id.localeCompare(a.id),
    );
    for (const job of ordered) {
      const branch = addBranch(job.target_id, job.target_name);
      for (const person of job.eligible_owners) {
        if (!branch.people.some((item) => item.id === person.id)) branch.people.push({ ...person });
      }
    }
    return {
      jobs: ordered,
      branches: [...branches.values()],
      sourceId: senders.size === 1 ? [...senders][0] : null,
      partial,
    };
  }

  async function act(job, action, payload = {}) {
    const result = await call(action, command(job, action, payload));
    if (
      !validDetail(result) ||
      result.id !== job.id ||
      result.source_id !== job.source_id ||
      result.target_id !== job.target_id ||
      result.version <= job.version ||
      (result.target_kind && result.target_kind !== 'branch')
    ) {
      throw Error('İşlem sonucu doğrulanamadı. Tekrar göndermeden önce listeyi yenileyin.');
    }
    return project(result);
  }

  return { load, act };
}
