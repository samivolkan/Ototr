import {D,S,task} from '../core/store.js';
import {A,IN,KEY} from '../actions/actions.js';
import {uid} from '../core/utils.js';
import {render,go} from '../shell/render.js';
import {taskKind,canReview} from './task-lifecycle.mjs';
import {isMobileWorkspace,applyMobileMode,mobileQuery} from './mobile-mode.js';
import {mobileDate} from './mobile-shared.js';
// Reuse the existing encrypted draft writer for changes made by mobile controls.
const cacheForm=()=>IN.form({dataset:{f:'title'},value:S.ui.form.title});
export function registerMobileWorkspace(){
 const oldNew=A.newTask;A.newTask=el=>{if(isMobileWorkspace()){S.ui.mobileWizardStep=1;S.ui.mobileWizardError='';}oldNew(el);if(isMobileWorkspace()&&S.ui.modals.at(-1)?.type==='task'&&S.ui.form)Object.assign(S.ui.form,{reviewerId:'',participants:[],observers:[],more:false});};
 A.mobileMenu=()=>{S.ui.mobileSheet='menu';render();};A.mobileFilter=()=>{S.ui.mobileSheet='filters';render();};A.mobileCloseSheet=()=>{S.ui.mobileSheet='';render();};A.mobileNavigate=el=>{S.ui.mobileSheet='';S.ui.drawer=null;go(el.dataset.r);};
 A.mobileCommand=()=>{S.ui.mobileSheet='';A.openTaskCommand();};
 A.mobileBack=()=>go(S.ui.route==='project'?'projects':'home');
 A.mobileNotifications=()=>{S.ui.drawer=null;go('notifications');};A.mobileProfile=()=>A.employeeCard({dataset:{id:D().me}});
 A.mobileStage=el=>{S.ui.mobileFilters={stage:el.dataset.v};S.ui.mobileFolds={};go('tasks');};
 A.mobileView=el=>{if(['calendar','timeline'].includes(el.dataset.v)){go(el.dataset.v);return;}S.ui.mobileTaskView=el.dataset.v;render();};
 A.mobileFold=el=>{S.ui.mobileFolds ||= {};S.ui.mobileFolds[el.dataset.v]=!(S.ui.mobileFolds[el.dataset.v]??el.dataset.v==='closed');render();};
 IN.mobileSearch=el=>{S.ui.mobileSearch=el.value;render();};IN.mobileProjectSearch=el=>{S.ui.mobileProjectSearch=el.value;render();};
 IN.mobileDisplayDate=el=>{el.closest('.mo-date-control').querySelector('.mo-date-text').textContent=mobileDate(el.value);};
 IN.mobileDue=el=>{IN.form(el);el.closest('.mo-date-control').querySelector('.mo-date-text').textContent=mobileDate(el.value);};
 A.mobileApplyFilters=form=>{S.ui.mobileFilters=Object.fromEntries(new FormData(form));S.ui.mobileSheet='';S.ui.mobileFolds={};render();};A.mobileClearFilters=()=>{S.ui.mobileFilters={};S.ui.mobileSheet='';render();};
 A.mobileProjectFilter=el=>{S.ui.mobileProjectTab=el.dataset.v;render();};A.mobileProjectDetailTab=el=>{S.ui.mobileProjectDetailTab=el.dataset.v;render();};A.mobileProjectNewTask=el=>A.newTask({dataset:{project:el.dataset.id}});
 A.mobileComments=el=>{S.ui.mobileComments=el.dataset.id;render();queueMicrotask(()=>document.querySelector('.mo-comments')?.scrollIntoView({block:'center',behavior:'smooth'}));};
 A.mobileOpenFlow=el=>{S.ui.drawer=null;A.flowSelect(el);};
 A.mobileAddSub=form=>{const input=form.elements.title;input.dataset.id=form.dataset.id;KEY.addSub(input);};
 IN.mobileAudience=el=>{const values=S.ui.form[el.dataset.kind]||[];S.ui.form[el.dataset.kind]=el.checked?[...new Set([...values,el.value])]:values.filter(x=>x!==el.value);cacheForm();};
 IN.mobileAssignee=el=>{S.ui.form.assignee=el.value;if(S.ui.form.reviewerId===el.value)S.ui.form.reviewerId='';for(const kind of ['participants','observers'])S.ui.form[kind]=S.ui.form[kind].filter(id=>id!==el.value);cacheForm();render();};
 IN.mobileChecklist=el=>{const old=S.ui.form.subtasks;S.ui.form.subtasks=el.value.split('\n').map(t=>t.trim()).filter(Boolean).slice(0,100).map(title=>old.find(s=>s.title===title)||{id:uid('sub'),title,done:false});cacheForm();};
 A.mobileWizardBack=()=>{S.ui.mobileWizardStep=Math.max(1,(S.ui.mobileWizardStep||1)-1);S.ui.mobileWizardError='';render();};
 A.mobileWizard=async()=>{const f=S.ui.form,step=S.ui.mobileWizardStep||1;S.ui.mobileWizardError='';if(!f.title.trim()){S.ui.mobileWizardError='Görev başlığını yazın.';S.ui.mobileWizardStep=1;render();return;}
  if(step===2||step===3){const probe={project:f.project,assignee:f.assignee};if(['finance','hr','legal'].includes(taskKind(D(),probe))&&!canReview(D(),probe,f.reviewerId)){S.ui.mobileWizardError='Bağımsız ve yetkili bir yönetici seçin.';S.ui.mobileWizardStep=2;render();return;}}
  if(step<3){cacheForm();S.ui.mobileWizardStep=step+1;render();return;}await A.submitTask();};
 mobileQuery().addEventListener('change',()=>{applyMobileMode();render();});
 document.addEventListener('keydown',event=>{
  if(!isMobileWorkspace()||event.defaultPrevented)return;
  const box=S.ui.mobileSheet?document.querySelector('.mo-sheet'):!S.ui.modals.length&&!S.ui.pop&&!S.ui.palette?document.querySelector('.mo-drawer'):null;
  if(!box)return;
  if(event.key==='Escape'&&S.ui.mobileSheet){event.preventDefault();A.mobileCloseSheet();}
  if(event.key==='Tab'){
   const nodes=[...box.querySelectorAll('button,input,select,textarea,a[href]')].filter(n=>!n.disabled&&n.offsetParent!==null);
   if(!nodes.length)return;
   const index=nodes.indexOf(document.activeElement);
   if(event.shiftKey&&index<=0){event.preventDefault();nodes.at(-1).focus();}
   else if(!event.shiftKey&&(index===-1||index===nodes.length-1)){event.preventDefault();nodes[0].focus();}
  }
 });
 // Close an inaccessible stale task when switching demo users through the menu.
 const persona=IN.demoPersona;IN.demoPersona=el=>{S.ui.mobileSheet='';S.ui.mobileComments=null;S.ui.mobileFilters={};S.ui.mobileSearch='';S.ui.mobileFolds={};S.ui.mobileProjectSearch='';persona(el);if(isMobileWorkspace())go('home');};
}
export function mobileAfterRender(){
 if(!isMobileWorkspace())return;
 if(S.ui.drawer&&!task(S.ui.drawer))S.ui.drawer=null;
 const root=document.querySelector('.mo-workspace');
 if(root){root.inert=!!document.querySelector('#layer .drawer,#layer .modal,#layer .palette');for(const node of root.querySelectorAll(':scope>.mo-header,:scope>.mo-content,:scope>.mo-nav'))node.inert=!!S.ui.mobileSheet;}
 queueMicrotask(()=>{
  const box=S.ui.mobileSheet?document.querySelector('.mo-sheet'):!S.ui.modals.length&&!S.ui.pop&&!S.ui.palette?document.querySelector('.mo-drawer'):null;
  if(box&&!box.contains(document.activeElement))box.querySelector('button')?.focus({preventScroll:true});
 });
}
