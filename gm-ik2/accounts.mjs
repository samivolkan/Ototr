import {initialPassword} from './quick-access.mjs?v=quick-access-20261218-1';
import { hrRequest, roles, roleLabel } from './hr-account-client.mjs?v=quick-access-20261218-1';
import {mountTaskReturn,hrTaskIntent} from './task-connection.mjs?v=task-directory-20261218-1';
const byId = id => document.getElementById(id);
const labels = {create:'ERP hesabı oluştur',update:'Yetki ve erişimi düzenle',invite:'Davet gönder',reset:'Şifre sıfırlama bağlantısı gönder',password:'Şifre belirle',quick_create:'Çalışanı hemen kullanıma aç',deactivate:'Pasifleştir',reactivate:'Yeniden etkinleştir'};
const outcomes = {saved:'Kaydedildi',sent:'E-posta isteği kabul edildi',failed:'Başarısız',pending:'Sonuç bekleniyor'};
const form = byId('action-form');
const dialog = byId('decision');
const field = name => form.elements.namedItem(name);
const date = new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'});
let data, selected, running=false;
let taskIntentHandled=false;
mountTaskReturn();
function element(tag,text) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=text;
  return node;
}
function button(action,user) {
  const node=element('button',labels[action]);
  node.type='button';node.dataset.accountAction=action;
  node.addEventListener('click',()=>openAction(action,user));
  return node;
}
const branchName = id => data.branches.find(b=>b.id===id)?.name;
function render() {
  const search=byId('search').value.trim().toLocaleLowerCase('tr-TR');
  const rows=(data?.users??[]).filter(user=>[user.name,user.email,roleLabel(user.role)]
    .some(value=>value?.toLocaleLowerCase('tr-TR').includes(search)));
  byId('accounts').replaceChildren(...rows.map(user=>{
    const row=element('tr');
    row.dataset.accountId=user.id;
    for (const [label,value] of [['Çalışan',user.name],['Giriş e-postası',user.email||'—'],['Rol',roleLabel(user.role)],['Şube',branchName(user.branch)||'Genel Merkez'],
      ['Durum',!user.active?'Pasif':user.linked?'Etkin · Giriş bağlı':'Etkin · Davet bekliyor']]) {const cell=element('td',value);cell.dataset.label=label;row.append(cell);}
    const actions=element('td');
    actions.dataset.label='İşlemler';
    const canProvision=user.role!=='CEO'&&(user.role!=='GENERAL_MANAGER'||data.ceo);
    if (data.admin&&user.id!==data.actor&&canProvision) actions.append(button('update',user),button(user.active?'deactivate':'reactivate',user));
    if (user.active&&user.can_set_password) actions.append(button('password',user));
    if (user.active&&user.email&&user.recoverable) actions.append(button('reset',user));
    if (user.active&&user.email&&!user.linked&&canProvision) actions.append(button('invite',user));
    row.append(actions);
    return row;
  }));
  byId('create').hidden=!data?.admin;
  byId('events').replaceChildren(...(data?.events??[]).map(event=>{
    const {before,after}=event.detail||{};
    const summary=value=>[roleLabel(value.role),branchName(value.branch)||'Şube atanmamış',value.active?'Etkin':'Pasif'].join(' · ');
    const change=after?' · '+(before?summary(before)+' → ':'')+summary(after):'';
    return element('li',[date.format(new Date(event.created_at)),event.actor,labels[event.action],event.target,outcomes[event.state]].join(' · ')+change);
  }));
}
function openAction(action,user) {
  if(running||!data) return;
  selected={action,user,requestId:crypto.randomUUID()};
  form.reset();
  byId('error').textContent='';
  byId('action-title').textContent=labels[action];
  byId('target').textContent=user?[user.name,user.email].filter(Boolean).join(' · ')+(action==='deactivate'?' — Erişim kapatılır; görev ve teslim geçmişi korunur.':action==='reactivate'?' — Mevcut giriş hesabı ve geçmişi korunarak erişim açılır.':''):'İlk şifre otomatik üretilir. E-posta onayı veya davet beklenmez.';
  const edit=action==='create'||action==='update';
  byId('fields').hidden=!edit;
  byId('fields').disabled=!edit;
  byId('instant-choice').hidden=action!=='create';byId('instant-access').checked=true;
  byId('password-fields').hidden=byId('password-fields').disabled=action!=='password'&&action!=='create';
  field('active').closest('label').hidden=action==='create';
  byId('show-password').setAttribute('aria-pressed','false');byId('show-password').textContent='Şifreyi göster';
  for(const key of ['password','repeat_password'])field(key).type='password';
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
  byId('apply').textContent=edit||action==='password'?'Kaydet':action==='deactivate'?'Pasifleştir':action==='reactivate'?'Yeniden etkinleştir':'Gönder';
  syncAccessMode();if(action==='create')generatePassword();
  dialog.showModal();
}
async function refresh(message) {
  byId('reload').disabled=true;
  try {
    data=await hrRequest('list');
    render();
    byId('status').textContent=message||data.users.length+' ERP hesabı';
    if(!taskIntentHandled){
      taskIntentHandled=true;const intent=hrTaskIntent(location.href),user=data.users.find(p=>p.id===intent.id);
      const canProvision=user&&user.role!=='CEO'&&(user.role!=='GENERAL_MANAGER'||data.ceo);
      if(intent.action==='create'){
        if(data.admin)openAction('create');else byId('status').textContent='Yeni ERP hesabı oluşturmak için merkez yönetim yetkisi gerekli.';
      }else if(intent.action==='update'&&user){
        if(data.admin&&user.id!==data.actor&&canProvision)openAction('update',user);else byId('status').textContent='Bu hesabın yetkisini değiştirme yetkiniz yok.';
      }else if(intent.action==='invite'&&user){
        if(user.active&&user.email&&!user.linked&&canProvision)openAction('invite',user);else byId('status').textContent='Bu hesap için davet işlemi uygun değil. Mevcut giriş ve erişim durumunu kontrol edin.';
      }
      const clean=new URL(location.href);clean.searchParams.delete('taskIntent');clean.searchParams.delete('taskPerson');history.replaceState(null,'',clean.href);
    }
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
  let {action,user}=selected;
  const quick=action==='create'&&byId('instant-access').checked;
  const payload=user?{id:user.id,version:user.version}:{};
  if(action==='create'||action==='update') {
    for(const key of ['name','email','role','branch'])if(!field(key).disabled)payload[key]=field(key).value;
    payload.active=field('active').checked;
  }
  if(action==='deactivate'||action==='reactivate'){Object.assign(payload,{role:user.role,branch:user.branch||'',active:action==='reactivate'});action='update';}
  if(action==='password'||quick) {
    if(field('password').value!==field('repeat_password').value) {
      byId('error').textContent='Yeni şifreler eşleşmiyor.';
      return;
    }
    payload.password=field('password').value;
    if(quick){payload.request_id=selected.requestId;action='quick_create';}
  }
  running=true;
  byId('apply').disabled=byId('cancel').disabled=byId('instant-access').disabled=true;
  byId('error').textContent='';
  try {
    const result=await hrRequest(action,payload);
    dialog.close();
    await refresh(quick?(result.active===false?'Hesap daha önce açılmış; şu anda pasif.':result.password_applied?'Çalışan kullanıma hazır. E-posta onayı gerekmez.':'Hesap zaten hazır. İlk şifre önceki istekte belirlendi; gerekirse Şifre belirle işlemini kullanın.'):outcomes[result.state]);
    if(quick&&result.password_applied&&result.active!==false)showCredentials(result.email||payload.email,payload.password);
  } catch(error) {
    byId('error').textContent=error.message;
  } finally {
    running=false;
    byId('apply').disabled=byId('cancel').disabled=byId('instant-access').disabled=false;
  }
});

function generatePassword(){const value=initialPassword();field('password').value=field('repeat_password').value=value;}
function syncAccessMode(){
 if(!selected)return;const create=selected.action==='create',quick=create&&byId('instant-access').checked;
 if(create){const current=field('role').value;field('role').replaceChildren(...Object.entries(roles).filter(([id])=>id!=='CEO'&&(id!=='GENERAL_MANAGER'||data.ceo)&&(!quick||id!=='HR'||data.ceo)).map(([id,label])=>new Option(label,id)));field('role').value=[...field('role').options].some(o=>o.value===current)?current:'RECEPTION_STAFF';}
 syncBranch();
 byId('password-fields').hidden=byId('password-fields').disabled=!(quick||selected.action==='password');
 byId('password-hint').textContent=quick?'İlk şifre yalnızca bu işlemde gösterilir; davet veya onay e-postası gönderilmez.':'Bu işlem mevcut giriş şifresini değiştirir. Kullanıcıya yeni şifreyi güvenli bir kanaldan iletin.';
 if(create)byId('target').textContent=quick?'İlk şifreyle hemen giriş yapılabilir.':'Yalnızca personel kaydı açılır; giriş daha sonra davetle bağlanabilir.';
 if(create)byId('apply').textContent=quick?'Çalışanı ekle ve aç':'Personel kaydını ekle';
}
function syncBranch(){const edit=['create','update'].includes(selected?.action),role=field('role').value,required=['BRANCH_MANAGER','INSPECTION_TECHNICIAN','RECEPTION_STAFF'].includes(role);field('branch').disabled=!edit||['HR','GENERAL_MANAGER'].includes(role);field('branch').required=edit&&required;if(field('branch').options[0])field('branch').options[0].textContent=required?'Şube seçin':'Genel Merkez';if(edit&&field('branch').disabled)field('branch').value='';}
function showCredentials(email,password){byId('credential-email').value=email;byId('credential-password').value=password;byId('credential-status').textContent='Şifre bu ekran kapatılınca temizlenir.';byId('credentials').showModal();}
byId('instant-access').addEventListener('change',syncAccessMode);
field('role').addEventListener('change',syncBranch);
byId('generate-password').addEventListener('click',generatePassword);
byId('show-password').addEventListener('click',()=>{const show=field('password').type==='password';for(const key of ['password','repeat_password'])field(key).type=show?'text':'password';byId('show-password').textContent=show?'Şifreyi gizle':'Şifreyi göster';byId('show-password').setAttribute('aria-pressed',String(show));});
byId('copy-credentials').addEventListener('click',async()=>{try{await navigator.clipboard.writeText('Giriş e-postası: '+byId('credential-email').value+'\nİlk şifre: '+byId('credential-password').value);byId('credential-status').textContent='Giriş bilgileri kopyalandı.';}catch{byId('credential-password').type='text';byId('credential-password').select();byId('credential-status').textContent='Otomatik kopyalanamadı. Seçili şifreyi kopyalayabilirsiniz.';}});
byId('close-credentials').addEventListener('click',()=>byId('credentials').close());
byId('credentials').addEventListener('close',()=>{byId('credential-email').value=byId('credential-password').value='';byId('credential-password').type='password';});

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
