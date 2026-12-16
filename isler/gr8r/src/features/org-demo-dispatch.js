// Training only. This adapter has no network transport or access to the HR directory.
import { DEMO_BRANCHES, demoIdentity, currentDemoName, currentDemoLabel } from '../data/demo-directory.mjs';
const hq = { id: '10000000-0000-4000-8000-000000000001', name: 'Genel Merkez', path: 'Genel Merkez', kind: 'headquarters' };
const branches = DEMO_BRANCHES.map((branch, i) => ({
  id: `20000000-0000-4000-8000-00000000000${i + 1}`, name: branch.name, path: `${hq.name} / ${branch.name}`, kind: 'branch',
}));
const actions = {
  pending: ['accept', 'decline', 'cancel'],
  accepted: ['submit', 'cancel'],
  returned: ['submit', 'cancel'],
  submitted: ['close', 'return'],
  declined: ['cancel'],
  closed: [],
  cancelled: [],
};
const transitions = { accept: 'accepted', decline: 'declined', submit: 'submitted', return: 'returned', close: 'closed', cancel: 'cancelled' };
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const today = () => day.format(new Date());

const activeOperations = ['assign', 'check', 'attach', 'comment'];
const editable = ['pending', 'accepted', 'returned'];
const operations = status => editable.includes(status) ? [...activeOperations] : status === 'submitted' ? ['comment'] : [];
const overdue = (job, date) => job.due_on < date && (editable.includes(job.status) || job.status === 'submitted');
const text = value => typeof value === 'string' ? value.trim() : '';

function details(job) {
  return {
    ...job, actions: [...actions[job.status]], operations: operations(job.status), overdue: overdue(job, today()),
    eligible_owners: [], can_delegate: false, children: [], child_counts: { total: 0, open: 0 },
  };
}

function owner(input, optional = false) {
  const owner_id = text(input.owner_id);
  const owner_name = text(input.owner_name);
  if (optional && !input.owner_id && !input.owner_name) return { owner_id: null, owner_name: null };
  if (!owner_id || !owner_name || owner_id.length > 160 || owner_name.length > 160) {
    throw Error('Geçerli bir sorumlu ve adı gerekli.');
  }
  return { owner_id, owner_name };
}

function fileMetadata(input) {
  const id = text(input?.id);
  const name = text(input?.name);
  if (!id || id.length > 160 || !name || name.length > 255 || !Number.isSafeInteger(input.size) || input.size < 0 ||
      typeof input.type !== 'string' || input.type.length > 255) throw Error('Dosya adı, boyutu, türü ve kayıt kimliğini kontrol edin.');
  // The demo retains metadata only. Never serialize a File, temporary URL or payload.
  return { id, name, size: input.size, type: input.type.trim() };
}

function record(job, action, note, name, occurredAt = new Date().toISOString()) {
  const branch = ['accept', 'decline', 'submit', 'check', 'attach'].includes(action);
  const branchName = job.owner_name || name;
  const actor = branch
    ? (branchName.startsWith(job.target_name + ' · ') ? branchName : job.target_name + ' · ' + branchName)
    : hq.name + ' · ' + name;
  const ownership = ['create', 'accept', 'assign'].includes(action);
  job.events.push({
    action, note, actor_name: actor, occurred_at: occurredAt,
    owner_id: ownership ? job.owner_id : null, owner_name: ownership ? job.owner_name : null,
  });
  job.version++;
  job.updated_at = occurredAt;
  if (Object.hasOwn(transitions, action)) job.status = transitions[action];
}

function operate(job, action, payload, note, name) {
  if (!operations(job.status).includes(action)) throw Error('Bu aşamada işlem yapılamaz.');
  if (action === 'assign') {
    const next = owner(payload);
    if (next.owner_id === job.owner_id && next.owner_name === job.owner_name) throw Error('Sorumlu zaten bu kişi.');
    const previous = job.owner_name;
    Object.assign(job, next);
    note = [previous ? previous + ' → ' + next.owner_name : next.owner_name + ' sorumlu olarak atandı.', note].filter(Boolean).join(' · ');
  } else if (action === 'check') {
    const { index, done } = payload;
    if (!Number.isInteger(index) || !job.checklist[index] || typeof done !== 'boolean') throw Error('Geçerli bir kontrol maddesi seçin.');
    const item = job.checklist[index];
    if (item.done === done) throw Error('Kontrol maddesi zaten bu durumda.');
    item.done = done;
    note = item.text + (done ? ' · Tamamlandı' : ' · Yeniden açıldı');
  } else if (action === 'attach') {
    const file = fileMetadata(payload.file);
    if (job.evidence.some(item => item.id === file.id)) throw Error('Bu dosya kaydı zaten eklenmiş.');
    job.evidence.push(file);
    note = file.name + ' · Dosya bilgisi eklendi.';
  }
  record(job, action, note, name);
}

function newBatch(data, name, created = new Date().toISOString()) {
  const { targets, source_id, batch_id = crypto.randomUUID(), due_on, priority = 'normal' } = data;
  if (source_id !== hq.id || data.parent_id) throw Error('Bu örnekte yalnız Genel Merkez şubelere iş atayabilir.');
  if (!uuid.test(batch_id) || !Array.isArray(targets) || !targets.length || targets.length > branches.length ||
    new Set(targets.map(t => t?.target_id)).size !== targets.length || new Set(targets.map(t => t?.id)).size !== targets.length) {
    throw Error(`Bir ila ${branches.length} farklı şube ve geçerli işlem kimlikleri seçin.`);
  }
  const title = text(data.title);
  const description = text(data.description);
  const { checklist = [], require_evidence = false } = data;
  if (!Array.isArray(checklist) || checklist.length > 100 || checklist.some(value => !text(value) || text(value).length > 500)) {
    throw Error('En fazla 100 kontrol maddesi ekleyin. Her madde 1–500 karakter olmalıdır.');
  }
  if (typeof require_evidence !== 'boolean') throw Error('Belge gereksinimini kontrol edin.');
  if (!title || title.length > 160 || description.length > 5000) throw Error('Görev başlığını ve açıklama uzunluğunu kontrol edin.');
  if (!['low', 'normal', 'high', 'urgent'].includes(priority)) throw Error('Geçerli bir öncelik seçin.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due_on) || !Number.isFinite(Date.parse(due_on)) ||
      new Date(due_on).toISOString().slice(0, 10) !== due_on) throw Error('Geçerli bir termin seçin.');
  return targets.map(target => {
    const unit = branches.find(b => b.id === target?.target_id);
    if (!unit || !uuid.test(target.id)) throw Error('Örnek şubeyi ve işlem kimliğini kontrol edin.');
    const job = {
      id: target.id, batch_id, source_id, source_name: hq.name, source_path: hq.path,
      target_id: unit.id, target_name: unit.name, target_path: unit.path, target_kind: unit.kind,
      title, description, due_on, priority, restricted: data.restricted === true || data.restricted === 'true',
      ...owner(target, true), checklist: checklist.map(item => ({ text: text(item), done: false })), evidence: [], require_evidence,
      status: 'pending', created_at: created, version: 0, events: [],
    };
    record(job, 'create', description || 'Genel Merkez şubeye görev atadı.', name, created);
    return job;
  });
}

const seedOwners = DEMO_BRANCHES.map((branch) => ({ owner_id: branch.lead, owner_name: demoIdentity(branch.lead).name }));
const seedTitle = 'Haftalık şube kontrolü';

function seed(name) {
  const now = Date.now();
  const ago = hours => new Date(now - hours * 3600000).toISOString();
  const due = day.format(new Date(now - 86400000));
  const jobs = newBatch({
    source_id: hq.id, title: seedTitle,
    description: 'Haftanın ekspertiz kayıtlarından üç dosya seçin. Rapor, fotoğraf ve müşteri teslim kayıtlarını karşılaştırın. Sonucu kontrol formu numarasıyla Genel Merkeze iletin.',
    checklist: [
      'Üç ekspertiz raporunda araç ve paket bilgilerini doğrula',
      'Fotoğrafları rapordaki bulgularla karşılaştır',
      'Müşteri teslim kayıtlarını kontrol et',
    ],
    due_on: due,
    targets: branches.map((b, i) => ({ id: crypto.randomUUID(), target_id: b.id, ...seedOwners[i] })),
  }, name, ago(96));
  record(jobs[1], 'accept', 'Üç dosya seçildi. Raporlarla fotoğrafları karşılaştırıyorum.', name, ago(72));
  record(jobs[2], 'accept', 'Kontrolü aldım. Bu hafta teslim edilen üç araç dosyasını inceleyeceğim.', name, ago(70));
  jobs[1].checklist[0].done = true;
  record(jobs[1], 'check', 'Üç raporda araç ve paket bilgileri doğrulandı.', name, ago(54));
  for (const [i, item] of jobs[2].checklist.entries()) {
    item.done = true;
    record(jobs[2], 'check', item.text + ' · Tamamlandı', name, ago(52 - i));
  }
  record(jobs[2], 'submit', 'Üç dosyanın raporları, fotoğrafları ve teslim kayıtları eşleşiyor. Eksik belge yok. Kontrol formu no. OSM-' +
    due.replaceAll('-', '') + '-03.', name, ago(48));
  return jobs;
}

// Only replace the initial fixture if every original slot, note, date and action still matches.
// Never rebuild an edited batch. Preserve the original IDs for existing links.
function upgradeExample(jobs, name) {
  const original = 'Eğitim örneği. Şube sorumlusu açık kontrolleri gözden geçirip sonuç ve kanıtı iletir. Genel Merkez sonucu değerlendirir.';
  const rows = jobs.slice(0, 3);
  if (rows.length !== 3 || rows.some(job => job.checklist !== undefined || job.description !== original)) return false;
  const created = Date.parse(rows[0].created_at);
  if (!Number.isFinite(created)) return false;
  const last = [
    ['pending', 'create', original, 0],
    ['accepted', 'accept', 'Kontrol listesi teslim alındı. Şube kayıtları inceleniyor.', 30],
    ['submitted', 'submit', 'Üç kontrol tamamlandı. Örnek kontrol formu eksiksiz.', 45],
  ];
  const unchanged = rows.every((job, i) => {
    const [status, action, note, minutes] = last[i];
    const latest = job.events.at(-1);
    const branchActor = branches[i].name + ' · ' + name;
    return job.evidence === undefined && job.owner_id === undefined && job.require_evidence === undefined &&
      job.batch_id === rows[0].batch_id && job.source_id === hq.id && job.target_id === branches[i].id &&
      job.title === seedTitle && job.priority === 'normal' && job.restricted === false &&
      job.created_at === rows[0].created_at && job.due_on === day.format(new Date(created + 49 * 3600000)) &&
      job.version === i + 1 && job.events.length === i + 1 && job.status === status &&
      job.events[0].action === 'create' && job.events[0].note === original && job.events[0].occurred_at === job.created_at &&
      job.events.every(event => event.actor_name === (event.action === 'create' ? hq.name + ' · ' + name : branchActor) &&
        event.owner_name === (event.action === 'accept' ? branchActor : null)) &&
      job.owner_name === (i ? branchActor : null) && latest.action === action && latest.note === note &&
      job.updated_at === latest.occurred_at && Date.parse(job.updated_at) === created + minutes * 60000 &&
      (i !== 2 || (job.events[1].action === 'accept' && job.events[1].note === 'Haftalık kontrol kabul edildi.' &&
        Date.parse(job.events[1].occurred_at) === created + 15 * 60000));
  });
  if (!unchanged || jobs.slice(3).some(job => job.batch_id === rows[0].batch_id)) return false;
  seed(name).slice(0, rows.length).forEach((next, index) => {
    const previous = rows[index];
    jobs[index] = { ...previous, ...next, id: previous.id, batch_id: previous.batch_id,
      version: Math.max(next.version, previous.version + 1) };
  });
  return true;
}

function sameRequest(job, next) {
  const fields = ['id', 'target_id', 'title', 'description', 'due_on', 'priority', 'restricted', 'require_evidence'];
  const creation = job.events[0];
  return fields.every(k => job[k] === next[k]) && (creation?.owner_id ?? null) === next.owner_id &&
    (creation?.owner_name ?? null) === next.owner_name && job.checklist.length === next.checklist.length &&
    job.checklist.every((item, i) => item.text === next.checklist[i].text);
}

function list(jobs, { direction = 'all', filter = 'all', search = '', before_at, before_id }) {
  // The trainee plays both sides, so the same jobs appear in both directions.
  if (!['incoming', 'outgoing', 'all'].includes(direction) || Boolean(before_at) !== Boolean(before_id)) {
    throw Error('Geçersiz liste filtresi.');
  }
  const query = search.trim().toLocaleLowerCase('tr-TR');
  const date = today();
  return jobs.filter(job => !before_at || job.updated_at < before_at || (job.updated_at === before_at && job.id < before_id))
    .filter(job => job.title.toLocaleLowerCase('tr-TR').includes(query))
    .map(({ id, batch_id, title, priority, due_on, status, source_name, target_name, updated_at }) => ({
      id, batch_id, title, priority, due_on, status, source_name, target_name, updated_at,
      overdue: overdue({ due_on, status }, date),
    }))
    .filter(job => filter === 'all' || filter === job.status || (filter === 'overdue' && job.overdue) ||
      (filter === 'mine' && ['accepted', 'returned'].includes(job.status)))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id)).slice(0, 30);
}

export function demoDispatch(actorId, actorName) {
  if (!actorId) throw Error('Demo hesabı gerekli.');
  const name = String(currentDemoName(actorId, actorName) || 'OTOTR Yönetici');
  const key = 'ototr.isler.org-demo.v1.' + actorId;
  function save(jobs) {
    try { localStorage.setItem(key, JSON.stringify(jobs)); }
    catch { throw Error('Örnek görevler tarayıcıya kaydedilemedi. Depolama iznini ve boş alanı kontrol edin.'); }
  }
  function load() {
    let data;
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        data = JSON.parse(raw);
        if (!Array.isArray(data) || !data.every(job => Object.hasOwn(actions, job.status) && Array.isArray(job.events))) throw Error();
        if (upgradeExample(data, name)) save(data);
        const beforeLabels = JSON.stringify(data);
        for (const job of data) {
          // Existing jobs predate these optional fields. Reading them must not write or reseed.
          job.checklist ??= [];
          job.evidence ??= [];
          job.owner_id ??= null;
          job.owner_name ??= null;
          job.require_evidence ??= false;
          if (!Array.isArray(job.checklist) || !Array.isArray(job.evidence)) throw Error();
          job.owner_name = currentDemoName(job.owner_id, job.owner_name);
          for (const field of ['target_name', 'source_name']) job[field] = currentDemoLabel(job[field]);
          for (const field of ['target_path', 'source_path']) if (typeof job[field] === 'string') job[field] = job[field].split(' / ').map(currentDemoLabel).join(' / ');
          for (const event of job.events) {
            event.owner_name = currentDemoName(event.owner_id, event.owner_name);
            event.actor_name = currentDemoLabel(event.actor_name);
          }
        }
        if (JSON.stringify(data) !== beforeLabels) save(data);
        return data;
      }
    } catch { throw Error('Örnek görevler okunamadı. Mevcut kayıtların üzerine yazılmadı.'); }
    data = seed(name);
    save(data);
    return data;
  }
  return async function call(action, payload = {}, configure = false) {
    if (configure && action === 'read') return { allowed: false };
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('Geçersiz işlem bilgisi.');
    if (configure || !['directory', 'list', 'read', 'batch', 'create_batch', 'operations', ...activeOperations].includes(action) && !Object.hasOwn(transitions, action)) {
      throw Error('Bu işlem örnek şube akışında desteklenmiyor.');
    }
    if (action === 'directory') return { sources: [{ ...hq, permission: 'dispatch', targets: branches.map(b => ({ ...b })) }] };
    const jobs = load();
    if (action === 'list') return list(jobs, payload);
    if (action === 'operations') return jobs.map(details);
    if (action === 'create_batch') {
      const proposed = newBatch(payload, name);
      const batch = proposed[0].batch_id;
      const first = jobs.find(job => job.id === proposed[0].id);
      const previous = jobs.filter(job => job.batch_id === (payload.batch_id || first?.batch_id));
      if (previous.length === proposed.length && proposed.every(next => previous.some(job => sameRequest(job, next)))) {
        return previous.map(details);
      }
      if (previous.length || jobs.some(job => job.batch_id === batch || proposed.some(next => next.id === job.id))) {
        throw Error('Bu atama kimliği başka bir iş için kullanılmış. Formu yeniden açın.');
      }
      save([...jobs, ...proposed]);
      return proposed.map(details);
    }
    const job = jobs.find(entry => entry.id === payload.id);
    if (!job) throw Error('Bu demo hesabında görev bulunamadı.');
    if (action === 'read') return details(job);
    if (action === 'batch') return jobs.filter(entry => entry.batch_id === job.batch_id).map(details);
    if (payload.version !== job.version) throw Error('Görev güncellendi. Yenileyip tekrar deneyin.');
    if (payload.note != null && typeof payload.note !== 'string') throw Error('Geçerli bir açıklama girin.');
    const note = text(payload.note);
    if (!note && ['decline', 'submit', 'return', 'cancel', 'comment'].includes(action)) throw Error('Bu işlem için açıklama gerekli.');
    if (note.length > 5000) throw Error('Açıklama en fazla 5.000 karakter olabilir.');
    if (activeOperations.includes(action)) {
      operate(job, action, payload, note, name);
    } else {
      if (!actions[job.status].includes(action) || payload.owner_id) throw Error('Bu aşamada işlem yapılamaz.');
      if (action === 'accept' && !job.owner_name) Object.assign(job, { owner_id: actorId, owner_name: name });
      if (action === 'submit') {
        if (job.checklist.some(item => item.done !== true)) throw Error('Teslim için tüm kontrol maddelerini tamamlayın.');
        if (job.require_evidence && !job.evidence.length) throw Error('Teslim için en az bir kanıt dosyası ekleyin.');
      }
      record(job, action, note, name);
    }
    save(jobs);
    return details(job);
  };
}
