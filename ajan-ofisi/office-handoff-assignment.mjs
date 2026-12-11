import { officeRpc } from './reporter-api.mjs';

const targets = {
  LEGAL: ['Hukuk', 'Hukuk Birimi', 'Hukuk Ajanı'],
  COM: ['Müşteri Şikayetleri', 'Müşteri Şikâyetleri'],
  REV: ['Yorum Yönetimi', 'Yorum Ekibi'],
  OPS: ['OTOTR Bursa Nilüfer · OTOTR-BRS-001', 'OTOTR Bursa Nilüfer'],
};
const normalize = value => String(value ?? '').toLocaleLowerCase('tr-TR')
  .normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('ı','i').trim();
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => (
  { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]
));
const labels = {
  pending:'Alıcı ekip kabulü bekliyor', accepted:'İşlemde', returned:'Düzeltme bekliyor',
  submitted:'Teslim edildi', closed:'Kapandı', cancelled:'İptal edildi', declined:'Reddedildi',
};
const orgAction = (action, data = {}) => officeRpc('task2_org_action', { p_action:action, p_data:data });

export function handoffAssignmentRoutes(item, directory) {
  const names = targets[item?.to]?.map(normalize);
  if (item?.source !== 'reviewTasks' || !names || !Array.isArray(directory?.sources)) return [];
  const matches = [];
  for (const source of directory.sources) {
    if (!['manage','dispatch'].includes(source.permission)) continue;
    for (const target of source.targets ?? []) {
      if ((item.to === 'OPS' ? target.kind === 'branch' : ['department','team'].includes(target.kind)) &&
          names.includes(normalize(target.name))) matches.push({ source, target });
    }
  }
  return new Set(matches.map(pair => pair.target.id)).size === 1 ? matches : [];
}

export async function handoffAssignmentIdentity(item) {
  const input = new TextEncoder().encode('ototr-office-handoff:' + item.id);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', input)).slice(0,16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2,'0')).join('');
  const id = [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  return { id, reference:'OFİS-' + hex.slice(0,16).toUpperCase() };
}

export async function openHandoffAssignment(item, request = orgAction) {
  const dialog = document.createElement('dialog');
  dialog.className = 'office-assignment-dialog';
  dialog.setAttribute('aria-label','ERP görev ataması');
  dialog.innerHTML = '<header><h3>ERP görev ataması</h3><button type="button" aria-label="Atamayı kapat">Kapat</button></header><p role="status"></p><section aria-live="polite"></section>';
  document.body.append(dialog);
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove(), { once:true });
  dialog.showModal();
  const status = dialog.querySelector('[role="status"]');
  const panel = dialog.querySelector('section');
  const { id, reference } = await handoffAssignmentIdentity(item);
  let job = null, routes = [], busy = false;

  function render() {
    const target = targets[item.to][0];
    let controls = '';
    if (job) {
      const action = job.actions?.find(value => ['accept','reassign'].includes(value));
      if (action && job.eligible_owners?.length) {
        const options = job.eligible_owners.map(person => '<option value="' + escape(person.id) + '">' + escape(person.name) + '</option>').join('');
        controls = '<form><label>Sorumlu kişi<select name="owner_id" required><option value="">Kişi seçin</option>' +
          options + '</select></label>' + (action === 'reassign' ? '<label>Değişiklik gerekçesi<input name="note" maxlength="500" required></label>' : '') +
          '<button type="submit">' + (action === 'accept' ? 'Kabul et ve kişiye ata' : 'Sorumluyu değiştir') + '</button></form>';
      }
      panel.innerHTML = '<p>Alıcı birim · ' + escape(job.target_path || job.target_name) + '</p><p>Durum · ' +
        escape(labels[job.status] || job.status) + '</p><p>Sorumlu · ' + escape(job.owner_name || 'Henüz kişi atanmamış') +
        '</p><p>Görev arama kodu · <strong>' + escape(reference) + '</strong></p>' + controls +
        '<p><a href="../isler/">Görev Takip’i aç</a></p>';
      return;
    }
    if (routes.length) {
      const options = routes.map(pair => '<option value="' + escape(pair.source.id) + '">' + escape(pair.source.path) + '</option>').join('');
      controls = '<form><label>Gönderen birim<select name="source_id" required>' + options +
        '</select></label><label>Termin<input name="due_on" type="date" required></label>' +
        '<p>Alıcı birim · ' + escape(routes[0].target.path) + '</p>' +
        '<button type="submit">ERP görevini oluştur</button></form>';
    } else {
      controls = '<p>' + escape(target) + ' için bu ERP oturumunda tekil, yetkili bir hedef birim bulunamadı.</p>';
    }
    panel.innerHTML = '<p>Bu devir için bu oturumda erişilebilen bir ERP görevi bulunmadı.</p>' + controls;
  }

  async function run(operation, loading = 'ERP görev kaydı okunuyor…') {
    if (busy || !dialog.open) return;
    busy = true;
    status.textContent = loading;
    panel.inert = true;
    try { await operation(); if (dialog.open) { status.textContent = ''; render(); } }
    catch (error) { if (dialog.open) status.textContent = error.message || 'ERP işlemi doğrulanamadı.'; }
    finally { busy = false; panel.inert = false; }
  }

  dialog.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(event.target);
    void run(async () => {
      if (job) {
        const action = job.actions?.find(value => ['accept','reassign'].includes(value));
        const owner = job.eligible_owners?.find(person => person.id === fields.get('owner_id'));
        if (!action || !owner) throw Error('Geçerli bir ERP sorumlusu seçin.');
        job = await request(action, { id, version:job.version, owner_id:owner.id, note:String(fields.get('note') || '').trim() });
      } else {
        const pair = routes.find(entry => entry.source.id === fields.get('source_id'));
        const due = fields.get('due_on');
        if (!pair || typeof due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw Error('Birim ve termin gerekli.');
        job = await request('create', {
          id, source_id:pair.source.id, target_id:pair.target.id, due_on:due,
          title:(item.title || 'Ajan Ofisi devri').slice(0,100) + ' · ' + reference,
          description:'Ajan Ofisi kaynak kaydı: ' + item.recordId + '. İstenen adımı kaynak devir kaydında inceleyin.',
          priority:'normal', restricted:true,
        });
      }
      if (job?.id !== id) { job = null; throw Error('Bağlı ERP görevi doğrulanamadı.'); }
    }, 'ERP görevi kaydediliyor…');
  });

  await run(async () => {
    const rows = await request('list', { search:reference });
    if (!Array.isArray(rows)) throw Error('ERP görev listesi doğrulanamadı.');
    if (rows.some(row => row.id === id)) {
      job = await request('read', { id });
      if (job?.id !== id) throw Error('Bağlı ERP görevi doğrulanamadı.');
    } else {
      routes = handoffAssignmentRoutes(item, await request('directory'));
    }
  });
}
