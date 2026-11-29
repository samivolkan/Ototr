'use strict';
const fs = require('node:fs');
const path = require('node:path');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const ajv = new Ajv({allErrors:true, strict:true, coerceTypes:false, useDefaults:false, removeAdditional:false});
addFormats(ajv, ['date-time']);
const names = ['common','agent-output','task','decision','run'];
for (const name of names) ajv.addSchema(JSON.parse(fs.readFileSync(path.join(__dirname,'../../schemas',name+'.schema.json'),'utf8')));
const messages = {
 required:'Zorunlu alan eksik.', additionalProperties:'Tanımlanmamış alan kabul edilmez.',
 type:'Alan türü geçersiz.', enum:'İzin verilen değerlerden biri gerekli.', const:'Alan beklenen değerle eşleşmiyor.',
 format:'Saat dilimi içeren geçerli ISO tarih/saat gerekli.', pattern:'Alan biçimi geçersiz.',
 minLength:'Metin çok kısa.', maxLength:'Metin çok uzun.', minItems:'Yeterli kayıt yok.', maxItems:'İzin verilen kayıt sayısı aşıldı.',
 minimum:'Alt sınır sağlanmadı.', maximum:'Üst sınır aşıldı.', uniqueItems:'Tekrarlanan kayıt var.',
 anyOf:'Alan izin verilen biçimlerden biriyle eşleşmeli.', if:'Koşula bağlı alan kuralları sağlanmadı.'
};
function validate(name, value) {
 const checker = ajv.getSchema('ototr:'+name);
 if (!checker || name==='common') throw Error('Bilinmeyen kayıt şeması.');
 const gecerli = checker(value);
 return {gecerli, hatalar:gecerli?[]:checker.errors.map(e=>({alan:e.instancePath+(e.params.missingProperty?'/'+e.params.missingProperty:''),kural:e.keyword,mesaj:messages[e.keyword]||'Şema kuralı sağlanmadı.'}))};
}
function assertValid(name, value) {
 const result = validate(name,value);
 if (!result.gecerli) {const error = Error('Kayıt doğrulanamadı: '+result.hatalar.map(e=>e.alan+' '+e.mesaj).join(' '));error.hatalar=result.hatalar;throw error;}
 return value;
}
module.exports = {validate,assertValid};
