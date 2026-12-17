import {D,mem,proj,visibleNotifications} from '../core/store.js';
import {esc,relDate} from '../core/utils.js';
import {ic} from '../core/icons.js';
import {av} from '../ui/helpers.js';
import {taskStage,STAGE_LABELS,validDate} from './operations-context.mjs';
import {currentOperations} from './operations-state.js';
export const mobileAsset=name=>'./mobile/'+name;
export const plain=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
export const personName=id=>mem(id)?.name||'Atanmamış';
export const stageName=t=>STAGE_LABELS[taskStage(t)];
export const mobileDate=value=>validDate(value)?new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long',year:'numeric'}).format(new Date(value+'T12:00:00+03:00')):'gg.aa.yyyy';
export const mobileOptions=(rows,selected='')=>rows.map(([id,label])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(label)}</option>`).join('');
export const scopeLabel=()=>({mine:'İlişkili işlerim',unit:'Birimim ve atamalarım',authorized:'Yetkili tüm işler'})[currentOperations().scope];
export const mobilePercent=n=>n===null?'—':'%'+n;
export const mobileProgress=n=>`<progress class="mo-progress" value="${n??0}" max="100" aria-label="${n===null?'Henüz ölçülebilir görev yok':'Tamamlanma oranı yüzde '+n}"></progress>`;
export const mobileEmpty=message=>`<div class="mo-empty">${ic('list-checks',28)}<p>${message}</p></div>`;
export function mobileBrandBar({back=false,close=false}={}){
 const count=visibleNotifications().filter(n=>!n.read).length;
 return `<div class="mo-brandbar"><button class="mo-icon" data-a="${close?'closeDrawer':back?'mobileBack':'mobileMenu'}" aria-label="${close?'Görevi kapat':back?'Geri':'Menüyü aç'}">${ic(back||close?'arrow-left':'menu',24)}</button><button class="mo-brand" data-a="mobileNavigate" data-r="home" aria-label="OtoTR ana sayfa"><img src="${mobileAsset('brand-logo.svg')}" width="145" height="44" alt="OtoTR Ekspertiz"></button><span class="mo-spacer"></span><button class="mo-icon" data-a="mobileNotifications" aria-label="Bildirimler, ${count} okunmamış">${ic('bell',23)}${count?'<i class="mo-notice-dot"></i>':''}</button><button class="mo-profile" data-a="mobileProfile" aria-label="Profilim">${av(D().me,'md',false)}</button></div><img class="mo-ribbon" src="${mobileAsset('ribbon.svg')}" alt="" aria-hidden="true">`;
}
export function mobileTaskRow(t,{home=false}={}){
 return `<article class="mo-task" data-mobile-task="${esc(t.id)}"><button class="mo-task-circle ${taskStage(t)==='closed'?'is-done':''}" data-a="openTask" data-id="${esc(t.id)}" aria-label="${esc(t.title)} görevini aç">${ic(taskStage(t)==='closed'?'circle-check':'circle',23)}</button><button class="mo-task-main" data-a="openTask" data-id="${esc(t.id)}"><strong>${esc(t.title)}</strong><small>${esc(proj(t.project)?.name?.replace(' · Demo','')||'Proje yok')}${!home?' · '+(t.due?esc(relDate(t.due)):'Tarih yok'):''}</small></button>${home?`<span class="mo-time">${t.dueTime?esc(t.dueTime):t.due?esc(relDate(t.due)):'—'}</span>`:`<button class="mo-task-person" data-a="employeeCard" data-id="${esc(t.assignee||'')}" aria-label="${esc(personName(t.assignee))} kişi kartı">${av(t.assignee,'sm',false)}</button>`}</article>`;
}
