import {browserRuntimeConfig, createFranchiseLiveClient} from './franchise-live-client.mjs';
import {buildLegalOutline} from './legal-outline.mjs';
import {legalReviewActions} from './legal-review-actions.mjs?v=3';
import {splitLegalParts} from './legal-parts.mjs?v=24';

const $ = id => document.getElementById(id);
const config = browserRuntimeConfig();
const franchiseLiveClient=createFranchiseLiveClient({getSession:async()=>{
  // The ERP may hold its session in its auth provider rather than localStorage.
  for(const host of [window.parent,window]){
    try{
      if(host.location.origin!==location.origin||typeof host.OTOTRGetERPAuthSession!=='function')continue;
      const session=await host.OTOTRGetERPAuthSession();
      if(session?.access_token)return session;
    }catch{}
  }
  return null;
}});
let token = null, snapshot = null;
let proposals=[];
const drafts = new Map();
let activeClause = null;
const labels = {pending:'Bekliyor',comment:'Yorumlu',changes:'Revizyon',accepted:'Hukuki kabul',suggested:'YZ önerisi kaydedildi',commercial_accepted:'Ticari onay',manager_accepted:'Yönetici onayı'};
function message(s=''){ $('message').textContent=s; }
function element(tag, text, cls){
  const e=document.createElement(tag); if(text!==undefined)e.textContent=text;
  if(cls)e.className=cls; return e;
}
async function request(path, body, bearer=token){
  const session=await franchiseLiveClient.getSession();
  bearer=session?.access_token;
  if(!bearer)throw new Error('ERP oturumu doğrulanamadı. ERP ekranından yeniden deneyin.');
  token=bearer;
  const r=await fetch(config.url+path,{method:'POST',headers:{apikey:config.key,
    ...(bearer?{Authorization:'Bearer '+bearer}:{}),'Content-Type':'application/json'},
    body:JSON.stringify(body||{})});
  const data=await r.json().catch(()=>null);
  if(!r.ok) throw new Error(r.status===401?'Oturum geçersiz. Yeniden giriş yapın.':
    r.status===403?'Bu işlem için inceleme yetkisi yok.':data?.error||data?.message||'İşlem tamamlanamadı.');
  return data;
}
function latest(id){
  return (snapshot?.reviews||[]).filter(r=>r.clause_id===id && r.reviewer===snapshot.user_id).at(-1);
}
async function load(){
  snapshot=await request('/rest/v1/rpc/franchise_legal_review_load');
  if(!snapshot.version)throw new Error('İnceleme sürümü henüz yayımlanmamış.');
  proposals=await request('/rest/v1/rpc/franchise_legal_ai_list');
  $('login').hidden=true; $('workspace').hidden=false;
  $('version').textContent=snapshot.version.title+' · '+snapshot.version.version;
  renderReviewNotes();
  renderOutline();
  render();
}
function renderPart(part,clauseId){
  const section=element('section',undefined,'legal-part');
  const original=element('p',part.text,'body');
  const previous=element('details');previous.append(element('summary','Önceki metin'),element('p',part.text,'body'));
  section.append(element('h3',part.id),original,previous);
  const panel=element('div',undefined,'part-proposals');
  const generate=element('button','Bu bölüm için YZ önerisi','secondary');generate.type='button';
  const status=element('p','', 'state');status.setAttribute('role','status');
  function show(){
    panel.replaceChildren();
    const accepted=proposals.some(x=>x.clause_id===String(clauseId)&&x.part_id===part.id&&x.accepted);
    original.hidden=accepted;previous.hidden=!accepted;
    for(const p of proposals.filter(x=>x.clause_id===String(clauseId)&&x.part_id===part.id)){
      const box=element('div',undefined,'suggestion');
      box.append(element('strong',p.accepted?'Kabul ettiğiniz taslak':'YZ önerisi'),element('p',p.text,'body'));
      if(!p.accepted){
        const label=element('label');const check=element('input');check.type='checkbox';check.style.width='auto';
        label.append(check,document.createTextNode(' Bu öneriyi inceleyip taslak olarak kabul ediyorum.'));
        const accept=element('button','Öneriyi kabul et');accept.type='button';
        accept.addEventListener('click',async()=>{
          if(!check.checked){status.textContent='Önce kabul kutusunu işaretleyin.';return;}
          accept.disabled=true;
          try{await request('/rest/v1/rpc/franchise_legal_ai_accept',{p_proposal:p.id,p_confirm:true});
            proposals.filter(x=>x.clause_id===p.clause_id&&x.part_id===p.part_id).forEach(x=>x.accepted=x.id===p.id);
            show();status.textContent='Kabul edilen taslak kaydedildi.';
          }catch(e){status.textContent=e.message;accept.disabled=false;}
        });box.append(label,accept);
      }
      panel.append(box);
    }
  }
  generate.addEventListener('click',async()=>{
    generate.disabled=true;status.textContent='YZ önerisi hazırlanıyor…';
    try{const p=await request('/functions/v1/franchise-legal-ai',{clause:String(clauseId),part:part.id});
      proposals.push(p);show();status.textContent='Öneri hazır; kabul etmeden önce inceleyin.';
    }catch(e){status.textContent=e.message;}finally{generate.disabled=false;}
  });
  show();if(snapshot.role!=='viewer')section.append(generate);section.append(status,panel);return section;
}
function setActiveClause(id){
  activeClause=id;
  $('outline-links').querySelectorAll('a').forEach(a=>{
    if(a.dataset.clause===id)a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  });
}
function goToClause(id){
  let card=document.getElementById('clause-'+id);
  if(!card){
    $('search').value='';$('filter').value='all';render();
    card=document.getElementById('clause-'+id);
  }
  if(!card)return;
  setActiveClause(id);
  if(matchMedia('(max-width:760px)').matches)$('outline-menu').open=false;
  card.scrollIntoView({behavior:'smooth',block:'start'});
  card.querySelector('h2')?.focus({preventScroll:true});
}
let scrollPending=false;
window.addEventListener('scroll',()=>{
  if(scrollPending)return;
  scrollPending=true;
  requestAnimationFrame(()=>{
    scrollPending=false;
    const cards=[...$('clauses').querySelectorAll('.clause')];
    if(!cards.length)return;
    const passed=cards.filter(c=>c.getBoundingClientRect().top<=24);
    const current=(passed.at(-1)||cards[0]).id.slice('clause-'.length);
    if(current!==activeClause)setActiveClause(current);
  });
},{passive:true});
if(matchMedia('(max-width:760px)').matches)$('outline-menu').open=false;
function renderOutline(){
  const root=$('outline-links');root.replaceChildren();
  for(const [index,group] of buildLegalOutline(snapshot.version.clauses).entries()){
    const section=element('details',undefined,'outline-group');section.open=index===0;
    section.append(element('summary',group.title));
    for(const c of group.items){
      const id=String(c.id),a=element('a',c.id+'. '+c.title);
      a.href='#clause-'+encodeURIComponent(id);a.dataset.clause=id;
      a.addEventListener('click',e=>{e.preventDefault();goToClause(id);});section.append(a);
    }
    root.append(section);
  }
  if(activeClause)setActiveClause(activeClause);
}
function renderReviewNotes(){
  let box=$('review-notes');
  if(!box){box=element('details',undefined,'suggestion');box.id='review-notes';
    $('workspace').prepend(box);}
  box.replaceChildren(element('summary','İmzadan önce teyit edilecek hususlar'));
  const list=element('ul');
  for(const note of snapshot.version.review_notes||[])list.append(element('li',note));
  box.hidden=!list.children.length;box.append(list);
}
function render(){
  const list=snapshot.version.clauses, accepted=list.filter(c=>latest(c.id)?.decision==='accepted').length;
  $('progress').textContent=snapshot.role==='manager'?'Yönetici görünümü · Tüm inceleme kayıtları':accepted+' / '+list.length+' maddeyi kendi hesabınızla kabul ettiniz.';
  const query=$('search').value.toLocaleLowerCase('tr'), filter=$('filter').value;
  const root=$('clauses'); root.replaceChildren();
  for(const c of list){
    const saved=latest(c.id), state=saved?.decision||'pending';
    if(filter!=='all'&&state!==filter)continue;
    if(!(c.id+' '+c.title+' '+c.body).toLocaleLowerCase('tr').includes(query))continue;
    const card=element('article',undefined,'clause');
    card.id='clause-'+c.id;
    card.append(element('h2',c.id+'. '+c.title),element('p',labels[state]+(saved?' · '+new Date(saved.created_at).toLocaleString('tr-TR'):''),'state '+state));
    card.querySelector('h2').tabIndex=-1;
    for(const part of splitLegalParts(c.id,c.body))card.append(renderPart(part,c.id));
    const suggestion=element('div',undefined,'suggestion');
    suggestion.append(element('strong','Ön inceleme notu'),element('p',c.rationale)); card.append(suggestion);
    if(snapshot.role==='viewer'){
      const history=(snapshot.reviews||[]).filter(r=>r.clause_id===c.id);
      const details=element('details');details.append(element('summary','İnceleme geçmişi ('+history.length+')'));
      history.forEach(r=>details.append(element('p',r.reviewer+' · '+labels[r.decision]+' · '+new Date(r.created_at).toLocaleString('tr-TR')+' · '+r.note)));
      card.append(details);root.append(card);continue;
    }
    const draft=drafts.get(String(c.id));
    const actions=element('div',undefined,'actions');
    const editor=element('div',undefined,'review-editor');
    let mode=draft?.mode||null;
    const note=element('textarea');note.maxLength=5000;note.value=draft?.note||'';
    const noteLabel=element('label');noteLabel.append(element('span','Not / talep'),note);
    const confirm=element('input');confirm.type='checkbox';confirm.style.width='auto';
    const confirmLabel=element('label');confirmLabel.append(confirm,document.createTextNode(' Bu sürümdeki maddeyi inceleyip onaylıyorum.'));
    const save=element('button','Kaydet');save.type='button';
    const cancel=element('button','Vazgeç','secondary');cancel.type='button';
    const editorActions=element('div',undefined,'actions');editorActions.append(save,cancel);
    editor.append(noteLabel,confirmLabel,element('small','Onay sözleşme imzası değildir.'),editorActions);
    function updateEditor(){
      editor.hidden=!mode;noteLabel.hidden=['accepted','commercial_accepted','manager_accepted'].includes(mode);
      confirmLabel.hidden=!['accepted','commercial_accepted','manager_accepted'].includes(mode);
      confirmLabel.lastChild.textContent=mode==='manager_accepted'?' Bu maddeyi yönetici olarak onaylıyorum.':mode==='commercial_accepted'?' Bu maddeyi ticari açıdan onaylıyorum.':' Bu maddeyi ve ilk öneriyi inceleyip onaylıyorum.';
      save.textContent=mode==='suggested'?'Öneriyi revizyon kaydı olarak kaydet':'Kaydet';
    }
    function remember(){drafts.set(String(c.id),{mode,note:note.value});}
    note.addEventListener('input',remember);
    for(const [decision,label] of legalReviewActions(snapshot.role)){
      const btn=element('button',label,decision==='changes'?'secondary':'');btn.type='button';
      btn.addEventListener('click',()=>{
        if(mode!==decision){note.value=decision==='suggested'?(c.options[0]||''):'';confirm.checked=false;}
        mode=decision;remember();updateEditor();
        if(!noteLabel.hidden)note.focus();else confirm.focus();
      });actions.append(btn);
    }
    save.addEventListener('click',async()=>{
      if(!mode)return;
      if(['accepted','commercial_accepted','manager_accepted'].includes(mode)&&!confirm.checked){message('Onay kutusunu işaretleyin.');return;}
      if((mode==='suggested'||mode==='changes')&&!note.value.trim()){message('Öneri veya talep metnini yazın.');note.focus();return;}
      save.disabled=true;
        try{
          await request('/rest/v1/rpc/franchise_legal_review_save',{p_version:snapshot.id,p_clause:c.id,
            p_decision:mode,p_choice:(mode==='suggested'||mode==='accepted')?0:null,
            p_note:noteLabel.hidden?'':note.value.trim(),p_expected:saved?.id||null});
          drafts.delete(String(c.id));
          await load();message('İnceleme sunucuya kaydedildi.');
        }catch(e){message(e.message);}finally{save.disabled=false;}
    });
    cancel.addEventListener('click',()=>{mode=null;drafts.delete(String(c.id));note.value='';confirm.checked=false;updateEditor();});
    updateEditor();card.append(actions,editor);
    if(snapshot.role==='admin'||snapshot.role==='manager'){
      const history=(snapshot.reviews||[]).filter(r=>r.clause_id===c.id);
      const details=element('details');details.append(element('summary','İnceleme geçmişi ('+history.length+')'));
      history.forEach(r=>details.append(element('p',r.reviewer+' · '+labels[r.decision]+' · '+new Date(r.created_at).toLocaleString('tr-TR')+' · '+r.note)));
      card.append(details);
    }
    root.append(card);
  }
  if(!root.children.length)root.append(element('p','Filtreye uygun madde yok.'));
}
async function useErpSession(){
  $('session-status').textContent='ERP oturumu kontrol ediliyor.';
  $('session-login').hidden=true;
  try{
    let session=await franchiseLiveClient.getSession();
    for(let i=0;!session&&i<20;i++){
      await new Promise(resolve=>setTimeout(resolve,250));
      session=await franchiseLiveClient.getSession();
    }
    token=session?.access_token;
  if(!token)throw new Error('ERP oturumu henüz doğrulanamadı. Oturumu yeniden kontrol edin.');
    await load();message('');
  }catch(e){
    token=null;snapshot=null;$('clauses').replaceChildren();$('workspace').hidden=true;$('login').hidden=false;
    $('session-status').textContent=e.message;$('session-login').hidden=false;
  }
}
$('session-login').addEventListener('click',useErpSession);
$('reload').addEventListener('click',async()=>{
  await useErpSession();
});
window.addEventListener('storage',e=>{
  if(e.key?.includes('supabase-session')||e.key?.endsWith('-auth-token'))useErpSession();
});
window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='ototr-legal-resume')useErpSession();
});
if(new URLSearchParams(location.search).get('embedded')==='1')document.documentElement.classList.add('embedded');
$('search').addEventListener('input',()=>snapshot&&render());
$('filter').addEventListener('change',()=>snapshot&&render());
useErpSession();
