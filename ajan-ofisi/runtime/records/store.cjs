'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {assertValid} = require('./validate.cjs');
const ensure = (ok,message)=>{if(!ok)throw Error(message);};
const normalizeTitle = title=>title.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('tr-TR');
const empty = ()=>({surum:1,revizyon:0,ciktilar:[],gorevler:[],kararlar:[],kosular:[],olaylar:[],ozetler:[]});

function validateState(s) {
 ensure(s&&s.surum===1&&Number.isSafeInteger(s.revizyon)&&s.revizyon>=0,'Kayıt dosyası sürümü geçersiz.');
 for (const key of ['ciktilar','gorevler','kararlar','kosular','olaylar','ozetler']) ensure(Array.isArray(s[key]),'Kayıt koleksiyonu okunamadı: '+key);
 for (const [key,schema] of [['ciktilar','agent-output'],['gorevler','task'],['kararlar','decision'],['kosular','run']]) {
  ensure(new Set(s[key].map(x=>x.id)).size===s[key].length,'Tekrarlanan kayıt kimliği: '+key);
  s[key].forEach(item=>assertValid(schema,item));
 }
 const outputs=new Map(s.ciktilar.map(x=>[x.id,x])), tasks=new Map(s.gorevler.map(x=>[x.id,x])), decisions=new Map(s.kararlar.map(x=>[x.id,x]));
 const keys=new Set();
 for (const t of s.gorevler) {
  const o=outputs.get(t.kaynak_cikti_id);
  ensure(o&&o.durum==='SORUN_VAR'&&!o.skipped_unchanged,'Görev kaynağı geçersiz.');
  const key=JSON.stringify([t.kaynak_cikti_id,normalizeTitle(t.baslik)]);
  ensure(!keys.has(key),'Yinelenen görev anahtarı.');keys.add(key);
  ensure(t.sorumlu!==t.yonetici,'Sorumlu ile yönetici ayrı olmalı.');
  if(t.durum==='dogrulandi') {
   ensure(t.dogrulayan!==t.sorumlu&&!t.kanit.some(k=>k.yukleyen===t.dogrulayan),'Üretici kendi teslimini doğrulayamaz.');
   ensure(t.kanit.some(k=>k.tip===t.kanit_tipi),'Gerekli türde kanıt yok.');
   ensure(t.kanit.every(k=>Date.parse(k.zaman)<=Date.parse(t.dogrulama_zamani)),'Doğrulama kanıttan önce olamaz.');
  }
  if(t.karar_gerekli)ensure(decisions.get(t.karar_dosyasi_id)?.ilgili_gorevler.includes(t.id),'Karar dosyası bağlantısı eksik.');
 }
 for(const o of s.ciktilar)if(o.skipped_unchanged){const prior=outputs.get(o.onceki_cikti_id);ensure(prior&&!prior.skipped_unchanged&&prior.agent_id===o.agent_id&&prior.kapsam_id===o.kapsam_id&&prior.girdi_hash===o.girdi_hash,'Önceki çıktı referansı geçersiz.');}
 for(const d of s.kararlar)ensure(d.ilgili_gorevler.every(id=>tasks.has(id)),'Karar dosyasında bilinmeyen görev.');
 for(const r of s.kosular)if(r.cikti_id)ensure(outputs.get(r.cikti_id)?.girdi_hash===r.girdi_hash,'Koşu ve çıktı eşleşmiyor.');
 return s;
}

class JsonStore {
 constructor(directory=path.join(__dirname,'../data/standard-records')) {
  this.directory=path.resolve(directory);this.file=path.join(this.directory,'records.json');this.lock=path.join(this.directory,'records.lock');
 }
 read() {
  if(!fs.existsSync(this.file))return empty();
  ensure(!fs.lstatSync(this.file).isSymbolicLink(),'Kayıt dosyası sembolik bağlantı olamaz.');
  ensure(fs.statSync(this.file).size<=32*1024*1024,'Kayıt dosyası 32 MB sınırına ulaştı; arşivleme gerekli.');
  try{return validateState(JSON.parse(fs.readFileSync(this.file,'utf8')));}catch(e){throw Error('Kayıt dosyası okunamadı; otomatik sıfırlanmadı. '+e.message);}
 }
 async transaction(change) {
  fs.mkdirSync(this.directory,{recursive:true});
  let lock;
  try {lock=fs.openSync(this.lock,'wx',0o600);}catch(e){if(e.code==='EEXIST')throw Error('Başka işlem kayıt kilidini tutuyor. İşlem tamamlanınca yeniden deneyin.');throw e;}
  const temp=path.join(this.directory,'records.'+crypto.randomUUID()+'.tmp');
  try {
   fs.writeFileSync(lock,JSON.stringify({pid:process.pid,zaman:new Date().toISOString()}));fs.closeSync(lock);lock=null;
   const state=this.read(),result=await change(state);
   state.revizyon++;validateState(state);
   const serialized=JSON.stringify(state,null,2)+'\n';
   ensure(Buffer.byteLength(serialized)<=32*1024*1024,'Kayıt dosyası sınırı aşılıyor; işlem kaydedilmedi.');
   const fd=fs.openSync(temp,'wx',0o600);
   try{fs.writeFileSync(fd,serialized);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(temp,this.file);
   return structuredClone(result);
  } finally {
   if(lock!==null)fs.closeSync(lock);
   if(fs.existsSync(temp))fs.unlinkSync(temp);
   fs.unlinkSync(this.lock);
  }
 }
}
module.exports={JsonStore,validateState,normalizeTitle,ensure};
