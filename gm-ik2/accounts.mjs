import { project, apikey } from './account-endpoint.mjs';
const byId = id => document.getElementById(id);
const roles = {
  CEO:'CEO', GENERAL_MANAGER:'Genel Müdür', HR:'İK', OPERATIONS:'Operasyon', FINANCE:'Finans',
  FRANCHISE_SALES:'Franchise Satış', CRM_AGENT:'CRM', BRANCH_MANAGER:'Şube Müdürü',
  INSPECTION_TECHNICIAN:'Ekspertiz Teknisyeni', RECEPTION_STAFF:'Resepsiyon'
};
const labels = {create:'ERP hesabı oluştur',update:'Yetki ve erişimi düzenle',invite:'Davet gönder',reset:'Şifre sıfırlama bağlantısı gönder',password:'Şifre belirle'};
const outcomes = {saved:'Kaydedildi',sent:'E-posta isteği kabul edildi',failed:'Başarısız',pending:'Sonuç bekleniyor'};
const form = byId('action-form');
const dialog = byId('decision');
const field = name => form.elements.namedItem(name);
const date = new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'});
let data, selected, running=false;
async function request(action,payload) {
  const session = await window.OTOTRGetERPAuthSession?.();
  if (!session?.access_token) throw Error('Etkin ERP oturumu bulunamadı.');
  const res = await fetch(project+'/functions/v1/hr-account-management',{
    method:'POST',headers:{'Content-Type':'application/json',apikey,Authorization:'Bearer '+session.access_token},
    body:JSON.stringify({action,payload}),signal:AbortSignal.timeout(20000)
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || result.message || 'ERP hesap servisi yanıt vermedi.');
  return result;
}
function element(tag,text) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=text;
  return node;
}
function button(action,user) {
  const node=element('button',labels[action]);
  node.type='button';
  node.addEventListener('click',()=>openAction(action,user));
  return node;
}
const branchName = id => data.branches.find(b=>b.id===id)?.name;
function render() {
  const search=byId('search').value.trim().toLocaleLowerCase('tr-TR');
  const rows=(data?.users??[]).filter(user=>[user.name,user.email,roles[user.role]||user.role]
    .some(value=>value?.toLocaleLowerCase('tr-TR').includes(search)));
  byId('accounts').replaceChildren(...rows.map(user=>{
    const row=element('tr');
    for (const value of [user.name,user.email||'—',roles[user.role]||user.role,branchName(user.branch)||'—',
      !user.active?'Pasif':user.linked?'Etkin · Giriş bağlı':'Etkin · Davet bekliyor']) row.append(element('td',value));
    const actions=element('td');
    const canProvision=user.role!=='CEO'&&(user.role!=='GENERAL_MANAGER'||data.ceo);
    if (data.admin&&user.id!==data.actor&&canProvision) actions.append(button('update',user));
    if (user.active&&user.can_set_password) actions.append(button('password',user));
    if (user.active&&user.email&&user.recoverable) actions.append(button('reset',user));
    if (user.active&&user.email&&!user.linked&&canProvision) actions.append(button('invite',user));
    row.append(actions);
    return row;
  }));
  byId('create').hidden=!data?.admin;
  byId('events').replaceChildren(...(data?.events??[]).map(event=>{
    const {before,after}=event.detail||{};
    const summary=value=>[roles[value.role]||value.role,branchName(value.branch)||'Şube atanmamış',value.active?'Etkin':'Pasif'].join(' · ');
    const change=after?' · '+(before?summary(before)+' → ':'')+summary(after):'';
    return element('li',[date.format(new Date(event.created_at)),event.actor,labels[event.action],event.target,outcomes[event.state]].join(' · ')+change);
  }));
}
function openAction(action,user) {
  if(running||!data) return;
  selected={action,user};
  form.reset();
  byId('error').textContent='';
  byId('action-title').textContent=labels[action];
  byId('target').textContent=user?[user.name,user.email].filter(Boolean).join(' · '):'ERP kaydı açıldıktan sonra davet gönderilebilir.';
  const edit=action==='create'||action==='update';
  byId('fields').hidden=!edit;
  byId('fields').disabled=!edit;
  byId('password-fields').hidden=byId('password-fields').disabled=action!=='password';
  for(const name of ['name','email']) {
    field(name).disabled=action!=='create';
    field(name).required=action==='create';
    field(name).closest('label').hidden=action!=='create';
  }
  field('role').replaceChildren(...Object.entries(roles).filter(([id])=>id!=='CEO'&&(id!=='GENERAL_MANAGER'||data.ceo))
    .map(([id,label])=>new Option(label,id)));
  field('role').value=user?.role||'RECEPTION_STAFF';
  field('branch').replaceChildren(new Option('Şube atanmamış',''),...data.branches.map(b=>new Option(b.name,b.id)));
  field('branch').value=user?.branch||'';
  field('active').checked=user?.active??true;
  byId('apply').textContent=edit||action==='password'?'Kaydet':'Gönder';
  dialog.showModal();
}
async function refresh(message) {
  byId('reload').disabled=true;
  try {
    data=await request('list');
    render();
    byId('status').textContent=message||data.users.length+' ERP hesabı';
  } catch(error) {
    data=null;
    render();
    byId('status').textContent=(message?message+' ':'')+error.message;
  } finally {
    byId('reload').disabled=false;
  }
}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(running||!selected) return;
  const {action,user}=selected;
  const payload=user?{id:user.id,version:user.version}:{};
  if(action==='create'||action==='update') {
    for(const [key,value] of new FormData(form)) payload[key]=value;
    payload.active=field('active').checked;
  }
  if(action==='password') {
    if(field('password').value!==field('repeat_password').value) {
      byId('error').textContent='Yeni şifreler eşleşmiyor.';
      return;
    }
    payload.password=field('password').value;
    field('password').value=field('repeat_password').value='';
  }
  running=true;
  byId('apply').disabled=byId('cancel').disabled=true;
  byId('error').textContent='';
  try {
    const result=await request(action,payload);
    dialog.close();
    await refresh(outcomes[result.state]);
  } catch(error) {
    byId('error').textContent=error.message;
  } finally {
    running=false;
    byId('apply').disabled=byId('cancel').disabled=false;
  }
});
dialog.addEventListener('cancel',event=>{if(running)event.preventDefault();});
byId('cancel').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>form.reset());
byId('reload').addEventListener('click',()=>refresh());
byId('create').addEventListener('click',()=>openAction('create'));
byId('search').addEventListener('input',render);
try {
  await import('../saha-satis/erp-access.js?v=erp-session-2');
  await refresh();
} catch {
  byId('status').textContent='ERP oturumu başlatılamadı.';
}
