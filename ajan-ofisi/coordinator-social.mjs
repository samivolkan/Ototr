import {socialRequest} from './social-review-api.mjs';
import {socialQueue} from './social-queue-model.mjs';
let busy=false,checked=0,rows=[],last='';
function emit(){const known=checked>0&&Date.now()-checked<=90000;const snapshot={known,checked:known?checked:0,rows:known?rows:[]};const stamp=JSON.stringify(snapshot);if(stamp!==last){last=stamp;window.dispatchEvent(new CustomEvent('office-social-queue-updated',{detail:snapshot}));}}
async function refresh(){if(busy)return;busy=true;try{const data=await socialRequest('read');rows=socialQueue(data.posts);checked=Date.now();}catch{rows=[];checked=0;}finally{busy=false;emit();}}
const dialog=document.createElement('dialog');dialog.className='coordinator-social';dialog.setAttribute('aria-label','SEO-03 içerik inceleme');dialog.innerHTML='<header><strong>SEO-03 · İçerik inceleme ve kalıcı onay</strong><button data-close>İncelemeyi kapat</button></header><iframe title="Sosyal medya onay masası"></iframe>';
document.body.append(dialog);const style=document.createElement('style');style.textContent='.coordinator-social{width: min(1200px,96vw);height:90dvh;padding:0;border:1px solid #cbd5e1;border-radius:12px;box-sizing:border-box}.coordinator-social::backdrop{background:#0f172ab3}.coordinator-social header{display:flex;justify-content:space-between;gap:12px;padding:12px;font:14px Arial}.coordinator-social button{padding:8px}.coordinator-social iframe{width:100%;height:calc(100% - 65px);border:0}';document.head.append(style);
function open(id=''){dialog.querySelector('iframe').src='social-review.html?embedded=1'+(id?'&post='+encodeURIComponent(id):'');if(!dialog.open)dialog.showModal();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-coordinator-social]');if(b)open(b.dataset.coordinatorSocial);});
window.addEventListener('office-open-social',e=>open(e.detail.id));
dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{dialog.querySelector('iframe').removeAttribute('src');void refresh();});
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===dialog.querySelector('iframe').contentWindow&&e.data?.type==='social-review-saved')void refresh();});
window.addEventListener('office-refresh-handoffs',()=>void refresh());window.addEventListener('focus',()=>void refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
setInterval(()=>{emit();if(!document.hidden)void refresh();},30000);setInterval(emit,5000);void refresh();
