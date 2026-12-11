// Operatör aracı: yalnız SQL üretir; kimlik bilgisi veya yayın işlemi içermez.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function summaryId(key){
 const h=createHash('sha256').update('ototr-unit-summary:'+key).digest('hex');
 return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;
}
export function summarySql(s){
 if(s.unit_id!=='MGR-SEO'||s.kind!=='unit_summary'||!/^MGR-SEO:\d{4}-\d{2}-\d{2}$/.test(s.summary_key)||!s.result?.trim()||!Array.isArray(s.blockers)||!Array.isArray(s.evidence))throw Error('Birim özeti geçersiz.');
 const date=s.summary_key.split(':')[1];
 if(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Tarih geçersiz.');
 const id=summaryId(s.summary_key),quote=v=>"'"+JSON.stringify(v).replaceAll("'","''")+"'::jsonb";
 // Tekil anahtar aynı UUID üretir. Tekrar teslim insan kararını veya geçmişi değiştirmez.
 return `with saved as (insert into app_private.reporter_reports(id,period,period_start,period_end,config_version,snapshot) values ('${id}','live','${date}',date '${date}'+1,1,${quote(s)}) on conflict(id) do nothing returning id,snapshot) insert into app_private.reporter_events(report_id,action,payload) select id,'unit_summary_received',snapshot from saved returning report_id;`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(summarySql(JSON.parse(readFileSync(process.argv[2],'utf8'))));
