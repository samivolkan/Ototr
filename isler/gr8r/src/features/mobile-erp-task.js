import {D,S,proj,canWriteTask,commentsOf} from '../core/store.js';
import {esc,relDate} from '../core/utils.js';
import {ic} from '../core/icons.js';
import {av,fmtComment} from '../ui/helpers.js';
import {taskStage} from './operations-context.mjs';
import {mobileBrandBar,mobileProgress,stageName,personName,plain} from './mobile-shared.js';
import {erpTaskState,erpTaskPanel,erpTaskFooter} from './erp-task-flow.js';
import {audienceHtml} from './task-audience.js';
import {mayReadAttachment} from './local-uploads.js';
function fileReference(file){
 try{const url=new URL(file.url||file.href);if(!['https:','http:'].includes(url.protocol))return '';return `<a class="mo-file" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${ic('paperclip',18)}${esc(file.name||'Dosya bağlantısı')}${ic('external-link',16)}</a>`;}catch{return '';}
}
export function mobileErpTaskDrawer(t){
 const state=erpTaskState(t),stage=taskStage(t),write=canWriteTask(t),done=t.subtasks.filter(s=>s.done).length;
 const files=mayReadAttachment(D(),t,D().me)?(t.attachments||[]).map(fileReference).filter(Boolean):[];
 return `<aside class="drawer mo-drawer" data-live-erp-task="${esc(t.id)}" role="dialog" aria-modal="true" aria-labelledby="mobile-detail-heading" tabindex="-1">
 <header class="mo-header">${mobileBrandBar({close:true})}<div class="mo-screen-heading"><h1 id="mobile-detail-heading">Görev detayı</h1>${write?`<button class="mo-icon" data-a="ctxBtn" data-ctx="task" data-id="${esc(t.id)}" aria-label="Görev işlemleri">${ic('ellipsis',23)}</button>`:''}</div></header>
 <div class="mo-detail-body" data-keep="mo-detail:${esc(t.id)}"><div class="mo-detail-meta"><span>${esc(t.key)} / ${esc(proj(t.project)?.name||'')}</span><span class="mo-status ${stage}"><i class="mo-dot ${stage}"></i>${stageName(t)}</span></div>
 <h2 class="mo-task-title">${esc(t.title)}</h2><p class="mo-description">${esc(plain(t.desc)||'Görevin beklenen sonucunu ve kontrol adımlarını inceleyin.')}</p>
 <dl class="mo-info"><div><dt>${ic('user-round',21)}Sorumlu</dt><dd><button class="mo-person-link" data-a="employeeCard" data-id="${esc(t.assignee||'')}">${av(t.assignee,'sm',false)}${esc(personName(t.assignee))}</button>${write&&stage!=='closed'&&!state.managed?`<button class="mo-filter mo-inline-assignee" data-a="pop" data-pop="assignee" data-id="${esc(t.id)}" aria-label="Görev sorumlusunu değiştir">${ic('pencil',17)}</button>`:''}</dd></div><div><dt>${ic('calendar',21)}Son tarih</dt><dd>${t.due?esc(relDate(t.due))+(t.dueTime?', '+esc(t.dueTime):''):'Belirtilmedi'}</dd></div><div><dt>${ic('signal',21)}Öncelik</dt><dd>${({urgent:'Acil',high:'Yüksek',medium:'Orta',low:'Düşük',none:'Belirtilmedi'})[t.priority]||'Belirtilmedi'}</dd></div></dl>
 <section class="mo-checklist"><div class="mo-section-title"><h3>Alt görevler</h3><span>${done}/${t.subtasks.length}</span></div>${mobileProgress(t.subtasks.length?Math.round(done/t.subtasks.length*100):0)}${t.subtasks.map(s=>`<label class="mo-checkrow"><input type="checkbox" data-a="toggleSub" data-id="${esc(t.id)}" data-sid="${esc(s.id)}" ${s.done?'checked':''} ${!write||stage==='closed'?'disabled':''}>${esc(s.title)}</label>`).join('')}${write&&stage!=='closed'?`<form class="mo-sub-form" data-submit="mobileAddSub" data-id="${esc(t.id)}"><input class="input" name="title" placeholder="Alt görev ekle" aria-label="Alt görev başlığı" required maxlength="500"><button class="mo-filter" type="submit" aria-label="Alt görev ekle">${ic('plus',21)}</button></form>`:''}</section>
 ${erpTaskPanel(t,{mobile:true})}
 <details class="mo-advanced" ${S.ui.audienceTask===t.id?'open':''}><summary>Katılımcılar ve gözlemciler · ${(t.participants||[]).length+(t.observers||[]).length}</summary><div class="task-audience-grid">${audienceHtml(t,'participants','Katılımcılar','users')}${audienceHtml(t,'observers','Gözlemciler','eye')}</div></details>
 ${files.length?`<section class="mo-files"><h3>Dosya bağlantıları</h3>${files.join('')}</section>`:''}
 <details class="mo-advanced" ${S.ui.mobileComments===t.id?'open':''}><summary>Görev sohbeti · ${commentsOf(t.id).length}</summary><div class="mo-comments">${commentsOf(t.id).map(c=>`<article><b>${esc(personName(c.by))}</b><p>${fmtComment(c.text)}</p></article>`).join('')||'<p class="mo-caption">Henüz yorum yok.</p>'}${write?`<textarea class="textarea" id="d-cmt" data-in="draft" data-id="${esc(t.id)}" rows="2" placeholder="Yorum yazın">${esc(S.ui.drafts[t.id]||'')}</textarea><button class="mo-button mo-secondary" data-a="postComment" data-id="${esc(t.id)}">Yorumu gönder</button>`:''}</div></details>
 <p class="mo-caption">${state.managed?'Yönetilen iş akışı kaydı.':state.ready?'Ortak ERP kaydı · Değişiklikler masaüstünde de görünür.':'Sunucu kaydı doğrulanıyor.'}</p></div>${erpTaskFooter(t)}</aside>`;
}
