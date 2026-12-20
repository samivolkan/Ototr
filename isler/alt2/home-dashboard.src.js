// Build the isolated browser asset: npm exec --yes --package=esbuild@0.28.2 -- esbuild isler/alt2/home-dashboard.src.js --bundle --format=esm --tree-shaking=true --outfile=isler/alt2/home-dashboard.js
import { operatingContext, scopedTasks, taskStage, STAGE_LABELS, overdue, istanbulDay, assignmentIssues } from '../gr8r/src/features/operations-context.mjs';
import { canReview, lifecycleBlockers } from '../gr8r/src/features/task-lifecycle.mjs';

const app = document.querySelector('#app');
const storageKey = 'ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
let previousRaw, packet;
let selected = 'open';
let previousIdentity;
let dashboard;
let renderedSignature;

function readPacket() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== previousRaw) { packet = JSON.parse(raw); previousRaw = raw; }
    return packet;
  } catch { return null; }
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function model(state) {
  const {data, views} = state;
  const actor = data.members.find(p => p.id === data.me);
  const preferences = views?.operating?.[data.me] || {};
  const context = operatingContext(data, data.me, preferences.profile);
  const scope = preferences.scope || context.scope;
  const tasks = scopedTasks(data, data.me, {...preferences, profile:context.role, scope});
  const open = tasks.filter(t => taskStage(t) !== 'closed');
  const mine = open.filter(t => t.assignee === actor.id);
  const review = open.filter(t => taskStage(t) === 'review');
  const ownReview = review.filter(t => t.reviewerId === actor.id && canReview(data,t,actor.id));
  const late = open.filter(t => overdue(t));
  const today = open.filter(t => t.due === istanbulDay());
  const stage = value => open.filter(t => taskStage(t) === value);
  const closed = tasks.filter(t => taskStage(t) === 'closed');
  const manager = context.role !== 'employee' && actor.role !== 'Guest';
  const coordinator = context.role === 'coordinator';
  const guest = actor.role === 'Guest';
  const focus = manager || guest ? open : mine;
  const inFocus = rows => rows.filter(t => focus.includes(t));
  const relatedLabel = scope==='authorized'?'Yetkili açık işler':scope==='unit'?'Birim kapsamındaki açık işler':'İlişkili açık işler';
  const roleLabel = {executive:'Yönetim özeti',administrator:'Yönetim ve sistem özeti',coordinator:'Koordinasyon masası',department:'Birim işlerim',branch:'Şubemin işleri',employee:guest?'İzlediğim işler':'Bugünkü işlerim'}[context.role];
  let cards = [
    ['open',manager?'Açık işler':guest?relatedLabel:'Bana atanan açık işler',focus],
    ['today','Bugün teslim',inFocus(today)],
    ['assigned','Kabul bekleyen',inFocus(stage('assigned'))],
    ['review',manager?'Onay bekleyen tüm teslimler':'Teslim onayı bekleyen',inFocus(review)],
    ['late','Geciken işler',inFocus(late)],
    ['correction','Düzeltme bekleyen',inFocus(stage('correction'))]
  ];
  if (manager) cards.splice(3,0,['mine','Bana atanan açık işler',mine],['myReview','Onayımı bekleyen',ownReview]);
  else if (!guest) cards.push(['related',relatedLabel,open]);
  if (context.role === 'executive') cards.push(['critical','Yüksek ve acil öncelikli işler',open.filter(t=>['urgent','high'].includes(t.priority))]);
  if (coordinator) {
    const blocked = new Set(assignmentIssues(data,tasks).map(row=>row.task.id));
    for (const t of open) if (t.lifecycle && lifecycleBlockers(data,t).length) blocked.add(t.id);
    const escalated = new Set((data.taskOperations?.escalations || []).filter(e=>e.state==='open' && (e.recipient===actor.id || tasks.some(t=>t.id===e.taskId))).map(e=>e.taskId));
    cards = [['incoming','Ajanlardan gelen işler',open.filter(t=>t.sourceType==='agent')],['agentPending','Ajanlarda bekleyen işler',open.filter(t=>t.workflowMeta?.execution==='agent')],['evaluation','Değerlendirme bekleyen',stage('evaluation')],['blocked','Atama engelleri',open.filter(t=>blocked.has(t.id))],['escalated','Aşama süresi aşılmış işler',open.filter(t=>escalated.has(t.id))],...cards];
  }
  const closedScope = manager || guest ? closed : closed.filter(t=>t.assignee===actor.id);
  const denominator = focus.length + closedScope.length;
  cards.push(['closed','Tamamlanan işler',closedScope,denominator ? Math.round(closedScope.length*100/denominator)+'%' : '—']);
  return {data, actor, context, scope, roleLabel, cards};
}

function row(task, data) {
  const item = element('button','oh-task alt2-home-task');
  item.type='button'; item.dataset.a='openTask'; item.dataset.id=task.id;
  const content = element('span','grow alt2-home-task-main');
  const project = data.projects.find(p=>p.id===task.project);
  const responsible = data.members.find(p=>p.id===(taskStage(task)==='review'?task.reviewerId:task.assignee));
  content.append(element('small','',`${task.key || ''} · ${project?.name || 'Proje'}`),element('b','',task.title),element('small','',`${responsible?.name || (taskStage(task)==='review'?'Onaylayıcı atanmamış':'Sorumlu atanmamış')} · ${task.due || 'Son tarih yok'}`));
  item.append(content,element('span','oh-stage'+(overdue(task)?' late':''),(overdue(task)?'Gecikti · ':'')+STAGE_LABELS[taskStage(task)]));
  return item;
}
function populateList(root, dataModel, filter, focus=false) {
  const card = dataModel.cards.find(c=>c[0]===filter) || dataModel.cards[0];
  selected = card[0];
  for (const button of root.querySelectorAll('[data-alt2-home-filter]')) button.setAttribute('aria-pressed',String(button.dataset.alt2HomeFilter===selected));
  const list = root.querySelector('.alt2-home-results');
  const header = element('div','panel-h alt2-home-results-header');
  const heading = element('h2','',card[1]); heading.tabIndex=-1;
  header.append(heading,element('span','badge',String(card[2].length)));
  const body = element('div','alt2-home-rows');
  const rows = [...card[2]].sort((a,b)=>Number(overdue(b))-Number(overdue(a))||(a.due||'9999').localeCompare(b.due||'9999')||String(a.key).localeCompare(String(b.key)));
  if (rows.length) body.append(...rows.map(t=>row(t,dataModel.data)));
  else body.append(element('p','alt2-home-empty','Bu kapsamda eşleşen görev yok.'));
  list.replaceChildren(header,body);
  if (focus) { heading.focus({preventScroll:true}); list.scrollIntoView({block:'nearest',behavior:'auto'}); }
}
function renderHome() {
  const container = app.querySelector('.oh-home, .mo-day');
  if (!container || app.querySelector('#main-content')?.dataset.keep?.split(':')[1] !== 'home') { dashboard=null; renderedSignature=null; previousIdentity=null; return; }
  const state = readPacket();
  if (!state?.data?.members?.some(p=>p.id===state.data.me)) return;
  const signature = previousRaw + ':' + Math.floor(Date.now()/60000);
  if (dashboard?.isConnected && container.contains(dashboard) && renderedSignature===signature) return;
  const dataModel = model(state);
  const identity = `${dataModel.actor.id}:${dataModel.context.role}:${dataModel.scope}:${state.views?.operating?.[dataModel.actor.id]?.period||'all'}`;
  if(identity!==previousIdentity) {selected=dataModel.context.role==='coordinator'?(dataModel.cards.find(c=>['incoming','agentPending','evaluation','blocked','escalated'].includes(c[0])&&c[2].length)?.[0]||'open'):'open';previousIdentity=identity;}
  const mobile = container.classList.contains('mo-day');
  const root = element('section','alt2-home-dashboard'); root.setAttribute('translate','no'); root.dataset.actor=dataModel.actor.id; root.dataset.role=dataModel.context.role;
  if(mobile) {
    const title=container.querySelector('.mo-section-title h2');
    if (title && title.textContent!==dataModel.roleLabel) title.textContent=dataModel.roleLabel;
  }
  const grid = element('div',mobile?'mo-legend alt2-home-grid':'stats home-stats oh-stats alt2-home-grid');
  for(const [key,label,rows,percent] of dataModel.cards) {
    const button=element('button','stat alt2-home-card'); button.type='button'; button.dataset.alt2HomeFilter=key;button.dataset.v=key;
    button.append(element('span','k',label),element('b','v',String(rows.length)));
    if(percent!==undefined) button.append(element('small','alt2-home-percent',`Tamamlanma ${percent}`));
    if (key==='late'||key==='blocked'||key==='escalated') button.classList.toggle('alt2-home-alert',rows.length>0);
    grid.append(button);
  }
  const list=element('section','panel alt2-home-results'); list.setAttribute('aria-label','Göstergeye ait görevler');
  root.append(grid,list);
  if (mobile) {
    const old=container.querySelector('.mo-overview');
    if(old) { old.replaceWith(root); container.querySelector('.mo-today-title')?.remove(); container.querySelector('.mo-task-list')?.remove(); }
    else if(dashboard?.isConnected) dashboard.replaceWith(root);
    else container.append(root);
  } else {
    const old=container.querySelector('.oh-stats');
    if (dashboard?.isConnected && container.contains(dashboard)) dashboard.replaceWith(root);
    else if(old) {old.replaceWith(root);container.querySelector('.oh-panels')?.remove();container.querySelector('.oh-footer')?.remove();}
    else container.append(root);
  }
  dashboard=root; renderedSignature=signature;
  root.addEventListener('click',event=>{const button=event.target.closest('[data-alt2-home-filter]');if(button)populateList(root,dataModel,button.dataset.alt2HomeFilter,true);});
  populateList(root,dataModel,selected);
}
// The native desktop persona switch normally opens Members. Keep the home dashboard in view when switching from it.
document.addEventListener('change', event => {
  if (event.target.matches('[data-in="demoPersona"]') && location.hash === '#home') {
    queueMicrotask(() => { if (location.hash !== '#home') location.hash = 'home'; });
  }
}, true);
if(app){
  new MutationObserver(renderHome).observe(app,{childList:true,subtree:true});
  setInterval(renderHome,60000);
  renderHome();
}
