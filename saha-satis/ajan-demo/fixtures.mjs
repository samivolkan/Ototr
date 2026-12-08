import {createState, demoTime, dispatch} from './model.mjs?v=1.1.0';

const now = '2026-12-08';
const local = (time, day = now) => demoTime(day, time);
export const sourceEvent = (id, kind, at, fields = {}) => ({id, kind, at, branch:'nil', ...fields});
const plan = (id, visit, at, fields = {}) => sourceEvent(id, 'plan', at, {
  visit, gallery:'GAL-A', person:'D01', due:at + 3_600_000, ...fields,
});
const result = (id, visit, at, outcome, rev = 1, fields = {}) =>
  sourceEvent(id, 'result', at, {visit, rev, outcome, completedAt:at, proof:'NOT-' + id, ...fields});
const issue = (id, signal, at, subject, reason, branch = 'nil') =>
  sourceEvent(id, 'issue', at, {signal, subject, reason, branch, label:reason});

export const stream = [
  plan('OLAY-001','Z-101',local('08:05'),{label:'Nilüfer · demo galeri ziyareti planlandı.'}),
  plan('OLAY-002','Z-102',local('08:10'),{branch:'gbz',person:'D02',gallery:'GAL-G',label:'Gebze · demo galeri ziyareti planlandı.'}),
  plan('OLAY-003','Z-103',local('08:20'),{person:'M01',gallery:'GAL-M',label:'Şube yöneticisinin kendi görüşmesi planlandı.'}),
  issue('OLAY-004','capacity',local('08:30'),'SLOT-GEBZE','Aynı saat için ekspertiz slotu çakıştı.','gbz'),
  sourceEvent('OLAY-005','postpone',local('08:35'),{branch:'gbz',visit:'Z-102',rev:1,due:local('15:00'),reason:'Şube slotu dolu.',label:'Gebze ziyareti 15.00’e ertelendi.'}),
  issue('OLAY-006','pricing',local('08:50'),'GAL-B','Galeri standart dışı iskonto istedi.'),
  result('OLAY-007','Z-101',local('09:10'),'sale',1,{label:'Nilüfer · 10’lu paket beyanlı ziyaret sonucu geldi.'}),
  sourceEvent('OLAY-008','package',local('09:12'),{visit:'Z-101',packageId:'PAK-101',size:10,amount:500000,label:'10’lu paket · 5.000 TL satış beyanı.'}),
  sourceEvent('OLAY-009','payment',local('09:20'),{packageId:'PAK-101',amount:300000,proof:'FIN-101-A',label:'Finans · 3.000 TL kısmi demo tahsilatı.'}),
  sourceEvent('OLAY-010','gift',local('09:25'),{packageId:'PAK-101',quantity:2,proof:'KAMP-101',label:'Yazılı karar bulunmayan hediye talebi geldi.'}),
  result('OLAY-011','Z-103',local('09:35'),'offer',1,{label:'Şube yöneticisinin kendi sonucu doğrudan Genel Merkezde.'}),
  {...result('OLAY-007','Z-101',local('09:10'),'sale'),at:local('09:40'),completedAt:local('09:10'),label:'Aynı kaynak bildirimi tekrar geldi.'},
  {...result('OLAY-007','Z-101',local('09:10'),'lost'),at:local('09:45'),completedAt:local('09:10'),label:'Aynı olayın çelişen içeriği karantinaya alındı.'},
  sourceEvent('OLAY-012','outage',local('10:00'),{label:'Demo kaynak akışı kesildi.'}),
  plan('OLAY-013','Z-104',local('10:15'),{branch:'gbz',person:'D02',gallery:'GAL-H',label:'Kesinti sırasında yeni Gebze planı kuyruğa alındı.'}),
  issue('OLAY-014','complaint',local('10:25'),'VAKA-104','Demo müşteri şikâyeti, kişisel veri içermeyen dosya.','gbz'),
  sourceEvent('OLAY-015','recover',local('10:30'),{label:'Kaynak geri geldi, biriken olaylar yeniden işlendi.'}),
  sourceEvent('OLAY-016','payment',local('10:40'),{packageId:'PAK-101',amount:200000,proof:'FIN-101-B',label:'Finans · 2.000 TL kalan demo tahsilatı.'}),
  sourceEvent('OLAY-017','gift',local('10:42'),{packageId:'PAK-101',quantity:1,proof:'KAMP-101-YAZILI',managementDecision:'GM-KAMP-101',label:'Genel Merkez kaynaklı yazılı demo hediye kararı.'}),
  sourceEvent('OLAY-018','use',local('10:45'),{packageId:'PAK-101',right:'paid',proof:'IS-101-A',label:'Bir ücretli hak kullanımı.'}),
  sourceEvent('OLAY-019','use',local('10:48'),{packageId:'PAK-101',right:'gift',proof:'IS-101-B',label:'Bir hediye hak kullanımı.'}),
  sourceEvent('OLAY-020','use',local('10:50'),{packageId:'PAK-101',right:'gift',proof:'IS-101-C',label:'İkinci hediye denemesi bakiye kontrolüne takıldı.'}),
  sourceEvent('OLAY-021','inspection',local('10:55'),{visit:'Z-101',workOrder:'IS-101-A',proof:'ERP-IS-101-A',completedAt:local('10:54'),label:'Ekspertiz iş emri kaynağı geldi.'}),
  sourceEvent('OLAY-022','inspection',local('11:00'),{visit:'Z-101',workOrder:'IS-101-A',proof:'ERP-IS-101-A',completedAt:local('10:54'),label:'Aynı iş emrinin ikinci olayla sayılması engellendi.'}),
  sourceEvent('OLAY-023','refund',local('11:05'),{packageId:'PAK-101',amount:100000,proof:'FIN-101-I',label:'Finans · 1.000 TL demo iadesi.'}),
  sourceEvent('OLAY-024','cancel',local('11:10'),{branch:'gbz',visit:'Z-104',rev:1,reason:'Galeri randevu istemedi.',label:'Gebze’de yeni plan gerekçeyle iptal edildi.'}),
  issue('OLAY-025','ownership',local('11:15'),'GAL-H','Galeri sahipliği için ikinci şube itirazı geldi.','gbz'),
  result('OLAY-026','Z-102',local('15:30'),'unavailable',2,{branch:'gbz',label:'Ertelenen görüşmede galeriye ulaşılamadı.'}),
  plan('OLAY-027','Z-105',local('16:00'),{branch:'gbz',person:'D02',gallery:'GAL-G',label:'Gebze’de tekrar temas planı.'}),
  result('OLAY-028','Z-105',local('17:00'),'unavailable',1,{branch:'gbz',label:'İkinci ziyarette de ulaşılamadı.'}),
  plan('OLAY-029','Z-106',local('17:10'),{branch:'gbz',person:'D02',gallery:'GAL-O',label:'Gebze’de teklif görüşmesi başladı.'}),
  result('OLAY-030','Z-106',local('18:00'),'sale',1,{branch:'gbz',label:'20’li paket beyanı geldi.'}),
  sourceEvent('OLAY-031','package',local('18:05'),{branch:'gbz',visit:'Z-106',packageId:'PAK-106',size:20,amount:900000,label:'20’li paket · 9.000 TL satış beyanı.'}),
  plan('OLAY-032','Z-107',local('08:15','2026-12-09'),{gallery:'GAL-L',label:'Ertesi gün yeni bir takip planı.'}),
  result('OLAY-033','Z-107',local('09:15','2026-12-09'),'lost',1,{label:'Galeri başka sağlayıcı ile devam etti.'}),
  issue('OLAY-034','campaign',local('10:00','2026-12-09'),'PAK-106','Hediye hakkını kimin kullanacağı ve bitiş tarihi yazılı değil.','gbz'),
  sourceEvent('OLAY-035','lead',local('10:12','2026-12-09'),{gallery:'GAL-A',person:'D01',title:'Demo Galeri A',segment:'dealer',proof:'ADAY-KAYNAK-A',label:'Nilüfer · mevcut galeri aday kaynağıyla eşleşti.'}),
  sourceEvent('OLAY-036','lead',local('10:18','2026-12-09'),{gallery:'GAL-A',branch:'gbz',person:'D02',title:'Demo Galeri A',segment:'dealer',proof:'ADAY-CAKISMA-A',label:'Gebze · aynı galeri adayında sahiplik çakışması.'}),
  sourceEvent('OLAY-037','lead',local('10:23','2026-12-09'),{gallery:'GAL-Q',branch:'gbz',person:'D02',title:'Demo Kandıra Filo',segment:'fleet',proof:'ADAY-KAYNAK-Q',label:'Gebze · filo adayı portföye girdi.'}),
  sourceEvent('OLAY-038','lead',local('10:28','2026-12-09'),{gallery:'GAL-R',branch:'gbz',person:'D02',title:'Demo Yeni Galeri',segment:'independent',proof:'ADAY-KAYNAK-R',label:'Gebze · yeni bağımsız galeri adayı geldi.'}),
  plan('OLAY-039','Z-108',local('11:00','2026-12-09'),{branch:'gbz',person:'D02',gallery:'GAL-Q',due:local('09:30','2026-12-10'),label:'Gebze · ilk filo ziyareti yarına planlandı.'}),
  sourceEvent('OLAY-040','fieldPlan',local('11:12','2026-12-09'),{branch:'gbz',person:'D02',gallery:'GAL-R',visit:'Z-109',due:local('09:45','2026-12-10'),label:'Gebze · aynı danışmanın iki saha planı çakıştı.'}),
  plan('OLAY-041','Z-110',local('13:30','2026-12-09'),{gallery:'GAL-A',due:local('10:20','2026-12-10'),label:'Nilüfer · mevcut galeriden yeni ekspertiz talebi için ziyaret.'}),
  result('OLAY-042','Z-108',local('09:55','2026-12-10'),'offer',1,{branch:'gbz',label:'Gebze · filo adayı için teklif görüşmesi kaydedildi.'}),
  result('OLAY-043','Z-110',local('10:45','2026-12-10'),'sale',1,{label:'Nilüfer · aynı galeriden ikinci ziyaret sonucu geldi.'}),
  sourceEvent('OLAY-044','inspection',local('11:10','2026-12-10'),{visit:'Z-110',workOrder:'IS-110-S',proof:'ERP-IS-110-S',completedAt:local('11:05','2026-12-10'),label:'Nilüfer · ikinci ziyaretin ekspertiz iş emri geldi. Merkez onayı bekleniyor.'}),
];

export function must(state, command) {
  const result = dispatch(state, command);
  if (!result.ok) throw Error(result.error);
  return result.state;
}
export const moveTo = (state, at) => must(state, {type:'clock',role:'feed',at});
export const receive = (state, event) => must(moveTo(state, Math.max(state.at, event.at)), {type:'source',role:'feed',event});

export function decide(state, id, role, action, fields = {}) {
  return {type:'review', role, action, id, rev:state.visits[id]?.rev, branch:state.visits[id]?.branch,
    note:'Sentetik prova kapsamında kaynak kaydı incelendi.', ...fields};
}

export function seedDemo() {
  const entries = [
    ['2026-11-12','nil','D01','interest'], ['2026-11-21','gbz','D02','offer'],
    ['2026-11-28','nil','D01','sale'], ['2026-11-30','nil','D01','interest'],
    ['2026-12-01','gbz','D02','interest'], ['2026-12-02','nil','D01','sale'],
    ['2026-12-03','nil','D01','offer'], ['2026-12-07','gbz','D02','interest'],
  ];
  let state = createState(local('00:00','2026-11-01'));
  for (const [index,[day, branch, person, outcome]] of entries.entries()) {
    const id = 'GECMIS-' + (index + 1);
    const fields = {branch, person, gallery:'GAL-' + id};
    state = receive(state, plan(id + '-P',id,local('09:00',day),fields));
    state = receive(state, result(id + '-R',id,local('10:00',day),outcome,1,{branch}));
    state = must(state, decide(state,id,'branch','forward'));
    state = must(state, decide(state,id,'hq','accept'));
    if (outcome === 'sale') {
      state = receive(state, sourceEvent(id + '-E','inspection',local('11:00',day),{
        branch, visit:id, workOrder:'IS-' + id, proof:'ERP-' + id,completedAt:local('11:00',day),
      }));
    }
  }
  return moveTo(state, local('08:00'));
}

export function nextInput(state, cursor) {
  if (cursor >= stream.length) return {state, cursor};
  return {state:receive(state,stream[cursor]), cursor:cursor + 1};
}
