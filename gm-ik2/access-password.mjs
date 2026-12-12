import { project, apikey } from './account-endpoint.mjs';
const params=new URLSearchParams(location.hash.slice(1));
let token=['invite','recovery'].includes(params.get('type'))?params.get('access_token'):null;
params.delete('access_token');
history.replaceState(null,'',location.pathname);
const byId=id=>document.getElementById(id);
const msg=byId('status'),form=byId('password-form'),save=byId('save');
form.hidden=!token;
msg.textContent=token?'En az 12 karakterli yeni bir şifre girin.':'Bağlantı eksik veya geçersiz. Yeni bağlantı isteyin.';
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!token||save.disabled) return;
  const password=byId('password').value;
  if(password!==byId('repeat').value) {
    msg.textContent='Yeni şifreler eşleşmiyor.';
    return;
  }
  save.disabled=true;
  try {
    const result=await fetch(project+'/auth/v1/user',{
      method:'PUT',headers:{'Content-Type':'application/json',apikey,Authorization:'Bearer '+token},
      body:JSON.stringify({password}),signal:AbortSignal.timeout(15000)
    });
    if(!result.ok) {
      msg.textContent=result.status===401||result.status===403?'Bağlantının süresi dolmuş olabilir. Yeni bağlantı isteyin.':'Şifre kaydedilemedi. Farklı bir şifre deneyin.';
      return;
    }
    token=null;
    form.reset();
    form.hidden=true;
    msg.textContent='Şifreniz kaydedildi. ERP girişinden hesabınızı açabilirsiniz.';
  } catch {
    msg.textContent='Bağlantı kesildi. İşlemi tekrar deneyin.';
  } finally {
    save.disabled=false;
  }
});
