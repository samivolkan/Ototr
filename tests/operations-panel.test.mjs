import test from 'node:test';
import assert from 'node:assert/strict';
import {reporterSignals,reviewSignals} from '../ajan-ofisi/operations-panel.mjs';
import {operationsHealth} from '../ajan-ofisi/review-operations.mjs';
const now='2026-12-26T10:30:00+03:00';
const ago=n=>new Date(Date.parse(now)-60000*n).toISOString();
test('legacy last_run never implies a successful run',()=>{
 const p=reporterSignals({active:true,last_run:ago(1)},now);
 assert.match(p.last,/10:29/);
 assert.equal(p.success,'Doğrulanamadı');
 assert.equal(p.failure,'Doğrulanamadı');
 assert.equal(reporterSignals({active:false},now).delay,'Etkin kayıt yok');
});
test('completed run, last error and last success are independent',()=>{
 const p=reporterSignals({active:true,last_run:ago(14),last_success_at:ago(22),last_failure_at:ago(14)},now);
 assert.match(p.delay,/aştı/);assert.match(p.success,/10:08/);assert.match(p.failure,/10:16/);
});
test('a failure can also be late',()=>{
 const h={enabled:true,status:'failed',last_success_at:ago(18)};
 assert.match(operationsHealth(h,now),/hata.*gecikti/);
 assert.match(operationsHealth({...h,last_success_at:null},now),/hata.*doğrulanamadı/);
});
test('fresh execution with stale or absent source is not fresh data',()=>{
 const h={enabled:true,status:'succeeded',last_success_at:ago(1)};
 assert.equal(reviewSignals(h,now).sourceReady,false);
 assert.match(reviewSignals({...h,last_google_success_at:ago(1441)},now).source,/Eski/);
 assert.equal(reviewSignals({...h,last_google_success_at:ago(1440)},now).sourceReady,true);
});
test('paused, invalid and future evidence',()=>{
 assert.equal(reviewSignals({enabled:false,status:'failed'},now).delay,'Duraklatıldı');
 assert.equal(reviewSignals({enabled:true,last_success_at:ago(-1)},now).delay,'Doğrulanamadı');
 assert.equal(reviewSignals({last_google_success_at:ago(-1)},now).sourceReady,false);
 assert.equal(reporterSignals({active:true,last_run:ago(4)},'bad').delay,'Doğrulanamadı');
});
test('gerçek geçmişte eksik anahtar ve boş hata geçmişi aynı sayılmaz',()=>{
 const s={health_version:1,job_found:true,active:true,last_run:ago(2),last_success_at:ago(2),last_status:'succeeded',last_completed_status:'succeeded'};
 assert.equal(reporterSignals(s,now).failure,'Alan gelmedi');
 assert.equal(reporterSignals({...s,last_failure_at:null},now).failure,'Kayıtlı hata yok');
 assert.match(reporterSignals({...s,last_failure_at:ago(15)},now).failure,/Toparlandı/);
 assert.match(reporterSignals({...s,last_success_at:ago(-2)},now).success,/tutarsız/);
});
test('süren deneme, önceki hata ve eski başarı aynı anda görünür',()=>{
 const s=reporterSignals({health_version:1,job_found:true,active:true,last_status:'running',last_completed_status:'failed',last_attempt_at:ago(1),last_success_at:ago(23),last_run:ago(5),last_failure_at:ago(5)},now);
 assert.ok(s.failed && s.late);
 assert.match(s.summary,/Çalışıyor.*Hata.*Gecikti/);
 assert.match(s.attempt,/10:29/);
 assert.match(s.failure,/10:25/);
});
test('günlük teslim, çalışma ve Google kaynağı farklı zamanlardır',()=>{
 const s=reporterSignals({health_version:1,last_run:ago(1),last_success_at:ago(1),latest_daily_at:ago(615),latest_daily_for:'2026-12-25'},now);
 assert.match(s.daily,/25.12.2026 dönemi.*00:15/);
 const h={health_version:1,enabled:true,status:'succeeded',last_google_success_at:ago(1500),last_success_at:ago(3),last_failure_at:ago(30)};
 const signals=reviewSignals(h,now);
 assert.equal(signals.failed,false);assert.equal(signals.sourceReady,false);assert.match(signals.failure,/Toparlandı/);
 assert.equal(reviewSignals({...h,last_failure_at:null},now).failure,'Kayıtlı hata yok');
 assert.equal(reviewSignals({...h,last_google_success_at:null},now).google,'Senkronizasyon kaydı yok');
});
