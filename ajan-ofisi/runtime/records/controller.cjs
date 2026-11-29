'use strict';
const path=require('node:path');
const {RecordService}=require('./service.cjs');
const {ensure}=require('./store.cjs');
const {assertValid}=require('./validate.cjs');
class RecordsController {
 constructor(office){
  this.office=office;this.service=new RecordService({directory:path.join(office.dir,'standard-records'),clock:office.clock,dailyMinutes:office.config.limits.dailyMinutes});
  this.agents=office.config.departments.flatMap(d=>d.agents.map(a=>({id:a.id,ad:a.name,yonetici:d.manager,birim:d.name})));this.agents.push({id:'OPS-01',ad:'Operasyon Ajanı',yonetici:'MGR-OPS',birim:'Operasyon'});
  this.actors=[{id:'COO-01',ad:'GM Koordinatör'},{id:'SAMI',ad:'Sami'},...this.agents.map(a=>({id:a.id,ad:a.ad})),...Array.from(new Set(this.agents.map(a=>a.yonetici))).map(id=>({id,ad:id+' · Yönetici'}))];this.sessions=new Map();
 }
 session(){for(const [key,value] of this.sessions)if(value.expires<Date.now())this.sessions.delete(key);ensure(this.sessions.size<1000,'Yerel oturum sınırı dolu.');const token=require('node:crypto').randomBytes(24).toString('hex');this.sessions.set(token,{aktor:'COO-01',expires:Date.now()+8*3600000});return {token,aktor:'COO-01'};}
 actor(token){const s=this.sessions.get(token);ensure(s&&s.expires>Date.now(),'Yerel oturum sona erdi; sayfayı yenileyin.');return s;}
 state(){const s=this.service.store.read();return {ajanlar:this.agents.map(a=>({...a,son_cikti:s.ciktilar.findLast(o=>o.agent_id===a.id)||null})),aktorler:this.actors,ciktilar:s.ciktilar,gorevler:s.gorevler,kararlar:s.kararlar,kosular:s.kosular,olaylar:s.olaylar.slice(-100),ozet:this.service.dailySummary(),yurutme:this.service.executionQueue().map(t=>t.id),erp_yazma:false};}
 async post(action,b,token){
  const session=this.actor(token),actor=session.aktor;
  if(action==='aktor'){ensure(this.actors.some(a=>a.id===b.id),'Bilinmeyen yerel rol.');session.aktor=b.id;return {aktor:b.id};}
  if(action==='cikti'){
   const o=b.cikti;assertValid('agent-output',o);const a=this.agents.find(a=>a.id===o.agent_id);ensure(a,'Kayıtlı ajan gerekli.');ensure(actor==='COO-01'||actor===a.id,'Çıktıyı uzman veya koordinatör kaydedebilir.');
   ensure(!o.skipped_unchanged,'Önbellek çıktısı içeri alınamaz; kaynak çıktıyı kullanın.');
   // Hash client metadata cannot certify source bytes; require the exact JSON used by the producer.
   ensure(Object.hasOwn(b,'girdi'),'Kaynak JSON verisi gerekli.');
   const hash=require('node:crypto').createHash('sha256').update(require('./service.cjs').canonical(b.girdi)).digest('hex');ensure(hash===o.girdi_hash,'Kaynak JSON özeti çıktı hash değeriyle eşleşmiyor.');
   return this.service.run({agent_id:o.agent_id,kapsam_id:o.kapsam_id,kaynak:o.kaynak,girdi:b.girdi,baglanti_durumu:o.durum==='BAGLI_DEGIL'?'bagli_degil':o.durum==='VERI_YOK'?'veri_yok':'bagli'},()=>({durum:o.durum,bulgular:o.bulgular,onerilen_aksiyon:o.onerilen_aksiyon}));
  }
  if(action==='baglanti'){ensure(actor==='COO-01'||actor===b.agent_id,'Bağlantı kaydı yetkisi yok.');ensure(this.agents.some(a=>a.id===b.agent_id),'Ajan bulunamadı.');return this.service.run({agent_id:b.agent_id,kapsam_id:b.kapsam_id||'GENEL',kaynak:[],girdi:null,baglanti_durumu:'bagli_degil'});}
  if(action==='gorev'){
   ensure(actor==='COO-01','Görev atamasını koordinatör kaydeder.');const source=this.service.store.read().ciktilar.find(o=>o.id===b.alanlar?.kaynak_cikti_id);const agent=this.agents.find(a=>a.id===source?.agent_id);ensure(agent,'Kaynak ajan bulunamadı.');ensure(b.alanlar.sorumlu===agent.id,'Sorumlu kaynak uzman olmalı.');
   return this.service.createTask({...b.alanlar,olusturan:'koordinator',yonetici:agent.yonetici},b.karar);
  }
  if(action==='durum')return this.service.transition(b.id,b.durum,{aktor:actor,revizyon:b.revizyon,gerekce:b.gerekce});
  if(action==='kanit')return this.service.addEvidence(b.id,{tip:b.tip,ref:b.ref,revizyon:b.revizyon,aktor:actor});
  if(action==='karar')return this.service.answerDecision(b.id,{aktor:actor,yanit:b.yanit,harcanan_dk:b.harcanan_dk});
  if(action==='ozet'||action==='tirmanma'){ensure(actor==='COO-01','Koordinatör rolü gerekli.');return action==='ozet'?this.service.saveDailySummary():this.service.escalate();}
  throw Error('Kayıt işlemi bulunamadı.');
 }
}
module.exports={RecordsController};
