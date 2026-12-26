// Süreler dakika, zamanlar ofsetli ISO 8601. Tek referans sunucunun checked_at zamanı.
export function inspect(m, checked_at) {
  const parse = s => typeof s==='string' && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(s) ? Date.parse(s) : NaN;
  const now=parse(checked_at);
  const age = key => (now-parse(m[key]))/60000;
  const valid = key => Number.isFinite(age(key)) && age(key)>=0;
  const exists = k => m[k]!=null;
  const fields=['last_attempt_at','last_completed_at','last_success_at','last_failure_at'];
  const outcome=m.last_outcome;
  const bad = !Number.isFinite(now) || fields.some(k=>exists(k)&&!valid(k)) ||
    !['succeeded','failed','running','never','unknown'].includes(outcome) ||
    (outcome==='never' && fields.some(exists)) ||
    (outcome!=='never' && !exists('last_attempt_at')) ||
    (['succeeded','failed'].includes(outcome) &&
     (!valid('last_completed_at') || age('last_completed_at')>age('last_attempt_at') ||
     age('last_completed_at')!==age(outcome==='failed'?'last_failure_at':'last_success_at')));
  const error = outcome==='failed' || (outcome==='running' && m.last_completed_result==='failed');
  const execution = bad?'unknown':outcome;
  const reasons=[];
  let timing='unknown';
  if(m.enabled===false) timing='paused';
  else if(m.enabled===true && !bad && execution!=='unknown' &&
    [m.cadence,m.success_limit,m.runtime_limit,m.grace].every(Number.isFinite) &&
    m.cadence>0 && m.success_limit>0 && m.runtime_limit>0 && m.grace>=0 &&
    (valid('first_due_at') || (Number.isFinite(parse(m.first_due_at)) && parse(m.first_due_at)>now))) {
    if(execution==='running' && age('last_attempt_at')>m.runtime_limit) reasons.push('runtime');
    if(execution!=='running' && (exists('last_attempt_at')?
       age('last_attempt_at')>m.cadence+m.grace : age('first_due_at')>m.grace)) reasons.push('schedule');
    if(exists('last_success_at')?age('last_success_at')>m.success_limit:
       age('first_due_at')>m.success_limit) reasons.push('success');
    timing=reasons.length?'late':!exists('last_success_at')?'waiting':'on_time';
  }
  const freshness=!valid('source_at')||!(Number.isFinite(m.ttl)&&m.ttl>0)?'unknown':
    age('source_at')>m.ttl?'stale':'fresh';
  // output_at yalnız hedeflenen dönem ve sürümle eşleşen çıktı için gelir.
  const output=!(m.output_required || m.expects_delivery)?'na':!Number.isFinite(parse(m.output_due_at))?'unknown':
    valid('output_at')?'ready':exists('output_at')?'unknown':age('output_due_at')>0?'missing':'waiting';
  const blocked=!Number.isFinite(now)||freshness!=='fresh'||m.coverage!=='complete'||!['ready','na'].includes(output);
  const clear=!blocked && timing==='on_time' && !error && ['running','succeeded'].includes(execution);
  return {execution,error,timing,reasons,freshness,output,blocked,clear};
}

export function rollup(rows){
  const count=fn=>rows.filter(fn).length;
  return {total:rows.length, clear:count(r=>r.clear), errors:count(r=>r.error),
    late:count(r=>r.timing==='late'), unreliable:count(r=>r.blocked),
    stale:count(r=>r.freshness==='stale'),unknown:count(r=>r.freshness==='unknown'),
    pending:count(r=>r.stage==='decision_pending')};
}
export function canPresent(row,readOK) {
  return !!(readOK && !row.blocked && !row.clear && row.risk && row.reviewed &&
    row.question?.trim() && row.stage==='coordinator_pending' && row.owner);
}
export function canDecide(row,readOK,isOwner) {
  return !!(readOK && isOwner && row.stage==='decision_pending' && !row.blocked && row.reviewed && row.question?.trim());
}
