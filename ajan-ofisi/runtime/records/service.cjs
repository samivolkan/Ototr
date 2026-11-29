'use strict';
const crypto=require('node:crypto');
const {JsonStore,normalizeTitle,ensure}=require('./store.cjs');
const {assertValid,validate}=require('./validate.cjs');
const DAY=86400000;
const id=prefix=>prefix+'-'+crypto.randomUUID();
const active=t=>!['dogrulandi','iptal'].includes(t.durum);
const day=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
function canonical(value){
 ensure(value!==undefined,'Kaynak veri gerekli.');
 if(value===null||typeof value!=='object'){ensure(['string','number','boolean'].includes(typeof value)||value===null,'Kaynak JSON olmalı.');ensure(typeof value!=='number'||Number.isFinite(value),'Geçersiz sayı.');return JSON.stringify(value);}
 ensure(Array.isArray(value)||Object.getPrototypeOf(value)===Object.prototype,'Kaynak düz JSON olmalı.');
 return Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
}
const sourceKey=s=>canonical(s.map(x=>({ad:x.ad,url_veya_yol:x.url_veya_yol})).sort((a,b)=>a.url_veya_yol.localeCompare(b.url_veya_yol)));
class RecordService {
 constructor({directory,clock=()=>new Date(),taskLimit=7,dailyMinutes=45}={}){
  ensure(Number.isInteger(taskLimit)&&taskLimit>0,'Görev sınırı pozitif tam sayı olmalı.');
  ensure(Number.isInteger(dailyMinutes)&&dailyMinutes>0,'Günlük dakika pozitif tam sayı olmalı.');
  this.store=new JsonStore(directory);this.clock=clock;this.taskLimit=taskLimit;this.dailyMinutes=dailyMinutes;
 }
 now(){return new Date(this.clock()).toISOString();}
 event(s,t,islem,actor,zaman){s.olaylar.push({id:id('OLAY'),gorev_id:t.id,islem,aktor:actor,zaman});}
 async run({agent_id,kapsam_id,kaynak=[],girdi,baglanti_durumu='bagli'},analyze){
  ensure(['bagli','bagli_degil','veri_yok'].includes(baglanti_durumu),'Bağlantı durumu geçersiz.');
  const girdi_hash=crypto.createHash('sha256').update(canonical(girdi)).digest('hex');
  const result=await this.store.transaction(async s=>{
   const start=performance.now(),run_at=this.now();
   const o={id:id('CIKTI'),agent_id,kapsam_id,run_at,kaynak:structuredClone(kaynak),girdi_hash,durum:'BAGLI_DEGIL',bulgular:[],onerilen_aksiyon:[],skipped_unchanged:false,onceki_cikti_id:null,notlar:[]};
   assertValid('agent-output',o);
   ensure(kaynak.every(k=>Date.parse(k.veri_zamani)<=Date.parse(run_at)),'Kaynak zamanı gelecekte olamaz.');
   try{
    if(baglanti_durumu!=='bagli') {o.durum=baglanti_durumu==='veri_yok'?'VERI_YOK':'BAGLI_DEGIL';o.notlar=['bağlantı eksik'];}
    else {
     ensure(kaynak.length>0,'Bağlı koşuda kaynak gerekli.');
     const prior=s.ciktilar.findLast(x=>x.agent_id===agent_id&&x.kapsam_id===kapsam_id);
     if(prior&&['SORUN_VAR','SORUN_YOK'].includes(prior.durum)&&prior.girdi_hash===girdi_hash&&sourceKey(prior.kaynak)===sourceKey(kaynak)){
      Object.assign(o,{durum:prior.durum,bulgular:structuredClone(prior.bulgular),onerilen_aksiyon:structuredClone(prior.onerilen_aksiyon),skipped_unchanged:true,onceki_cikti_id:prior.onceki_cikti_id||prior.id,notlar:['Girdi değişmedi; önceki analiz kullanıldı.']});
     }else{
      ensure(typeof analyze==='function','Analiz işlevi gerekli.');
      const a=await analyze(structuredClone(girdi));
      ensure(a&&Object.keys(a).every(k=>['durum','bulgular','onerilen_aksiyon'].includes(k)),'Analiz alanları geçersiz.');
      ensure(['SORUN_VAR','SORUN_YOK'].includes(a.durum),'Analiz durumu geçersiz.');
      Object.assign(o,a);
     }
     for(const b of o.bulgular){const k=kaynak.find(k=>k.url_veya_yol===b.kanit_ref);ensure(k,'Bulgu kanıtı kaynakla eşleşmeli.');b.bayat=Date.parse(run_at)-Date.parse(k.veri_zamani)>DAY;}
    }
    assertValid('agent-output',o);s.ciktilar.push(o);
    s.kosular.push({id:id('KOSU'),agent_id,kapsam_id,zaman:run_at,girdi_hash,cikti_id:o.id,sure_ms:Math.max(0,Math.round(performance.now()-start)),durum:o.skipped_unchanged?'degismedi':baglanti_durumu==='bagli'?'tamamlandi':'baglanti_eksik',not:o.notlar[0]||'Analiz tamamlandı.'});
    return {output:o};
   }catch(e){
    s.kosular.push({id:id('KOSU'),agent_id,kapsam_id,zaman:run_at,girdi_hash,cikti_id:null,sure_ms:Math.max(0,Math.round(performance.now()-start)),durum:'basarisiz',not:'Analiz tamamlanamadı; kaynak veri kaydedilmedi.'});
    return {error:'Analiz doğrulanamadı. '+e.message};
   }
  });
  if(result.error)throw Error(result.error);return result.output;
 }
 usable(s,o,now){
  const lastRun=s.kosular.findLast(x=>x.agent_id===o.agent_id&&x.kapsam_id===o.kapsam_id);
  if(lastRun?.durum==='basarisiz')return false;
  const latest=s.ciktilar.findLast(x=>x.agent_id===o.agent_id&&x.kapsam_id===o.kapsam_id);
  return latest&&latest.durum==='SORUN_VAR'&&(latest.id===o.id||latest.onceki_cikti_id===o.id)&&latest.kaynak.every(k=>Date.parse(now)-Date.parse(k.veri_zamani)<=DAY);
 }
 decision(d,task,now){
  const out={...d,id:id('KARAR'),kategori:task.karar_kategorisi,ilgili_gorevler:[task.id],durum:'bekliyor',olusturma_zamani:now,yanit:null,yanitlayan:null,yanit_zamani:null,harcanan_dk:0};
  assertValid('decision',out);return out;
 }
 async createTask(fields,decisionDraft){return this.store.transaction(s=>{
  const now=this.now();let source=s.ciktilar.find(x=>x.id===fields.kaynak_cikti_id);ensure(source,'Kaynak çıktı bulunamadı.');
  if(['VERI_YOK','BAGLI_DEGIL'].includes(source.durum))return {gorev:null,not:'bağlantı eksik'};
  if(source.skipped_unchanged)source=s.ciktilar.find(x=>x.id===source.onceki_cikti_id);
  const duplicate=s.gorevler.find(t=>t.kaynak_cikti_id===source.id&&normalizeTitle(t.baslik)===normalizeTitle(fields.baslik));
  if(duplicate)return {gorev:duplicate,yinelenen:true};
  ensure(source.durum==='SORUN_VAR'&&this.usable(s,source,now),'Görev için güncel ve sorun içeren kaynak gerekli.');
  ensure(s.gorevler.filter(t=>active(t)&&t.sorumlu===fields.sorumlu).length<this.taskLimit,'Kişinin açık görev sınırı doldu.');
  const t={...fields,id:id('GOREV'),kaynak_cikti_id:source.id,durum:'acik',kanit:[],dogrulayan:null,dogrulama_zamani:null,tirmanma:{seviye:0,zaman:null},karar_dosyasi_id:null,olusturma_zamani:now,guncelleme_zamani:now,revizyon:1};
  if(t.karar_gerekli){ensure(decisionDraft,'Karar dosyası gerekli.');const d=this.decision(decisionDraft,t,now);t.karar_dosyasi_id=d.id;s.kararlar.push(d);}
  assertValid('task',t);s.gorevler.push(t);this.event(s,t,'Görev oluşturuldu',t.olusturan,now);return {gorev:t,yinelenen:false};
 });}
 async transition(taskId,status,{aktor,revizyon,gerekce}={}){return this.store.transaction(s=>{
  const t=s.gorevler.find(x=>x.id===taskId);ensure(t,'Görev bulunamadı.');ensure(t.revizyon===revizyon,'Görev değişmiş; güncel kaydı okuyun.');
  const edges={acik:['devam','iptal'],devam:['kanit_bekliyor','iptal'],kanit_bekliyor:['dogrulandi','duzeltmeye_gonderildi','iptal'],duzeltmeye_gonderildi:['devam','iptal']};
  ensure(edges[t.durum]?.includes(status),'Görev durum geçişi geçersiz.');
  ensure(!t.karar_gerekli||status==='iptal','Karar gereken görev yürütülemez.');
  const reviewing=['dogrulandi','duzeltmeye_gonderildi','iptal'].includes(status);
  ensure(aktor===(reviewing?t.yonetici:t.sorumlu),'Bu işlem atanmış sorumlu veya yöneticiye ait.');
  const now=this.now();
  if(status==='devam')ensure(this.usable(s,s.ciktilar.find(o=>o.id===t.kaynak_cikti_id),now),'Kaynak güncel değil; yürütme bekletildi.');
  if(['iptal','duzeltmeye_gonderildi'].includes(status))ensure(typeof gerekce==='string'&&gerekce.trim().length>=5,'Gerekçe gerekli.');
  if(status==='dogrulandi'){
   ensure(t.kanit.some(k=>k.tip===t.kanit_tipi),'Gerekli türde kanıt olmadan doğrulanamaz.');
   ensure(!t.kanit.some(k=>k.yukleyen===aktor)&&aktor!==t.sorumlu,'Kendi kanıtını doğrulayamaz.');
   t.dogrulayan=aktor;t.dogrulama_zamani=now;
  }
  if(status==='duzeltmeye_gonderildi'){s.olaylar.push({id:id('OLAY'),gorev_id:t.id,islem:'Önceki kanıtlar düzeltmeye gönderildi',kanit:t.kanit,zaman:now,aktor});t.kanit=[];}
  if(status==='iptal'&&t.karar_dosyasi_id){const d=s.kararlar.find(d=>d.id===t.karar_dosyasi_id);if(d.durum==='bekliyor')d.durum='iptal';}
  t.durum=status;t.guncelleme_zamani=now;t.revizyon++;this.event(s,t,gerekce||'Durum: '+status,aktor,now);return t;
 });}
 async addEvidence(taskId,{tip,ref,aktor,revizyon}){return this.store.transaction(s=>{
  const t=s.gorevler.find(x=>x.id===taskId);ensure(t,'Görev bulunamadı.');ensure(t.revizyon===revizyon,'Görev değişmiş; güncel kaydı okuyun.');
  ensure(!t.karar_gerekli&&['devam','kanit_bekliyor'].includes(t.durum),'Bu aşamada kanıt eklenemez.');ensure(aktor===t.sorumlu,'Kanıtı görev sorumlusu yüklemeli.');
  const now=this.now();t.kanit.push({tip,ref,yukleyen:aktor,zaman:now});t.revizyon++;t.guncelleme_zamani=now;this.event(s,t,'Kanıt eklendi',aktor,now);return t;
 });}
 executionQueue(){const s=this.store.read(),now=this.now();return s.gorevler.filter(t=>!t.karar_gerekli&&['acik','devam','duzeltmeye_gonderildi'].includes(t.durum)&&this.usable(s,s.ciktilar.find(o=>o.id===t.kaynak_cikti_id),now));}
 async escalate(){return this.store.transaction(s=>{
  const now=this.now(),changed=[];
  for(const t of s.gorevler.filter(active)){
   const days=Math.floor((Date.parse(now)-Date.parse(t.bitis_tarihi))/DAY),level=days>=7?3:days>=3?2:days>=1?1:0;
   if(level<=t.tirmanma.seviye)continue;
   t.tirmanma={seviye:level,zaman:now};t.revizyon++;t.guncelleme_zamani=now;
   if(level===3&&!t.karar_gerekli){
    t.karar_gerekli=true;t.karar_kategorisi='hedef';t.durum='acik';
    const d=this.decision({konu:t.baslik,secenekler:[{ad:'Yeniden planla',artı:'Sorumlu ve tarih yeniden değerlendirilir.',eksi:'Ek süre gerekir.'},{ad:'İptali değerlendir',artı:'Öncelikler yeniden düzenlenir.',eksi:'Hedef karşılanmayabilir.'}],oneri:'Gecikme gerekçesini inceleyip yeni planı karara bağlayın.',risk:'Görev en az 7 gündür gecikmiş durumda.',son_tarih:now,tahmini_dk:5},t,now);
    t.karar_dosyasi_id=d.id;s.kararlar.push(d);
   }
   this.event(s,t,level===1?'Sorumluya tırmanma':level===2?'Yöneticiye tırmanma':'Karar dosyasına tırmanma','KOORDINATOR',now);changed.push(t);
  }return changed;
 });}
 async answerDecision(decisionId,{aktor,yanit,harcanan_dk}){return this.store.transaction(s=>{
  ensure(aktor==='SAMI','Karar yanıtı Sami tarafından kaydedilmeli.');const d=s.kararlar.find(x=>x.id===decisionId);ensure(d?.durum==='bekliyor','Bekleyen karar bulunamadı.');
  Object.assign(d,{durum:'yanitlandi',yanit,yanitlayan:aktor,yanit_zamani:this.now(),harcanan_dk});assertValid('decision',d);return d;
 });}
 summaryFrom(s){
  const now=this.now(),today=day(now),tomorrow=day(Date.parse(now)+DAY),pending=s.kararlar.filter(d=>d.durum==='bekliyor');
  const spent=s.kararlar.filter(d=>d.durum==='yanitlandi'&&day(d.yanit_zamani)===today).reduce((n,d)=>n+d.harcanan_dk,0),reserved=pending.reduce((n,d)=>n+d.tahmini_dk,0);
  return {tarih:today,zaman:now,tamamlanan:s.gorevler.filter(t=>t.durum==='dogrulandi'&&t.kanit.length&&day(t.dogrulama_zamani)===today).map(t=>t.id),geciken:s.gorevler.filter(t=>active(t)&&Date.parse(t.bitis_tarihi)<Date.parse(now)).map(t=>t.id),yarina_kalan:s.gorevler.filter(t=>active(t)&&day(t.bitis_tarihi)<=tomorrow).map(t=>t.id),samiye_gidecek:pending.map(d=>d.id),sami_kuyrugu_sayisi:pending.length,gunluk_dk:this.dailyMinutes,harcanan_dk:spent,ayrilan_dk:reserved,bugun_kalan_dk:Math.max(0,this.dailyMinutes-spent-reserved)};
 }
 dailySummary(){return this.summaryFrom(this.store.read());}
 async saveDailySummary(){return this.store.transaction(s=>{const summary=this.summaryFrom(s);s.ozetler=s.ozetler.filter(x=>x.tarih!==summary.tarih);s.ozetler.push(summary);return summary;});}
}
module.exports={RecordService,validate,canonical};
