import { A } from '../actions/actions.js';
import { D, S, canManageDemo, mem, save, teamsList } from '../core/store.js';
import { personTeams } from '../data/member-demo.js';
import { esc, uid } from '../core/utils.js';
import { openModal } from '../overlays/modals.js';
import { render } from '../shell/render.js';
import { toast } from '../ui/toast.js';

const workflows = {
  franchise: { name: 'Franchise başvurusu', first: 1, close: 3 },
  hr: { name: 'İK personel kaydı incelemesi', first: 1, close: 3 },
  finance: { name: 'Finans belge incelemesi', first: 1, close: 2 },
};
const sampleReview = { name: 'Yorum Yönetimi · Örnek müşteri yorumu', first: 1, close: 2,
  text: 'Randevu saatinde karşılandım. Raporun teslim süresi hakkında daha net bilgi verilmesini isterdim.' };
const franchiseStages = [
  { name:'Franchise · Başvuru ön değerlendirmesi', first:1, close:3 },
  { name:'Franchise · Finans ön incelemesi', first:1, close:2 },
  { name:'Franchise · Koordinatör kararı', first:1, close:2 },
];
const dateTime = new Intl.DateTimeFormat('tr-TR', {dateStyle:'short', timeStyle:'short', timeZone:'Europe/Istanbul'});
const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Istanbul'});
const weekday = new Intl.DateTimeFormat('en', {weekday:'short', timeZone:'Europe/Istanbul'});
function deadline(start, businessDays) {
  let time = start;
  while (businessDays > 0) {
    time += 86400000;
    if (!['Sat','Sun'].includes(weekday.format(time))) businessDays--;
  }
  return time;
}
const eligible = () => D().members.filter(p => p.status === 'active' && ['Admin','Member'].includes(p.role));
const visible = () => D().tasks.filter(t => t.demoSla && (canManageDemo() || t.assignee === D().me));
const label = (done, due) => done ? (done <= due ? 'Zamanında' : 'Süre aşıldı') : Date.now() > due ? 'Gecikti' : 'Bekliyor';
const reviewTask = () => D().tasks.find(t => t.demoSla?.type === 'review');
const reviewOwner = () => {
  const unit = teamsList().find(team => team.name === 'Yorum Yönetimi');
  return unit ? eligible().find(person => personTeams(person).includes(unit.id)) : null;
};
export function demoWorkflowsModal(header) {
  const review = reviewTask();
  const owner = reviewOwner();
  return `${header('Franchise, İK ve Finans iş akışları')}
    <div class="modal-b">
    <p class="muted">Sentetik işler · Süreler İstanbul saatinde, hafta içi günleri üzerinden hesaplanır. Resmî tatil takvimi uygulanmaz.</p>
    ${canManageDemo() ? `<form data-submit="demoFranchiseApplication" class="panel panel-b">
      <h3>Örnek franchise başvurusu</h3>
      <p>Ön değerlendirme → Finans incelemesi → Koordinatör kararı</p>
      ${['Franchise sorumlusu','Finans inceleyen','Koordinatör'].map((name,index)=>`<div class="field"><label for="franchise-stage-${index}">${name}</label><select class="input" id="franchise-stage-${index}" name="stage" required><option value="">Kişi seçin</option>${eligible().map(person=>`<option value="${esc(person.id)}">${esc(person.name)}</option>`).join('')}</select></div>`).join('')}
      <button class="btn btn-primary" type="submit">Örnek başvuruyu oluştur</button>
    </form>` : ''}
    ${canManageDemo() ? `<form data-submit="demoWorkflowCreate">
      <div class="field"><label for="flow-type">Görev tipi</label><select class="input" id="flow-type" name="type">${Object.entries(workflows).map(([key,w])=>`<option value="${key}">${w.name} · ilk işlem ${w.first}, çözüm ${w.close} iş günü</option>`).join('')}</select></div>
      <div class="field"><label for="flow-owner">Ortak havuzdan sorumlu</label><select class="input" id="flow-owner" name="owner" required><option value="">Kişi seçin</option>${eligible().map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(S.ui.assigneeBranches?.find(b=>b.id===p.branchId)?.name || 'Şube belirtilmemiş')}</option>`).join('')}</select></div>
      <div class="field"><label for="flow-clock">Test zamanı</label><select class="input" id="flow-clock" name="clock"><option value="now">Yeni kayıt</option><option value="late">Gecikmiş örnek · 12 takvim günü önce</option></select></div>
      <button class="btn btn-primary" type="submit">Görevi sorumluya ata</button></form>` : ''}
    ${canManageDemo() ? `<section class="panel panel-b"><h3>Yorum ajanı kuyruğu</h3>
      ${review ? `<p>Örnek yorum · ${esc(review.key)} · ${review.status === 'done' ? 'Tamamlandı' : 'İnceleme bekliyor'}</p>
        <p>${esc(sampleReview.text)}</p><p>Yorum Yönetimi görevi · ${esc(mem(review.assignee)?.name || 'Atanmamış')}</p>`
      : owner ? '<button class="btn btn-secondary" data-a="demoWorkflowReview">Örnek yorum getir</button>'
        : '<p>Yorum Yönetimi birimine aktif bir çalışan ekleyin.</p>'}</section>` : ''}
    <h3>Atanan demo görevleri</h3>
    ${visible().map(t=>`<section class="panel panel-b"><strong>${esc(t.title)}</strong><p>Sorumlu · ${esc(mem(t.assignee)?.name || 'Atanmamış')}</p>
      <p>İlk işlem · ${dateTime.format(t.demoSla.firstDue)} · ${label(t.demoSla.respondedAt,t.demoSla.firstDue)}</p>
      <p>Çözüm · ${dateTime.format(t.demoSla.closeDue)} · ${t.status==='done' && (!t.demoSla.respondedAt || !t.completedAt) ? 'Kayıt eksik' : label(t.status==='done' ? t.completedAt : null,t.demoSla.closeDue)}</p>
      ${t.demoSla.chain ? `<p>${esc(t.demoSla.chain.ref)} · Adım ${t.demoSla.chain.step+1}/3${t.demoSla.chain.nextTask ? ' · Sıradaki görev atandı' : ''}</p>
        ${t.assignee===D().me && !t.demoSla.chain.approvedAt ? `<button class="btn btn-primary" data-a="demoFranchiseApprove" data-id="${esc(t.id)}">${t.demoSla.chain.step===2 ? 'Kararı onayla ve kapat' : 'Onayla ve sıradaki kişiye gönder'}</button>` : ''}</p>` : ''}
      ${t.assignee===D().me && !t.demoSla.respondedAt && t.status!=='done' ? `<button class="btn btn-secondary" data-a="demoWorkflowRespond" data-id="${esc(t.id)}">İlk işlemi kaydet</button>` : ''}
      ${t.assignee===D().me && !t.demoSla.chain && t.demoSla.respondedAt && t.status!=='done' ? `<button class="btn btn-secondary" data-a="demoWorkflowResolve" data-id="${esc(t.id)}">Çözümü kaydet</button>` : ''}</section>`).join('') || '<p>Bu görünümde henüz demo görevi yok.</p>'}
    </div>`;
}

export function registerDemoWorkflows() {
  A.demoWorkflows = () => openModal({type:'demoWorkflows'});
  A.demoFranchiseApplication = form => {
    if (!canManageDemo()) return;
    const owners = new FormData(form).getAll('stage');
    const people = owners.map(id=>eligible().find(person=>person.id===id));
    if (people.length!==3 || people.some(person=>!person) || new Set(owners).size!==3) {
      toast('Üç adım için üç farklı aktif kullanıcı seçin.',{kind:'err'});
      return;
    }
    createWorkflow(people[0],'franchise',franchiseStages[0],Date.now(),{ref:uid('FRA-'),step:0,owners});
  };
  A.demoFranchiseApprove = el => {
    const task = visible().find(t=>t.id===el.dataset.id && t.assignee===D().me);
    const chain = task?.demoSla.chain;
    if (!chain || chain.approvedAt) return;
    const step = chain.step + 1;
    const next = franchiseStages[step];
    const owner = eligible().find(person=>person.id===chain.owners[step]);
    if (next && !owner) {
      toast('Sıradaki sorumlu aktif olmadığı için devir yapılamadı.',{kind:'err'});
      return;
    }
    const now = Date.now();
    chain.approvedAt = task.completedAt = task.updated = now;
    task.demoSla.respondedAt ||= now;
    task.status = 'done';
    if (next) chain.nextTask = createWorkflow(owner,'franchise',next,now,{ref:chain.ref,step,owners:chain.owners});
    save();
    render();
  };
  A.demoWorkflowReview = () => {
    if (!canManageDemo() || reviewTask()) return;
    const owner = reviewOwner();
    if (owner) createWorkflow(owner, 'review', sampleReview, Date.now());
  };
  A.demoWorkflowCreate = form => {
    if (!canManageDemo()) return;
    const f = new FormData(form);
    const type = f.get('type');
    if (!Object.hasOwn(workflows,type)) return;
    const w = workflows[type];
    const owner = eligible().find(p=>p.id===f.get('owner'));
    if (!owner) return;
    createWorkflow(owner, type, w, Date.now() - (f.get('clock')==='late' ? 12 * 86400000 : 0));
  };
  function createWorkflow(owner, type, w, started, chain) {
    const now = Date.now();
    const firstDue = deadline(started,w.first);
    const closeDue = deadline(started,w.close);
    const projectId = `demo-workflow-${owner.id}`;
    if (!D().projects.some(p=>p.id===projectId)) {
      D().projects.push({id:projectId,key:'SLA',name:'Modül görevleri · Demo',desc:'Sentetik iş akışları',team:owner.team,
        members:[owner.id],lead:null,private:true,access:'private',status:'active',icon:'folder-kanban',color:'teal',milestones:[],last:now});
      D().projOrder.push(projectId);
    }
    const id = uid('sla-');
    D().tasks.push({id,key:`SLA-${D().tasks.length+1}`,project:projectId,title:w.name,
      desc:`${w.text || 'Sentetik demo işi.'} İlk işlem: ${dateTime.format(firstDue)}. Çözüm: ${dateTime.format(closeDue)}.`,
      status:'todo',priority:'medium',assignee:owner.id,creator:D().me,helpers:[],due:day.format(closeDue),
      start:day.format(started),labels:[],subtasks:[],attachments:[],deps:[],estimate:null,recur:null,
      order:D().tasks.length+1,fav:false,created:started,updated:now,demoSla:{type,firstDue,closeDue,chain}});
    save();
    render();
    return id;
  }
  A.demoWorkflowRespond = el => {
    const t = visible().find(task=>task.id===el.dataset.id && task.assignee===D().me && task.status!=='done');
    if (!t || t.demoSla.respondedAt) return;
    t.demoSla.respondedAt = t.updated = Date.now();
    t.status = 'progress';
    save();
    render();
  };
  A.demoWorkflowResolve = el => {
    const t = visible().find(task=>task.id===el.dataset.id && task.assignee===D().me && task.demoSla.respondedAt && task.status!=='done');
    if (!t || t.demoSla.chain) return;
    t.completedAt = t.updated = Date.now();
    t.status = 'done';
    save();
    render();
  };
}
