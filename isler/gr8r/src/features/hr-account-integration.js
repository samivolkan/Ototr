import {A} from '../actions/actions.js';
import {D,S} from '../core/store.js';
import {render} from '../shell/render.js';
import {refreshWorkspace} from '../erp-bridge.js';
import {refreshOrganization} from '../pages/organization.js';
import {hrAccountLink,listenPersonnelChanges} from '../../../../gm-ik2/task-connection.mjs';
export function registerHrAccountIntegration(){
 if(new URLSearchParams(location.search).has('demo'))return;
 A.hrAccounts=el=>{
  const href=hrAccountLink(location.href,{intent:el?.dataset?.intent||'list',id:el?.dataset?.id,organization:el?.dataset?.organization==='true'});
  S.ui.pop=null;S.ui.mobileSheet='';render();window.open(href,'_blank','noopener,noreferrer');
 };
 A.hrAccountMember=el=>A.hrAccounts({dataset:{id:el.dataset.id,intent:'update'}});
 let timer;
 const changed=()=>{
  clearTimeout(timer);timer=setTimeout(()=>{
   if(!D().me||S.ui.contextReloading)return;
   void refreshWorkspace();void refreshOrganization({force:true});
  },120);
 };
 listenPersonnelChanges(changed);
 window.addEventListener('focus',changed);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)changed();});
}
