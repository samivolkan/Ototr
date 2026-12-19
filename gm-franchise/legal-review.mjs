import {browserRuntimeConfig, createFranchiseLiveClient} from './franchise-live-client.mjs';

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
const labels = {pending:'Bekliyor',comment:'Yorumlu',changes:'Revizyon',accepted:'Kabul'};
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
    r.status===403?'Bu hesap için hukuk inceleme yetkisi tanımlanmamış.':data?.message||'İşlem tamamlanamadı.');
  return data;
}
function latest(id){
  return (snapshot?.reviews||[]).filter(r=>r.clause_id===id && r.reviewer===snapshot.user_id).at(-1);
}
async function load(){
  snapshot=await request('/rest/v1/rpc/franchise_legal_review_load');
  if(!snapshot.version)throw new Error('İnceleme sürümü henüz yayımlanmamış.');
  $('login').hidden=true; $('workspace').hidden=false;
  $('version').textContent=snapshot.version.title+' · '+snapshot.version.version;
  render();
}
function render(){
  const list=snapshot.version.clauses, accepted=list.filter(c=>latest(c.id)?.decision==='accepted').length;
  $('progress').textContent=snapshot.role==='viewer'?'Yönetici görünümü · Tüm inceleme kayıtları':accepted+' / '+list.length+' maddeyi kendi hesabınızla kabul ettiniz.';
  const query=$('search').value.toLocaleLowerCase('tr'), filter=$('filter').value;
  const root=$('clauses'); root.replaceChildren();
  for(const c of list){
    const saved=latest(c.id), state=saved?.decision||'pending';
    if(filter!=='all'&&state!==filter)continue;
    if(!(c.id+' '+c.title+' '+c.body).toLocaleLowerCase('tr').includes(query))continue;
    const card=element('article',undefined,'clause');
    card.append(element('h2',c.id+'. '+c.title),element('p',labels[state]+(saved?' · '+new Date(saved.created_at).toLocaleString('tr-TR'):''),'state '+state));
    const body=element('div',c.body,'body'); card.append(body);
    const suggestion=element('div',undefined,'suggestion');
    suggestion.append(element('strong','YZ önerisi'),element('p',c.rationale)); card.append(suggestion);
    if(snapshot.role==='viewer'){
      const history=(snapshot.reviews||[]).filter(r=>r.clause_id===c.id);
      const details=element('details');details.append(element('summary','İnceleme geçmişi ('+history.length+')'));
      history.forEach(r=>details.append(element('p',r.reviewer+' · '+labels[r.decision]+' · '+new Date(r.created_at).toLocaleString('tr-TR')+' · '+r.note)));
      card.append(details);root.append(card);continue;
    }
    const choice=element('select'); choice.setAttribute('aria-label','Madde önerisi');
    const blank=element('option','Seçim yapın'); blank.value=''; choice.append(blank);
    c.options.forEach((o,i)=>{const opt=element('option',o);opt.value=String(i);choice.append(opt);});
    choice.value=saved?.choice!=null?String(saved.choice):'';
    const cl=element('label','Seçenek'); cl.append(choice);card.append(cl);
    const note=element('textarea'); note.maxLength=5000;note.value=saved?.note||'';
    const nl=element('label','Avukat notu / önerilen metin');nl.append(note);card.append(nl);
    const confirm=element('input');confirm.type='checkbox';confirm.style.width='auto';
    const al=element('label');al.append(confirm,document.createTextNode(' Bu sürümdeki maddeyi inceleyip kabul ediyorum.'));card.append(al);
    const actions=element('div',undefined,'actions');
    for(const [decision,label] of [['comment','Yorum kaydet'],['changes','Revizyon iste'],['accepted','Maddeyi kabul et']]){
      const btn=element('button',label,decision==='accepted'?'':'secondary');btn.type='button';
      btn.addEventListener('click',async()=>{
        if(decision==='accepted'&&(!confirm.checked||choice.value!=='0')){message('Kabul için ilk öneriyi seçin ve inceleme onayını işaretleyin.');return;}
        if(decision!=='accepted'&&!note.value.trim()){message('Yorum veya revizyon gerekçesi yazın.');note.focus();return;}
        btn.disabled=true;
        try{
          await request('/rest/v1/rpc/franchise_legal_review_save',{p_version:snapshot.id,p_clause:c.id,
            p_decision:decision,p_choice:choice.value===''?null:Number(choice.value),
            p_note:note.value.trim(),p_expected:saved?.id||null});
          await load();message('İnceleme sunucuya kaydedildi.');
        }catch(e){message(e.message);}finally{btn.disabled=false;}
      });actions.append(btn);
    }
    card.append(actions);
    if(snapshot.role==='admin'){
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
