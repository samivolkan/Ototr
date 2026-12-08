import {buildPortfolio, caseOwner, decisionHealth} from './portfolio.mjs?v=1.1.0';
import {
  dispatch, demoTime, isOverdue,
} from './model.mjs?v=1.1.0';
import {proofTypes} from './policy.mjs?v=1.1.0';
import {stream, seedDemo, must, moveTo, receive, decide, sourceEvent} from './fixtures.mjs?v=1.1.0';
import {buildReport, reportAction, sendPerformance, exportFile} from './reporting.mjs?v=1.1.0';

const day = '2026-12-08';
const options = {day, period:'day', branch:''};
const hour = 3_600_000;
const at = time => demoTime(day, time);
function check(test, detail) { if (!test) throw Error(detail); }
const through = (count, state = seedDemo()) => stream.slice(0,count).reduce(receive, state);
function accepted(state, id = 'Z-101') {
  const forwarded = must(state, decide(state,id,'branch','forward'));
  return must(forwarded, decide(forwarded,id,'hq','accept'));
}
function caseCommand(state, id, action, fields = {}) {
  return {type:'case', role:'coordinator', id, action, rev:state.cases[id]?.rev, due:state.at + hour,note:'Demo kaynak kanıtı kontrolü.', ...fields};
}
function proof(state, id, fields = {}) {
  const item = state.cases[id];
  return {type:'proof', id, role:item.owner, evidenceType:proofTypes[item.kind], rev:item.rev,
    reference:'KANIT-TEST', note:'Sentetik veri ve kaynak referansı karşılaştırıldı.', ...fields};
}
function report(state) { return buildReport(state, options); }

export const exercises = [
  {id:'standard', title:'Standart ziyaret ve ekspertiz', tags:['inspection'], test() {
    let state = through(8);
    check(report(state).current.completed === 0, 'Bekleyen görüşme kesinleşti.');
    state = accepted(state);
    const remainder = stream.slice(8,24).reduce(receive,state);
    const r = report(remainder);
    check(r.current.completed === 1 && r.current.sale === 1 && r.current.inspection === 1, 'Kesin görüşme veya iş emri yanlış.');
    check(r.current.conversion === 1 && r.current.package10 === 1, 'Paket veya dönüşüm yanlış.');
  }},
  {id:'authority', title:'Yetkisiz karar ve şube sınırı', tags:['branchSla','hqSla','ownership'], test() {
    const state = through(11);
    for (const [role, action, branch] of [['coordinator','accept','nil'],['agent','forward','nil'],['hq','accept','nil'],['branch','forward','gbz']])
      check(!dispatch(state,decide(state,'Z-101',role,action,{branch})).ok,'Yetkisiz işlem kabul edildi.');
    check(state.visits['Z-103'].status === 'hq', 'Şube yöneticisinin kendi sonucu doğrudan merkeze gitmedi.');
    check(!dispatch(state,decide(state,'Z-103','branch','forward')).ok,'Yönetici kendi sonucunu yönlendirdi.');
  }},
  {id:'return', title:'İade, düzeltme, ret ve eski sürüm', tags:['reworkSla','hqSla','invalid'], test() {
    let state = through(8);
    const stale = decide(state,'Z-101','branch','forward');
    state = must(state, decide(state,'Z-101','branch','return'));
    check(!dispatch(state,stale).ok,'Eski onay uygulandı.');
    state = receive(state, sourceEvent('DUZELT-101','result',at('09:18'),{visit:'Z-101',rev:3,outcome:'offer',completedAt:at('09:10'),proof:'NOT-DUZELT-101'}));
    const hq = must(state, decide(state,'Z-101','branch','forward'));
    state = must(hq, decide(hq,'Z-101','hq','reject'));
    check(report(state).current.completed === 0 && report(state).current.rejected === 1,'Ret yanlış yansıdı.');
  }},
  {id:'revised', title:'Kabulden sonra sonuç değişikliği', tags:['invalid'], test() {
    const state = accepted(through(8));
    const revised = receive(state,sourceEvent('DUZELT-102','result',at('09:18'),{
      visit:'Z-101',rev:4,outcome:'interest',completedAt:at('09:10'),proof:'NOT-YENI-101',
    }));
    check(revised.visits['Z-101'].status === 'branch' && report(revised).current.completed === 0,'Değişiklik yeniden onaya dönmedi.');
  }},
  {id:'schedule', title:'Kapasite, erteleme ve gerekçeli iptal', tags:['capacity','visitSla'], test() {
    const state = through(26);
    check(state.visits['Z-102'].status === 'postponed' && state.visits['Z-104'].status === 'cancelled','Plan geçmişi yanlış.');
    check(state.cases['capacity:SLOT-GEBZE'].owner === 'ops' && report(state).current.reported === 2,'İptal veya kapasite yanlış işlendi.');
  }},
  {id:'dedup', title:'Yinelenen ve çelişen kaynak kaydı', tags:['conflict'], test() {
    const state = through(13);
    check(state.visits['Z-101'].rev === 2 && state.events['OLAY-007'].conflicts.length === 1 &&
      state.cases['conflict:OLAY-007'] && state.audit.some(row => row.result === 'tekrar'),'Tekilleştirme ve karantina ayrılmadı.');
    const secondConflict = receive(state, {...stream[12], at:at('09:47')});
    check(secondConflict.events['OLAY-007'].conflicts.length === 1 && secondConflict.cases['conflict:OLAY-007'].rev === 1,'Çelişki tekrarı yeni vaka açtı.');
  }},
  {id:'outage', title:'Kesinti, yeniden oynatma ve mutabakat', tags:['outage'], test() {
    let state = through(16);
    const id = 'outage:OLAY-012';
    check(!state.visits['Z-104'] && state.source.held.length === 2 && !report(state).complete, 'Kesinti raporu açık bıraktı.');
    state = must(state, caseCommand(state,id,'assign'));
    check(!dispatch(state,proof(state,id)).ok,'Kesinti devam ederken kanıt kabul edildi.');
    state = receive(state,stream[16]);
    check(state.visits['Z-104'] && state.cases['complaint:VAKA-104'] && !state.source.held.length && !report(state).complete,'Yeniden oynatma veya koşullu rapor hatası.');
    state = must(state,proof(state,id));
    state = must(state,caseCommand(state,id,'close'));
    check(state.source.gaps[0].verified && report(state).source.gaps.length === 0,'Mutabakat raporu açmadı.');
  }},
  {id:'pricing', title:'İskonto ve hediye yetkisi', tags:['pricing','campaign'], test() {
    const blocked = through(10);
    check(blocked.cases['pricing:GAL-B'].owner === 'hq' && blocked.packages['PAK-101'].gift === 0 &&
      blocked.cases['campaign:PAK-101'],'Standart dışı koşul yetkiliye taşınmadı.');
    check(through(19).packages['PAK-101'].gift === 1,'Yazılı hediye hakkı yansımadı.');
  }},
  {id:'money', title:'Beyan, kısmi tahsilat, iade ve finans tekrarı', tags:['unpaid'], test() {
    const partial = through(9);
    let r = report(partial);
    check(r.current.declared === 500000 && r.current.net === 300000 && r.current.sale === 0,'Finans ve kabul edilmiş satış ayrışmadı.');
    const repeated = receive(partial,{...stream[8],id:'TEKRAR-FIN-101'});
    check(repeated.packages['PAK-101'].collected === 300000,'Aynı finans belgesi iki kez sayıldı.');
    r = report(through(25));
    check(r.current.collected === 500000 && r.current.refunded === 100000 && r.current.net === 400000,'Brüt, iade, net yanlış hesaplandı.');
    const full = through(stream.length);
    check(report(full).current.package20 === 1 && full.packages['PAK-106'].collected === 0,'20’li paket ve ödemesiz beyan karıştı.');
  }},
  {id:'entitlement', title:'Ücretli / hediye bakiye ve tekrar iş emri', tags:['rights'], test() {
    const partial = through(9);
    const denied = receive(partial,sourceEvent('HAK-000','use',at('09:21'),{packageId:'PAK-101',right:'paid',proof:'IS-101-Z'}));
    check(!denied.packages['PAK-101'].used.length,'Kısmi ödeme sonrası hak düştü.');
    const full = through(22);
    check(full.packages['PAK-101'].used.length === 2 && full.cases['rights:PAK-101'],'Bakiye aşımı engellenmedi.');
    const duplicate = receive(full,sourceEvent('HAK-001','use',at('10:52'),{packageId:'PAK-101',right:'paid',proof:'IS-101-B'}));
    check(duplicate.packages['PAK-101'].used.length === 2,'Aynı iş emri farklı türden tekrar kullanıldı.');
  }},
  {id:'contact', title:'Ulaşılamadı, kayıp ve şikâyet', tags:['noContact','lost','complaint'], test() {
    const state = through(stream.length);
    check(state.cases['noContact:Z-105'] && state.cases['lost:Z-107'] && state.cases['complaint:VAKA-104'].priority === 'Kritik','Saha istisnaları devredilmedi.');
    const r = buildReport(state,{...options,branch:'gbz'});
    check(r.current.unavailable === 0 && r.current.branchWait === 3,'Henüz onaylanmamış ulaşılamamalar yanlış hesaplandı.');
    const resolved = accepted(state,'Z-105');
    const a = buildReport(resolved,{...options,branch:'gbz'});
    check(a.current.unavailable === 1 && a.current.completed === 0 && a.current.conversion === null,'Ulaşılamayan görüşme dönüşüm paydasına girdi.');
  }},
  {id:'aging', title:'Gecikme sahibini ayırma ve erteleme', tags:['visitSla','branchSla','hqSla','reworkSla'], test() {
    let state = through(11);
    state = moveTo(state,at('09:45') + 24 * hour);
    for (const [id, owner] of [['branchSla:Z-101','branch'],['hqSla:Z-103','hq']]) {
      check(state.cases[id]?.owner === owner,'Gecikme yanlış role gitti.');
    }
    const id = 'branchSla:Z-101';
    state = must(state,caseCommand(state,id,'defer'));
    state = moveTo(state,state.at + hour);
    check(state.cases[id].status === 'open' && isOverdue(state,state.cases[id]),'Erteleme yeniden açılmadı.');
    state = must(state,decide(state,'Z-101','branch','return'));
    state = moveTo(state,state.at + 29 * hour);
    check(state.cases['reworkSla:Z-101']?.owner === 'field' && state.cases['visitSla:Z-102']?.owner === 'field','Saha veya düzeltme gecikmesi eksik.');
  }},
  {id:'feedback', title:'Gerekçeli atama, kanıt iadesi ve kapanış', tags:['capacity','complaint','ownership','invalid'], test() {
    let state = through(27);
    const id = 'ownership:GAL-H';
    check(!dispatch(state,caseCommand(state,id,'close')).ok,'Kanıtsız kapanış yapıldı.');
    check(!dispatch(state,caseCommand(state,'complaint:VAKA-104','decline')).ok,'Kritik şikâyet kanıtsız kapandı.');
    state = must(state,caseCommand(state,id,'assign'));
    check(!dispatch(state,proof(state,id,{role:'agent'})).ok,'Yanlış rol kanıt sundu.');
    state = must(state,proof(state,id));
    state = must(state,caseCommand(state,id,'rework'));
    state = must(state,proof(state,id,{reference:'KANIT-GAL-2'}));
    state = must(state,caseCommand(state,id,'close'));
    check(state.cases[id].feedback.length === 5 && state.cases[id].status === 'closed','Geri bildirim zinciri eksik.');
  }},
  {id:'source', title:'Yanlış şube ve sıra dışı sürüm', tags:['invalid','inspection','ownership'], test() {
    const state = through(7);
    const after = receive(state,sourceEvent('HATALI-101','result',at('09:16'),{
      branch:'gbz',visit:'Z-101',rev:2,outcome:'lost',completedAt:at('09:10'),proof:'YANLIS-GEBZE',
    }));
    check(after.events['HATALI-101'].status === 'invalid' && after.visits['Z-101'].outcome === 'sale' &&
      !buildReport(after,{...options,branch:'gbz'}).complete && buildReport(after,{...options,branch:'nil'}).complete,'Şube ihlali yanlış işleme veya rapora geçti.');
  }},
  {id:'report', title:'Raportör paketi, inceleme ve revizyon', tags:['target','outage','conflict'], test() {
    const state = through(8);
    check(!reportAction(state,{type:'publish',role:'agent',options}).ok,'Ajan Raportör yerine paket gönderdi.');
    const submitted = reportAction(state,{type:'publish',role:'reporter',options}).state;
    const saved = Object.values(submitted.reports)[0];
    const cmd = {type:'reportReview',role:'coordinator',id:saved.id,rev:saved.rev,action:'acknowledged',note:'Demo paketi kontrol edildi.'};
    const current = accepted(submitted);
    check(!reportAction(current,cmd).ok,'Güncelliğini kaybeden rapor kabul edildi.');
    const revision = reportAction(current,{...cmd,action:'revision'}).state;
    const resubmitted = reportAction(revision,{type:'publish',role:'reporter',options}).state;
    const newReport = Object.values(resubmitted.reports).at(-1);
    const acknowledged = reportAction(resubmitted,{...cmd,id:newReport.id,rev:newReport.rev}).state;
    check(acknowledged.reports[newReport.id].status === 'acknowledged' && resubmitted.reports[saved.id].status === 'superseded','Sürümlü rapor akışı bozuldu.');
    for (const type of ['brief','performance','handoff','learning'])
      check(/sentet[iİ]k.demo/i.test(exportFile(acknowledged.reports[newReport.id],type)), 'Dosyada sentetik kaynak etiketi yok.');
  }},
  {id:'followup', title:'Teklif takibi, termin ve yeni temas planı', tags:['followup'], test() {
    let state = moveTo(through(11),at('09:35') + 48 * hour);
    const id = 'followup:Z-103';
    check(state.cases[id]?.owner === 'field','Geciken teklif takibi görünmedi.');
    state = must(state,caseCommand(state,id,'assign'));
    check(!dispatch(state,proof(state,id,{reference:'TAKIP-NOT-103'})).ok,'Gelecek temas planı olmadan kabul edildi.');
    state = receive(state,sourceEvent('TAKIP-103','followup',state.at,{
      visit:'Z-103',rev:2,due:state.at + 2 * hour,proof:'TAKIP-NOT-103',
    }));
    state = must(state,proof(state,id,{reference:'TAKIP-NOT-103'}));
    state = must(state,caseCommand(state,id,'close'));
    state = moveTo(state,state.at + 2 * hour);
    check(state.cases[id].status === 'open' && state.visits['Z-103'].status === 'hq','Temas süresi veya ayrı onay akışı kayboldu.');
  }},
  {id:'renewal', title:'Ücretli bakiye azaldığında paket yenileme', tags:['renewal','rights'], test() {
    let state = through(20);
    for (let index = 2; index <= 9; index++) state = receive(state,sourceEvent('YENILEME-' + index,'use',at('10:46'),{
      packageId:'PAK-101',right:'paid',proof:'IS-YENI-' + index,
    }));
    const item = state.cases['renewal:PAK-101'];
    check(item?.owner === 'field' && state.packages['PAK-101'].size === 10,'Yenileme fırsatı otomatik pakete dönüştü veya devredilmedi.');
    check(state.packages['PAK-101'].used.length === 9 && state.packages['PAK-101'].gift === 1,'Ücretli ve hediye bakiyesi karıştı.');
  }},
  {id:'portfolio', title:'Galeri hunisi ve iki ayrı ziyaretten tekrar iş', tags:['inspection','followup','renewal'], test() {
    let state = through(stream.length);
    const account = () => buildPortfolio(state,'nil').rows.find(row => row.id === 'GAL-A');
    check(account().work.length === 0 && account().reviews.length === 2,'Bekleyen onaylı iş emri kesin portföye girdi.');
    state = accepted(state,'Z-101');
    check(account().stage === 'inspected' && account().work.length === 1,'İlk ekspertiz doğru aşamaya taşınmadı.');
    state = receive(state,sourceEvent('AYNI-ZIYARET-IS','inspection',state.at,{
      visit:'Z-101',workOrder:'IS-101-YENI',proof:'ERP-IS-101-YENI',completedAt:state.at,
    }));
    check(account().stage === 'inspected' && !account().repeat,'Tek ziyaretteki iki iş tekrar müşteri sayıldı.');
    state = accepted(state,'Z-110');
    check(account().stage === 'repeat' && account().work.length === 3,'İkinci ziyaretin onayı portföye yansımadı.');
    check(!buildPortfolio(state,'gbz').rows.some(row => row.id === 'GAL-A'),'Galeri başka şubeye sızdı.');
  }},
  {id:'territory', title:'Galeri sahipliği, slot çakışması ve yeni plan', tags:['capacity','ownership','invalid'], test() {
    const base = through(42);
    check(base.leads['GAL-A'].branch === 'nil' && base.cases['ownership:GAL-A']?.branch === 'nil','Çakışma mevcut şube sahibini değiştirdi.');
    check(base.events['OLAY-040'].status === 'blocked' && !base.visits['Z-109'] && base.cases['capacity:GAL-R'],'Slot çakışması ile blokaj ayrılmadı.');
    const candidate = buildPortfolio(base,'gbz').rows.find(row => row.id === 'GAL-R');
    check(candidate.stage === 'discovered' && candidate.action.id === 'capacity:GAL-R','Kanıt ve sonraki iş adayla bağlanmadı.');
    const rescheduled = receive(base,sourceEvent('YENI-SLOT-R','fieldPlan',base.at,{
      branch:'gbz',person:'D02',gallery:'GAL-R',visit:'Z-111',due:demoTime('2026-12-10','10:30'),
    }));
    check(rescheduled.visits['Z-111']?.gallery === 'GAL-R','Boş slot kaydedilmedi.');
    const duplicate = receive(rescheduled,sourceEvent('YINE-SLOT-R','fieldPlan',base.at,{
      branch:'gbz',person:'D02',gallery:'GAL-R',visit:'Z-112',due:demoTime('2026-12-10','11:30'),
    }));
    check(!duplicate.visits['Z-112'] && duplicate.events['YINE-SLOT-R'].status === 'invalid','Aynı galeriye ikinci açık ziyaret yaratıldı.');
  }},
  {id:'commercial', title:'Yetkili kampanya kararı, sınır ve kaynakta tek kullanım', tags:['campaign','rights','unpaid'], test() {
    const id = 'campaign:PAK-106';
    let state = through(36);
    const get = (action,patch = {}) => ({type:'commercial',id,rev:state.cases[id].rev,role:'hq',action,
      note:'Belirli galeri ve paket için demo karar.',terms:'Yalnız Gebze ve ilgili paket için.',limit:2,expiresAt:state.at+2*hour,...patch});
    check(!dispatch(state,get('approved')).ok,'Dosya yetkiliye taşınmadan ticari karar verildi.');
    state = must(state,caseCommand(state,id,'escalate'));
    check(!dispatch(state,get('approved',{role:'coordinator'})).ok && !dispatch(state,proof(state,id)).ok,'Koordinatör veya serbest kanıt ticari kararı atladı.');
    state = must(state,get('information'));
    check(state.cases[id].status === 'open' && !state.cases[id].proof,'Ek bilgi talebi kapanışa hazır sayıldı.');
    state = must(state,caseCommand(state,id,'escalate'));
    state = must(state,get('approved'));
    const decision = state.cases[id].decision;
    check(state.cases[id].status === 'proof' && state.packages['PAK-106'].gift === 0,'Yönetim kararı otomatik hak ekledi.');
    const grant = (id, fields = {}) => sourceEvent(id,'gift',state.at,{
      branch:'gbz',packageId:'PAK-106',proof:'HE-GM-DEMO',managementDecision:decision,quantity:2,...fields,
    });
    const rejected = receive(state,grant('HAK-YANLIS',{quantity:3}));
    check(rejected.packages['PAK-106'].gift === 0,'Kararın hediye limiti aşıldı.');
    state = must(state,caseCommand(state,id,'close'));
    state = receive(state,grant('HAK-DOGRU'));
    check(state.packages['PAK-106'].gift === 2,'Yetkili ve doğrulanmış hediye tekil kaydedilmedi.');
    state = receive(state,grant('HAK-TEKRAR',{proof:'DEGISEN-REFERANS'}));
    check(state.packages['PAK-106'].gift === 2,'Aynı yönetim kararı ikinci kez kullanıldı.');
  }},
  {id:'commercial-expiry', title:'İskonto ret, süre aşımı ve eski karar sürümü', tags:['pricing','campaign'], test() {
    const id = 'pricing:GAL-B';
    let state = through(8);
    state = must(state,caseCommand(state,id,'escalate'));
    const cmd = {type:'commercial',id,role:'hq',rev:state.cases[id].rev,action:'approved',note:'Örnek yüzde üst sınırı.',
      terms:'Bir kere ve ilgili galeri.',limit:10,expiresAt:state.at+hour};
    check(!dispatch(state,{...cmd,limit:101}).ok,'Yüzde sınırı geçersiz oranı aldı.');
    const approved = must(state,cmd);
    check(!dispatch(approved,cmd).ok,'Eski ticari karar sürümü ikinci kez işlendi.');
    const expired = moveTo(approved,approved.at+hour);
    check(!dispatch(expired,caseCommand(expired,id,'close')).ok,'Süresi biten ticari kanıtla dosya kapandı.');
    state = must(expired,caseCommand(expired,id,'rework'));
    state = must(state,{...cmd,action:'denied',rev:state.cases[id].rev});
    state = must(state,caseCommand(state,id,'close'));
    check(state.commercial[state.cases[id].decision].status === 'denied' && !Object.hasOwn(state.packages,'GAL-B'),'Ret satış kaydı oluşturdu.');
  }},
  {id:'desk', title:'Koordinatör karar bekleme sahibi ve termin hesabı', tags:['capacity','branchSla','hqSla','complaint'], test() {
    const id = 'capacity:SLOT-GEBZE';
    let state = through(4);
    check(caseOwner(state.cases[id]) === 'coordinator','Yeni dosya Operasyonun gecikmesi olarak açıldı.');
    state = moveTo(state,state.at + hour);
    state = must(state,caseCommand(state,id,'assign'));
    check(caseOwner(state.cases[id]) === 'ops','Atanan dosyanın bekleme rolü geçmedi.');
    state = must(state,proof(state,id));
    check(caseOwner(state.cases[id]) === 'coordinator','Kanıt sunulunca bekleme rolü Koordinatöre dönmedi.');
    state = moveTo(state,state.at + 2 * hour);
    state = must(state,caseCommand(state,id,'close'));
    const stats = decisionHealth(state,'gbz');
    check(stats.medianHours === 1 && stats.closed === 1 && stats.knownClosures === 1 && stats.inSla === 0,'Ortanca veya termin disiplini yanlış.');
  }},
  {id:'target', title:'Dönem sınırı, karşılaştırma ve hedef sapması', tags:['target'], test() {
    const state = through(stream.length);
    const month = buildReport(state,{day,period:'month',branch:'nil'});
    check(month.start === '2026-12-01' && month.end === '2026-12-31' && !month.rows[0].mature && !month.complete,'Açık/eksik aylık dönem yanlış.');
    const data = seedDemo();
    const previous = {day:'2026-12-02',period:'week',branch:'gbz'};
    const first = sendPerformance(data,previous);
    check(first.ok && first.state.cases['target:gbz:week:2026-11-30'],'Olgun dönemde hedef sapması devredilemedi.');
    check(!sendPerformance(first.state,previous).ok && !sendPerformance(data,{...previous,day}).ok,'Yinelenen veya erken hedef alarmı.');
    const beforeCoverage = buildReport(data,{day:'2026-11-02',period:'week'});
    check(!beforeCoverage.comparable && beforeCoverage.comparator === null,'Kaynak kapsamı dışındaki dönem karşılaştırıldı.');
  }},
];

export function runExercise(exercise) {
  try { exercise.test(); return {id:exercise.id, title:exercise.title, passed:true}; }
  catch (error) { return {id:exercise.id, title:exercise.title, passed:false, error:error.message}; }
}
