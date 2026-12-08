import {exercises, runExercise} from './exercises.mjs?v=1.1.0';

export const coachingStates = {
  asked:'Ajan yanıtı bekleniyor', tested:'Koordinatör doğrulaması bekleniyor',
  verified:'Prova doğrulandı', revision:'Ajanın tekrar provası bekleniyor',
};

export function coach(state, command) {
  const deny = error => ({state, ok:false, error});
  const item = state.cases[command.caseId];
  const previous = state.coaching[command.caseId];
  const {role, action} = command;
  const message = String(command.note ?? '').trim();
  const acceptsNote = message.length >= 3 && message.length <= 300;
  if (!item || !item.evidence.length) return deny('Geri bildirim için kaynaklı koordinatör dosyası gerekiyor.');
  if (command.rev !== (previous?.rev || 0)) return deny('Geri bildirim sürümü değişmiş.');
  const next = structuredClone(state);
  const lesson = next.coaching[item.id] ?? {id:item.id, rev:0, evidence:[], trail:[]};
  let logNote = message;
  if (action === 'ask' && role === 'coordinator' && acceptsNote) {
    if (['asked','tested','revision'].includes(lesson.status)) return deny('Açık geri bildirim için mevcut turu tamamla.');
    lesson.status = 'asked';
    lesson.evidence = [...item.evidence];
    lesson.instruction = message;
    delete lesson.response;
  } else if (action === 'replay' && role === 'agent' && ['asked','revision'].includes(lesson.status)) {
    const checks = exercises.filter(exercise => exercise.tags.includes(item.kind)).map(runExercise);
    lesson.status = 'tested';
    lesson.response = {
      checks, caseRev:item.rev,
      nextAction:item.recommendation,
      evidence:[...item.evidence],
    };
    logNote = 'Ajan davranış provası çalıştırıldı. ' + checks.filter(test => test.passed).length + '/' + checks.length + ' başarılı.';
  } else if (['verify','revise'].includes(action) && role === 'coordinator' && acceptsNote && lesson.status === 'tested') {
    if (action === 'verify' && (lesson.response.caseRev !== item.rev || !lesson.response.checks.length || lesson.response.checks.some(check => !check.passed))) {
      return deny('Kanıt veya dosya sürümü değişmiş. Güncel prova iste.');
    }
    lesson.status = action === 'verify' ? 'verified' : 'revision';
    if (action === 'revise') lesson.instruction = message;
  } else return deny('Bu rol veya aşama geri bildirim işlemini yapamaz.');
  lesson.rev++;
  lesson.trail.push({at:next.at, role, action, note:logNote});
  next.coaching[item.id] = lesson;
  next.audit.push({at:next.at, actor:role, result:lesson.status, subject:item.id, message:logNote});
  next.version++;
  return {state:next, ok:true};
}
