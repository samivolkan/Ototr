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
export function summaryUpdateSql(s,expectedVersion){
 summarySql(s); // Aynı kimlik ve veri doğrulaması.
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error('Beklenen sürüm geçersiz.');
 const id=summaryId(s.summary_key),value="'"+JSON.stringify(s).replaceAll("'","''")+"'::jsonb";
 // Kilit + sürüm kontrolü: eşzamanlı kararları ezmez; aynı veri tekrarında audit üretmez.
 return `with previous as materialized (select id,version,snapshot from app_private.reporter_reports where id='${id}' and version=${expectedVersion} and snapshot->>'summary_key'='${s.summary_key}' and status='coordinator_pending' and reviewed_at is null for update), saved as (update app_private.reporter_reports r set snapshot=${value},version=r.version+1 from previous p where r.id=p.id and r.version=p.version and r.snapshot is distinct from ${value} returning r.id,r.version,r.snapshot,p.snapshot as previous_snapshot,p.version as previous_version) insert into app_private.reporter_events(report_id,action,payload) select id,'unit_summary_updated',jsonb_build_object('version',version,'snapshot',snapshot,'previous_version',previous_version,'previous_snapshot',previous_snapshot) from saved returning report_id;`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const s=JSON.parse(readFileSync(process.argv[2],'utf8'));
 console.log(process.argv[3]?summaryUpdateSql(s,Number(process.argv[3])):summarySql(s));
}
