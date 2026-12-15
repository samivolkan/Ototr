import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { toast } from '../ui/toast.js';
import { isHostedDemo } from '../data/member-demo.js';
import { D, canManageDemo } from '../core/store.js';
import { changeOrgParent, replayOrgParent } from './org-edits.js';

const key = (s) => 'ototr.isler.org-order.v1.' + s.owner;
const permitted = () => isHostedDemo && canManageDemo();
function state(s) {
  if (s.placement) return s.placement;
  const p = { byParent: new Map(), past: [], future: [], raw: null };
  // Never persist live HR ids or paths in a shared browser.
  if (isHostedDemo)
    try {
      p.raw = localStorage.getItem(key(s));
      for (const [parent, keys] of JSON.parse(p.raw || '[]')) if (Array.isArray(keys)) p.byParent.set(parent, keys);
    } catch {
      p.byParent.clear();
    }
  return (s.placement = p);
}
function write(s, map) {
  const p = state(s);
  if (isHostedDemo) {
    if (localStorage.getItem(key(s)) !== p.raw) throw Error('Kart sırası başka bir sekmede değişti. Sayfayı yenileyin.');
    const raw = JSON.stringify([...map]);
    localStorage.setItem(key(s), raw);
    p.raw = raw;
  }
  p.byParent = map;
}
export function orderModel(m, s) {
  const p = state(s);
  for (const [parent, order] of p.byParent) {
    const unit = m.nodes.get(parent);
    if (!unit) continue;
    const rank = new Map(order.map((id, i) => [id, i]));
    unit.children.sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity));
  }
  m.order = [];
  const stack = [m.root];
  while (stack.length) {
    const node = stack.pop();
    m.order.push(node);
    for (const id of [...node.children].reverse()) stack.push(m.nodes.get(id));
  }
  return m;
}
function record(s, entry) {
  const p = state(s);
  p.past.push(entry);
  if (p.past.length > 40) p.past.shift();
  p.future = [];
}
export function reorder(s, m, id, to, side, done) {
  const node = m.nodes.get(id),
    peer = m.nodes.get(to);
  if (!node || !peer || node.parentId !== peer.parentId || id === to || node === m.root) return;
  const parent = m.nodes.get(node.parentId),
    next = parent.children.filter((k) => k !== id);
  next.splice(next.indexOf(to) + (side === 'after' ? 1 : 0), 0, id);
  if (next.every((item, i) => item === parent.children[i])) return;
  try {
    const before = state(s).byParent,
      after = new Map(before).set(parent.id, next);
    write(s, after);
    record(s, { type: 'order', before, after, id });
    done(id);
    toast('Kart sırası değişti. Bağlı birim korunuyor.');
  } catch (e) {
    toast(e.message, { kind: 'err' });
  }
}
export function undoPlacement(s, reverse, done) {
  const p = state(s),
    from = reverse ? p.past : p.future,
    to = reverse ? p.future : p.past;
  const entry = from.at(-1);
  if (!entry) return;
  try {
    if (entry.type === 'parent') replayOrgParent(entry, reverse);
    else write(s, reverse ? entry.before : entry.after);
    from.pop();
    to.push(entry);
    done(entry.id);
    toast(reverse ? 'Taşıma geri alındı.' : 'Taşıma yeniden uygulandı.');
  } catch (e) {
    toast(e.message, { kind: 'err' });
  }
}
export function moveButtons(s) {
  const p = state(s);
  if (!p.past.length && !p.future.length) return '';
  return `<div class="op-undo">${p.past.length ? `<button data-a="orgUndo" title="Son taşımayı geri al">${ic('undo-2', 16)} Geri al</button>` : ''}
   ${p.future.length ? `<button data-a="orgRedo" title="Taşımayı yinele">${ic('redo-2', 16)} Yinele</button>` : ''}</div>`;
}
export function placeDialog(s, m, id, parentId, done) {
  const node = m.nodes.get(id);
  if (!node || node === m.root || document.getElementById('og-place')) return;
  const parent = m.nodes.get(node.parentId);
  const invalid = new Set([id]);
  for (const item of invalid) for (const child of m.nodes.get(item)?.children || []) invalid.add(child);
  const parents = m.order.filter((u) => !invalid.has(u.id) && !['root', 'other'].includes(u.kind));
  if (parentId && (!permitted() || !parents.some((u) => u.id === parentId))) return;
  const index = parent.children.indexOf(id);
  const dialog = document.createElement('dialog');
  dialog.id = 'og-place';
  dialog.setAttribute('aria-labelledby', 'op-place-title');
  dialog.setAttribute('translate', 'no');
  const target = m.nodes.get(parentId);
  dialog.innerHTML = `<form>
 <header><span>${ic('move', 22)}</span><div><small>${esc(node.name)}</small><h2 id="op-place-title">${target ? 'Üst birimi değiştir' : 'Kartı taşı'}</h2></div>
 <button type="button" data-place="close" aria-label="Kapat">${ic('x', 18)}</button></header>
 <section>
 ${
   !target && parent.children.length > 1
     ? `<h3>Aynı düzeyde sırala</h3>
 <div class="op-arrow"><button type="button" data-place="left" ${index === 0 ? 'disabled' : ''}>${ic('arrow-left', 15)} Sola taşı</button>
 <button type="button" data-place="right" ${index === parent.children.length - 1 ? 'disabled' : ''}>Sağa taşı ${ic('arrow-right', 15)}</button></div>
 <p>Sadece kart sırası değişir. Kartın sol üstündeki tutamacı da sürükleyebilirsiniz.</p>`
     : ''
 }
 ${
   permitted()
     ? `
 <h3>${target ? 'Önceki ve yeni üst birim' : 'Üst birimi değiştir'}</h3>
 <div class="op-pair"><span>${esc(parent.name)}</span>${ic('arrow-right', 17)}<select name="parentId" required aria-label="Yeni üst birim">
 <option value="">Birim seçin</option>${parents
   .filter((p) => p.id !== parent.id)
   .map((p) => `<option value="${esc(p.id)}" ${p.id === parentId ? 'selected' : ''}>${esc(p.name)}</option>`)
   .join('')}</select></div>
 <div class="op-impact">${ic('network', 18)}<span><b>${invalid.size} birim · ${node.staff.size} çalışan · ${node.tasks.length} açık görev</b>
 Bağlı alt birimler birlikte taşınır. Görev sahipleri ve ERP yetkileri korunur. Bu işlem örnek şemaya kaydedilir.</span></div>`
     : '<p>Üst birimi değiştirme yetkisi bulunmuyor.</p>'
 }
 <p role="alert" hidden></p>
 </section><footer><button type="button" data-place="close">Vazgeç</button>${permitted() ? `<button type="submit" ${!target ? 'disabled' : ''}>Taşımayı onayla</button>` : ''}</footer></form>`;
  const select = dialog.querySelector('select');
  select?.addEventListener('change', () => {
    dialog.querySelector('[type=submit]').disabled = !select.value;
  });
  dialog.addEventListener('click', (e) => {
    const cmd = e.target.closest('[data-place]')?.dataset.place;
    if (!cmd) return;
    dialog.close();
    if (cmd !== 'close')
      reorder(s, m, id, parent.children[index + (cmd === 'left' ? -1 : 1)], cmd === 'left' ? 'before' : 'after', done);
  });
  dialog.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!permitted() || D().me !== s.owner || !select.value) return;
    try {
      const changes = changeOrgParent(m, id, select.value);
      record(s, { type: 'parent', ...changes, id });
      s.folded.delete(select.value);
      dialog.close();
      done(id);
      toast('Üst birim değiştirildi.');
    } catch (error) {
      const box = dialog.querySelector('[role=alert]');
      box.hidden = false;
      box.textContent = error.message;
    }
  });
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
