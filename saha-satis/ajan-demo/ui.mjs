import {buildPortfolio, decisionHealth} from './portfolio.mjs?v=1.1.0';
import {initialDay, version, proofTypes} from './policy.mjs?v=1.1.0';
import {dispatch, demoTime, istDay, upgradeState} from './model.mjs?v=1.1.0';
import {stream, seedDemo, nextInput, moveTo, sourceEvent} from './fixtures.mjs?v=1.1.0';
import {buildReport, exportFile, fileTypes, queue, reportAction, sendPerformance} from './reporting.mjs?v=1.1.0';
import {exercises, runExercise} from './exercises.mjs?v=1.1.0';
import {coach} from './coaching.mjs?v=1.1.0';
import {
  escape, stamp, feedScreen, reviewScreen, portfolioScreen, coordinatorScreen, performanceScreen, reporterScreen, trainingScreen,
} from './screens.mjs?v=1.1.0';

const storageKey = 'ototr-saha-sentetik-demo-v1';
const views = new Set(['akis','portfoy','onaylar','koordinator','performans','raportor','egitim']);
const content = document.querySelector('#workspace');
const status = document.querySelector('#source-status');
const notice = document.querySelector('#notice');
const links = document.querySelectorAll('#views [data-view]');
const initialView = () => views.has(location.hash.slice(1)) ? location.hash.slice(1) : 'akis';

let state;
let timer;
const ui = {
  view:initialView(), cursor:0, playing:false, branch:'', period:'day', day:initialDay, audit:'',
  openOnly:true, showSeed:false, visit:'', caseId:'', reportId:'', account:'', accountQuery:'', accountStage:'', testResults:{},
};

function message(text = '', error = false) {
  notice.hidden = !text;
  notice.classList.toggle('error',error);
  notice.textContent = text;
}

function restore() {
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if ([version,'SAHA-DEMO-1.0'].includes(data?.version) && Number.isInteger(data.cursor) && data.cursor >= 0 && data.cursor <= stream.length &&
        Number.isFinite(data.state?.at) && Array.isArray(data.state?.audit) && data.state.coaching) {
      state = upgradeState(data.state);
      ui.cursor = data.cursor;
      ui.day = istDay(state.at);
      return;
    }
  } catch {
    message('Önceki demo oturumu okunamadı. Yeni oturum açıldı.',true);
  }
  state = seedDemo();
}

function persist() {
  try { sessionStorage.setItem(storageKey,JSON.stringify({version,cursor:ui.cursor,state})); }
  catch { message('Tarayıcı oturum kaydına izin vermedi. Demo bu sekme açıkken devam eder.',true); }
}

const reportOptions = () => ({day:ui.day, period:ui.period, branch:ui.branch});
function render() {
  const oldControl = document.activeElement;
  const restoreControl = content.contains(oldControl) && oldControl.matches('button,select,input')
    ? {...oldControl.dataset} : null;
  const source = !state.source.online ? 'Kesinti · olaylar bekletiliyor'
    : state.source.gaps.some(gap => !gap.verified) ? 'Kaynak açık · mutabakat bekliyor' : 'Demo kaynağı hazır';
  status.innerHTML = `<span>${source}</span><small>Demo saati ${escape(stamp(state.at))} TSİ</small>
    <small>Son kaynak okuması ${escape(stamp(state.source.last))} TSİ</small>`;
  for (const button of links) {
    if (button.dataset.view === ui.view) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  let report;
  if (['performans','raportor'].includes(ui.view)) report = buildReport(state,reportOptions());
  const screens = {
    akis:() => feedScreen(state,ui), onaylar:() => reviewScreen(state,ui),
    portfoy:() => portfolioScreen(state,ui,buildPortfolio(state,ui.branch)),
    koordinator:() => coordinatorScreen(state,ui,queue(state,ui.branch),decisionHealth(state,ui.branch)),
    performans:() => performanceScreen(ui,report),
    raportor:() => reporterScreen(state,ui,report), egitim:() => trainingScreen(state,ui),
  };
  content.innerHTML = screens[ui.view]();
  if (restoreControl && Object.keys(restoreControl).length)
    Array.from(content.querySelectorAll('button,select,input')).find(control =>
      Object.entries(restoreControl).every(([key,value]) => control.dataset[key] === value))?.focus({preventScroll:true});
}

function pause() {
  clearTimeout(timer);
  ui.playing = false;
}

function changeView(view) {
  if (!views.has(view)) return;
  pause();
  ui.view = view;
  if (location.hash !== '#' + view) history.replaceState(null,'','#' + view);
  message();
  render();
}

function step() {
  if (ui.cursor >= stream.length) return;
  const followDay = ui.day === istDay(state.at);
  const next = nextInput(state,ui.cursor);
  state = next.state;
  ui.cursor = next.cursor;
  if (followDay) ui.day = istDay(state.at);
  if (ui.cursor >= stream.length) pause();
}
function play() {
  if (!ui.playing) return;
  step();
  persist();
  render();
  if (ui.playing) timer = setTimeout(play,1600);
  else message('Planlanan kaynak olayları tamamlandı.');
}

function apply(result, success) {
  if (!result.ok) { message(result.error,true); return; }
  state = result.state;
  persist();
  render();
  message(success);
}

function download(id,key) {
  const item = state.reports[id];
  if (!item || !Object.hasOwn(fileTypes,key)) return;
  const [suffix,type] = fileTypes[key];
  const url = URL.createObjectURL(new Blob([exportFile(item,key)],{type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = id.replaceAll(':','-') + '-' + suffix;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),5000);
}

const clickActions = {
  play() {
    if (ui.playing) { pause(); render(); message('Demo veri akışı durdu.'); return; }
    ui.playing = true;
    message('Demo verileri sırayla geliyor.');
    play();
  },
  step() {
    pause();
    step();
    persist();
    render();
    message(ui.cursor ? stream[ui.cursor - 1].label || 'Olay işlendi.' : 'Yeni olay bulunmuyor.');
  },
  advance() {
    pause();
    const followDay = ui.day === istDay(state.at);
    const target = state.at + 24 * 3_600_000;
    while (stream[ui.cursor]?.at <= target) step();
    state = moveTo(state,target);
    if (followDay) ui.day = istDay(target);
    persist(); render(); message('Demo saati 24 saat ilerledi. Gecikmeler ve terminler güncellendi.');
  },
  reset() {
    if (!confirm('Bu sekmedeki sentetik kararlar, raporlar ve eğitim geçmişi sıfırlansın mı?')) return;
    pause();
    state = seedDemo();
    Object.assign(ui,{cursor:0,day:initialDay,period:'day',branch:'',caseId:'',visit:'',reportId:'',account:'',accountQuery:'',accountStage:'',audit:'',testResults:{},openOnly:true,showSeed:false});
    persist(); render(); message('Demo oturumu sıfırlandı.');
  },
  visit(button) { ui.visit = button.dataset.id; message(); render(); },
  case(button) { ui.caseId = button.dataset.id; message(); render(); },
  account(button) { ui.account = button.dataset.id; message(); render(); },
  goCase(button) {
    const item = state.cases[button.dataset.id];
    if (!item) return;
    ui.caseId = item.id;
    ui.branch = item.branch;
    changeView('koordinator');
  },
  goVisit(button) {
    const visit = state.visits[button.dataset.id];
    if (!visit) return;
    ui.visit = visit.id;
    ui.branch = visit.branch;
    if (!visit.id.startsWith('Z-')) ui.showSeed = true;
    changeView('onaylar');
  },
  report(button) { ui.reportId = button.dataset.id; message(); render(); },
  auditSubject(button) { ui.audit = button.dataset.id; changeView('akis'); },
  clearAudit() { ui.audit = ''; render(); },
  performance() { apply(sendPerformance(state,reportOptions()),'Yeni hedef sapması Koordinatöre iletildi.'); },
  publish() {
    const result = reportAction(state,{type:'publish',role:'reporter',options:reportOptions()});
    if (result.ok) ui.reportId = Object.keys(result.state.reports).at(-1);
    apply(result,'Rapor paketi demo Koordinatör kuyruğuna iletildi.');
  },
  download(button) { download(button.dataset.id,button.dataset.file); },
  exercise(button) {
    const test = exercises.find(exercise => exercise.id === button.dataset.id);
    if (!test) return;
    const result = runExercise(test);
    ui.testResults[test.id] = result;
    render();
    message(result.title + (result.passed ? ' geçti.' : ' başarısız oldu.'),!result.passed);
  },
  allExercises() {
    const tests = exercises.map(runExercise);
    ui.testResults = Object.fromEntries(tests.map(result => [result.id,result]));
    const passed = tests.filter(test => test.passed).length;
    render();
    message(passed + '/' + tests.length + ' bağımsız senaryo geçti.',passed !== tests.length);
  },
};

document.addEventListener('click',event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.view) changeView(button.dataset.view);
  else if (Object.hasOwn(clickActions,button.dataset.action)) clickActions[button.dataset.action](button);
});

content.addEventListener('change',event => {
  const control = event.target;
  const value = control.value;
  switch (control.dataset.filter) {
    case 'branch': ui.branch = value; break;
    case 'period': ui.period = value; break;
    case 'day': if (value && control.checkValidity()) ui.day = value; else { control.value = ui.day; return; } break;
    case 'queue': ui.openOnly = value === 'open'; break;
    case 'history': ui.showSeed = value === 'with'; break;
    case 'accountStage': ui.accountStage = value; break;
    default: return;
  }
  message();
  render();
});

content.addEventListener('submit',event => {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  const values = new FormData(form,event.submitter);
  const {id,rev,role,branch} = form.dataset;
  const action = values.get('action') || form.dataset.action;
  const note = String(values.get('note') ?? '').trim();
  const command = {id,rev:Number(rev),action,note,type};
  if (type === 'audit') {
    pause();
    ui.audit = String(values.get('query') || '').trim();
    render();
    return;
  }
  if (type === 'accountSearch') {
    ui.accountQuery = String(values.get('query') || '').trim();
    render();
    return;
  }
  if (type === 'fieldPlan') {
    const local = String(values.get('when')).split('T');
    const due = local.length === 2 ? demoTime(local[0],local[1]) : NaN;
    if (!Number.isSafeInteger(due) || due <= state.at) { message('Demo saatinden sonraki bir ziyaret zamanı seçin.',true); return; }
    const visit = 'Z-PL-' + (state.version + 1);
    const code = 'PLAN-' + visit;
    const event = sourceEvent(code,'fieldPlan',state.at,{
      branch, gallery:id, person:values.get('person'), visit, due, label:'Saha planı · ' + note,
    });
    const result = dispatch(state,{type:'source',role:'feed',event});
    const outcome = result.state.events[code]?.status;
    apply(result,outcome === 'received' ? 'Demo ziyaret planı aday kaydına işlendi.' :
      outcome === 'held' ? 'Ziyaret planı kaynak kesintisi sırasında bekletiliyor.' :
        outcome === 'blocked' ? 'Plan çakıştı. Koordinatöre kapasite dosyası açıldı.' : 'Plan kaynak incelemesine alındı.');
    return;
  }
  if (type === 'review') {
    apply(dispatch(state,{...command,role,branch}),'Demo ziyaret kararı işlem izine yazıldı.');
  } else if (type === 'adjust') {
    const visit = state.visits[id];
    const code = 'DUZ-' + id + '-' + rev;
    const event = sourceEvent(code,'result',state.at,{
      visit:id, branch:visit.branch, rev:Number(rev), outcome:values.get('outcome'), completedAt:visit.completedAt, proof:'NOT-' + code,
      label:'Saha düzeltmesi · ' + note,
    });
    const result = dispatch(state,{type:'source',role:'feed',event});
    const sourceStatus = result.state.events[code]?.status;
    apply(result,sourceStatus === 'held' ? 'Kaynak kesintisi nedeniyle düzeltme bekletiliyor.' :
      sourceStatus === 'received' ? 'Yeni sonuç sürümü onay akışına alındı.' : 'Düzeltme kaynağı incelemeye alındı.');
  } else if (type === 'followup') {
    const visit = state.visits[id];
    const code = 'TAKIP-' + id + '-' + (state.version + 1);
    const event = sourceEvent(code,'followup',state.at,{
      visit:id,branch:visit.branch,rev:Number(rev),due:state.at + Number(values.get('hours')) * 3_600_000,
      proof:String(values.get('ref') || '').trim().toUpperCase(),label:'Galeri takip planı · ' + note,
    });
    const result = dispatch(state,{type:'source',role:'feed',event});
    const sourceStatus = result.state.events[code]?.status;
    apply(result,sourceStatus === 'received' ? 'Sonraki galeri teması planlandı.' :
      sourceStatus === 'held' ? 'Takip planı kesinti kuyruğuna alındı.' : 'Takip planı kaynak incelemesine alındı.');
  } else if (type === 'case') {
    const hours = Number(values.get('hours'));
    apply(dispatch(state,{...command,role:'coordinator',due:state.at + hours * 3_600_000}),'Koordinatör kararı ve gerekçesi kaydedildi.');
  } else if (type === 'proof') {
    apply(dispatch(state,{...command,role,evidenceType:proofTypes[state.cases[id]?.kind],reference:String(values.get('ref') || '').trim().toUpperCase()}),
      'Sorumlunun kanıtı Koordinatör incelemesine alındı.');
  } else if (type === 'commercial') {
    const result = dispatch(state,{
      ...command,role:'hq',action:values.get('action'),limit:Number(values.get('limit')),
      expiresAt:state.at + Number(values.get('hours')) * 3_600_000,terms:String(values.get('terms') || '').trim(),
    });
    apply(result,'Genel Merkez kararı demo işlem izine kaydedildi.');
  } else if (type === 'commercialGift') {
    const decision = state.commercial[id];
    const pkg = state.packages[form.dataset.package];
    if (!decision || !pkg) { message('Güncel paket ve karar kaydı gerekir.',true); return; }
    const event = sourceEvent('HE-OLAY-' + (state.version + 1),'gift',state.at,{
      packageId:pkg.id,branch:pkg.branch,quantity:decision.limit,proof:'HE-' + decision.id,managementDecision:decision.id,
      label:'Genel Merkez kararıyla demo hediye hakkı.',
    });
    const result = dispatch(state,{type:'source',role:'feed',event});
    const outcome = result.state.events[event.id]?.status;
    apply(result,outcome === 'received' ? 'Hediye hakkı demo paket defterine işlendi.' :
      outcome === 'held' ? 'Hediye işlemi kesintide bekliyor.' : 'Hediye işlemi dayanak kontrolünde durduruldu.');
  } else if (type === 'reportReview') {
    apply(reportAction(state,{...command,role:'coordinator'}),'Rapor değerlendirmesi kaydedildi.');
  } else if (type === 'coaching') {
    apply(coach(state,{...command,caseId:id,role:action === 'replay' ? 'agent' : 'coordinator'}),
      'Eğitim turu güncellendi.');
  }
});

addEventListener('hashchange',() => changeView(initialView()));
restore();
render();
