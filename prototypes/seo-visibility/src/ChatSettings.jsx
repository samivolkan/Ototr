import {ChatReport} from './ChatReport.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {Panel,Button,Note,Badge} from './ui';
const endpoint='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-chat-settings';
const messages={ERP_LOGIN_REQUIRED:'ERP oturumunuz gerekli. Yeniden giriş yapın.',SEO_OWNER_ACCESS_REQUIRED:'Bu ayar yalnız bağlantı sahibi ve yetkili yöneticilere açıktır.',INVALID_KEY_FORMAT:'Geçerli bir OpenAI Ads API anahtarı girin.',STORAGE_UNAVAILABLE:'Güvenli anahtar deposu henüz hazır değil.'};
export function ChatSettings(){
 const root=useRef(null),pending=useRef(false),input=useRef(null),[state,setState]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[confirmDelete,setConfirmDelete]=useState(false);
 async function request(action){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');setNotice('');
  let apiKey=action==='save'?input.current?.value.trim():undefined;
  if(action==='save'&&input.current) input.current.value='';
  try{
   const session=await window.OTOTRGetERPAuthSession?.();
   if(!session?.access_token) throw Error('ERP_LOGIN_REQUIRED');
   const response=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(90000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,...(apiKey?{apiKey}:{})})});
   apiKey=undefined;
   const result=await response.json();if(!response.ok)throw Error(result.error);
   setState(result);setConfirmDelete(false);
   if(action==='save')setNotice('Anahtar kaydedildi; reklam erişim sonucu aşağıda gösteriliyor.');
   if(action==='delete')setNotice('Kayıtlı anahtar silindi.');
  }catch(e){if(['ERP_LOGIN_REQUIRED','SEO_OWNER_ACCESS_REQUIRED'].includes(e.message))setState(null);setError(messages[e.message]||'İşlem doğrulanamadı. Durumu kontrol edip yeniden deneyin.');}
  finally{apiKey=undefined;pending.current=false;setBusy(false);}
 }
 useEffect(()=>{request('sync');const timer=setInterval(()=>{if(!document.hidden&&root.current?.getClientRects().length)request('sync')},15*60*1000);const clear=()=>{if(input.current)input.current.value='';};window.addEventListener('pagehide',clear);return()=>{clearInterval(timer);clear();window.removeEventListener('pagehide',clear);};},[]);
 return <div ref={root}><div className="toolbar" style={{margin:"12px 0"}}><Button primary disabled={busy||!state?.configured} onClick={()=>request('sync')}>{busy?'Veriler alınıyor…':'Verileri yenile'}</Button><span>Sayfa açıkken ek kontrol: 15 dakika.</span></div>{error&&<div role="alert"><Note tone="amber">{error}</Note></div>}<Panel title="Saatlik otomatik takip" subtitle="Sunucuda çalışır · Sayfanın açık kalması gerekmez"><div style={{padding:'0 20px 20px'}}><Badge tone={state?.schedule?.active?'green':'amber'}>{state?.schedule?.active?'Saatlik takip etkin':'Zamanlayıcı doğrulanmadı'}</Badge><p>Her saatin 30. dakikasında · İstanbul saati. Son başarılı arka plan yenilemesi: {state?.schedule?.lastSuccessAt?new Date(state.schedule.lastSuccessAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'Henüz yok'}</p>{state?.schedule?.lastError&&<Note tone="amber">Son saatlik yenileme başarısız: {state.schedule.lastError}. Son başarılı rapor korunuyor.</Note>}</div></Panel><ChatReport reporting={state?.reporting}/><details open={!state?.reportingConnected}><summary style={{padding:16,cursor:"pointer"}}>Reklam API anahtarı ve bağlantı ayarları</summary><Panel title="Chat / API ayarları" subtitle="OpenAI Ads API anahtarı · Yetkili ERP erişimi"><div style={{padding:'0 20px 20px'}}>
  <div className="toolbar"><Badge tone={state?.configured?'green':'neutral'}>{state?state.configured?'Anahtar kayıtlı':'Anahtar eklenmedi':'Durum doğrulanmadı'}</Badge><Badge tone={state?.reportingConnected?"green":"amber"}>{state?.reportingConnected?"Reklam raporlaması bağlı":"Reklam erişimi doğrulanmadı"}</Badge><Button disabled={busy} onClick={()=>request('status')}>Durumu kontrol et</Button></div>
  <p>Ads Manager hesabınıza ait, kampanya ve rapor okuma yetkisi olan Advertiser API anahtarını kullanın. Yalnız dönüşüm gönderimi için oluşturulan Conversions API anahtarı bu raporlama bağlantısının yerine geçmez.</p>
  {state?.updatedAt&&<p>Son kayıt: {new Date(state.updatedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>}
  {error&&<div role="alert"><Note tone="amber">{error}</Note></div>}
  {notice&&<div role="status"><Note>{notice}</Note></div>}
  <form onSubmit={e=>{e.preventDefault();request('save');}} autoComplete="off">
   <label htmlFor="chat-api-key">{state?.configured?'Yeni API anahtarıyla değiştir':'OpenAI Ads API anahtarı'}</label>
   <input ref={input} id="chat-api-key" type="password" autoComplete="new-password" spellCheck={false} autoCapitalize="none" required minLength={23} maxLength={1027} disabled={busy||!state} placeholder="Yeni anahtarınızı buraya girin" style={{display:'block',width:'100%',maxWidth:640,minHeight:44,fontSize:16,margin:'8px 0 12px'}}/>
   <div className="toolbar"><Button primary type="submit" disabled={busy||!state}>{busy?'İşleniyor…':'Güvenli kaydet'}</Button>{state?.configured&&<Button type="button" disabled={busy} onClick={()=>setConfirmDelete(true)}>Anahtarı sil</Button>}</div>
  </form>
  {confirmDelete&&<div className="toolbar" role="group" aria-label="Anahtar silme onayı"><span>Kayıtlı anahtar silinsin mi?</span><Button disabled={busy} onClick={()=>request('delete')}>Evet, sil</Button><Button disabled={busy} onClick={()=>setConfirmDelete(false)}>Vazgeç</Button></div>}
  <p className="muted">Anahtar sunucuda şifrelenir, tekrar gösterilmez ve bu panel tarafından tarayıcı depolamasına kaydedilmez. Sohbette paylaştığınız eski anahtarı iptal edip yeni anahtar kullanın.</p>
 </div></Panel></details></div>;
}
