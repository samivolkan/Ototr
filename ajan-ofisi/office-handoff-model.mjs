import {officeStations} from './office-stations-model.mjs?v=legal-desk-visual-1';export const desks=Object.fromEntries(officeStations.map(s=>[s.id,{name:s.name,point:s.point}]));
export function reviewHandoffs(items){return items.filter(r=>{const s=r.review_snapshot||{},a=s.ai_analysis||{};const safe=r.draft_source==='openai'&&['4','5'].includes(String(s.rating))&&a.requires_human_review===false&&!!a.generation_id&&!s.legal_hold&&!Object.hasOwn(s,'rejection')&&!s.reply_conflict;const coordinatorCase=r.review_ops?.state==='coordinator'||Boolean(s.reply_conflict)||(r.status==='publish_failed'&&Boolean(r.approved_at));const unsafeApproval=r.status==='approval_pending'&&!safe;return r.branch_id==='branch-google-nilufer'&&r.kind==='reply'&&(coordinatorCase||unsafeApproval)&&typeof r.id==='string'&&r.id;}).map(r=>({id:'review:'+r.id,source:'reviews',recordId:r.id,from:'REV',to:'COO',title:'Yorum yanıtı · '+(r.review_snapshot?.reviewer_name||'Google kullanıcısı'),state:(r.review_ops?.reason==='moderation'||r.review_snapshot?.reply_conflict)?'Google yanıtı farklı / koruma kararı':'Koordinatör incelemesi',waiting:(r.review_ops?.reason==='moderation'||r.review_snapshot?.reply_conflict)?'Mevcut Google yanıtı kalite kontrolünden geçirilmeli; uygunsa korunarak kapatılır.':'Yanıt taslağını inceleyin; onaylayın veya düzeltme isteyin.',evidence:'Canlı yorum kaydı · '+r.id,version:r.version,receipt:reviewReceipt(r),canReceive:r.status==='approval_pending'&&Number.isSafeInteger(r.version)&&r.version>0&&Boolean(r.reply_text?.trim()),at:r.updated_at||r.created_at,createdAt:r.created_at,updatedAt:r.updated_at,detail:'Bu yön doğrulanmış bir koordinatör vakasını gösterir; yalnız otomatik takipteki yorumlar oka dahil edilmez.'}));}
function legalDocuments(note) {
 const lines = String(note || '').split(/\r?\n/);
 const missing = lines.map(line => line.match(/^\s*Eksik belge\s*:\s*(\S.*)$/iu)?.[1].trim()).filter(Boolean);
 return { missing, known: missing.length > 0 || lines.some(line => /^\s*Belge durumu\s*:\s*tamam\s*$/iu.test(line)) };
}
export function reviewTeamHandoffs(items) {
 const scoped = items.filter(row => row.branch_id === 'branch-google-nilufer' &&
   [row.connection_id,row.location_id,row.review_id].every(value => typeof value === 'string' && value) &&
   typeof row.id === 'string' && row.id);
 const key = row => JSON.stringify([row.connection_id,row.location_id,row.review_id]);
 const replies = new Map(scoped.filter(row => row.kind === 'reply').map(row => [key(row),row]));
 const complaints = new Map(scoped.filter(row => row.kind === 'complaint').map(row => [key(row),row]));
 const destinations = { complaint:'COM', branch:'OPS', legal:'LEGAL' };
 const legalCases = new Map(scoped.filter(row => row.kind==='legal').map(row => [row.id,row]));
 const linkedLegal = row => {
   const entry = legalCases.get(row.review_snapshot?.office_legal_case_id);
   return row.kind==='branch' && entry && key(entry)===key(row) ? entry : null;
 };
 const activeLegalKeys = new Set(scoped.filter(row => row.kind==='legal' && row.status==='open').map(key));
 const transfers = scoped.filter(row => row.status === 'open' && Object.hasOwn(destinations,row.kind) && (row.kind === 'legal' || replies.has(key(row)) || linkedLegal(row))).map(row => {
   const reply = replies.get(key(row));
   const complaint = complaints.get(key(row));
   const legal = linkedLegal(row);
   const branch = row.branch_name || 'Bursa Nilüfer';
   const linkedComplaint = row.kind === 'branch' && Boolean(complaint && row.note?.includes('Şikâyet '+complaint.id+' ·'));
   const type = {complaint:'Müşteri şikâyeti',branch:'Şube inceleme görevi',legal:'Hukuk incelemesi'}[row.kind];
   return {
     id:'review-task:'+row.id, source:'reviewTasks', recordId:row.id, reviewRecordId:reply?.id || null,
     complaintRecordId:linkedComplaint ? complaint.id : null,
     legalRecordId:legal?.id || null,
     from:legal ? 'LEGAL' : linkedComplaint ? 'COM' : 'REV', to:destinations[row.kind], title:type+' · '+branch,
     state:row.kind === 'legal' && reply?.review_snapshot?.legal_hold === true ? 'Yayın bekletiliyor' : 'Açık ekip görevi',
     ...(row.kind === 'legal' ? {
       documents:legalDocuments(row.note),
       publicationHold:reply ? reply.review_snapshot?.legal_hold === true : null,
       fileHold:row.review_snapshot?.legal_hold === true,
     } : {}),
     waiting:row.kind === 'branch' ? branch+' şube kuyruğu' : desks[destinations[row.kind]].name+' kuyruğu',
     evidence:'ERP '+type.toLocaleLowerCase('tr-TR')+' kaydı · '+row.id,
     at:row.created_at, detail:row.note || 'İşlem notu kaydedilmemiş.',
   };
 });
 const holds = [...replies.values()].filter(reply => reply.status !== 'published' &&
   reply.review_snapshot?.legal_hold === true && !activeLegalKeys.has(key(reply))).map(reply => ({
   id:'review-hold:'+reply.id, source:'reviewTasks', recordId:reply.id, reviewRecordId:reply.id,
   from:'REV',to:'LEGAL',title:'Yayın bekletmesi · '+(reply.branch_name || 'Bursa Nilüfer'),
   state:'Yayın bekletiliyor',waiting:'Hukuk Ajanı kuyruğu',publicationHold:true,
   documents:legalDocuments(''),at:reply.updated_at,
   evidence:'ERP yanıt kaydı · '+reply.id,detail:'Yanıt kaydında hukuki bekletme açık. Bağlı açık hukuk sevki bulunamadı.',
 }));
 const followups = scoped.filter(row => row.kind==='legal' && row.status==='open').flatMap(row => {
   const requests = row.review_snapshot?.office_legal_followups;
   if (!requests || typeof requests !== 'object' || Array.isArray(requests)) return [];
   return ['COM','REV'].filter(team => typeof requests[team]==='string' && requests[team].trim()).map(team => ({
     id:'legal-followup:'+row.id+':'+team, source:'reviewTasks', recordId:row.id,
     legalRecordId:row.id, reviewRecordId:replies.get(key(row))?.id || null,
     from:'LEGAL', to:team, title:'Hukuk · Belge talebi · '+(row.branch_name || 'Bursa Nilüfer'),
     state:'Belge ve kayıt bekleniyor',waiting:desks[team].name+' kuyruğu',
     at:row.updated_at, evidence:'ERP Hukuk dosyası · '+row.id, detail:requests[team],
   }));
 });
 return [...transfers, ...holds, ...followups];
}
export function reviewHandoffHistory(item, operation, now = Date.now(), queueEntry = null) {
  const current = operation?.work_item_id === item.recordId ? operation : null;
  const queue = queueEntry?.work_item_id === item.recordId ? queueEntry : null;
  const state = queue?.state || current?.state;
  const owner = { COO_01: 'Koordinatör (COO-01)', GENERAL_MANAGER: 'Genel Yönetim', REV_01: 'Yorumlar (REV-01)' };
  const role = state === 'management' ? owner.GENERAL_MANAGER
    : state === 'automatic' ? owner.REV_01
    : state === 'coordinator' ? owner.COO_01 : 'Koordinatör kuyruğu';
  const decision = state === 'management' ? 'Yönetim kararını ver veya dosyayı koordinatöre iade et.'
    : state === 'automatic' ? 'Otomatik takip sonucunu bekle.'
    : item.waiting;
  const validAt = at => Number.isFinite(Date.parse(at)) && Date.parse(at) <= now;
  const queueEventLabels = {
    coordinator_assigned: 'Koordinatöre atandı',
    retry_exhausted: 'Deneme sınırı doldu, koordinatöre aktarıldı',
    management_requested: 'Yönetim kararı istendi',
    management_returned: 'Koordinatöre iade edildi',
    approval_pending: 'Yanıt taslağı onay kuyruğuna girdi',
  };
  const queuedAt = queue && validAt(queue.queued_at) ? queue.queued_at : null;
  const queueLabel = queuedAt ? queueEventLabels[queue.queue_event] || 'Karar kuyruğuna giriş' : null;
  const events = [
    { label: queueLabel, at: queuedAt },
    { label: 'Yorum iş kaydı oluşturuldu', at: item.createdAt },
    { label: 'Operasyon dosyası açıldı', at: current?.opened_at },
    { label: 'Son operasyon denemesi', at: current?.last_attempt_at },
    { label: 'İş kaydı son güncellendi', at: item.updatedAt },
    { label: 'Koordinatör alındısı kaydedildi', at: item.receipt?.received_at },
  ].filter(event => validAt(event.at)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { role, decision, events, queuedAt, queueLabel, openedAt: validAt(current?.opened_at) ? current.opened_at : null };
}
export function reviewReceipt(row) {
  const receipt = row.review_snapshot?.coordinator_receipt;
  if (!receipt || !Number.isSafeInteger(row.version) || receipt.version !== row.version ||
      typeof receipt.received_by !== 'string' || !receipt.received_by || !Number.isFinite(Date.parse(receipt.received_at))) return null;
  return receipt;
}
export function financeHandoffs(s){if(!Array.isArray(s?.finance_items)||!Number.isFinite(Date.parse(s.checked_at)))throw Error('Tekil Finans devir kayıtları doğrulanamadı.');return s.finance_items.filter(r=>typeof r.id==='string'&&r.id&&typeof r.franchise_case_id==='string'&&r.franchise_case_id&&['pending','processing','failed','dead_letter'].includes(r.status)).map(r=>({id:'finance:'+r.id,source:'franchise',recordId:r.id,from:'FRA',to:'FIN',title:'Franchise dosyası · '+r.franchise_case_id.slice(0,8),state:{pending:'Teknik devir sırası',processing:'Teknik devir işleniyor',failed:'Devir hatası',dead_letter:'Tekrar deneme durmuş'}[r.status],waiting:['failed','dead_letter'].includes(r.status)?'Franchise–Finans entegrasyon sorumlusu':'Finans entegrasyon kuyruğu',evidence:'franchise_integration_outbox · '+r.id,at:r.created_at,detail:'Dosya: '+r.franchise_case_id+' · Kaynaktaki teknik aktarım kaydıdır. Finans çalışanının kabulü veya tahsilatın tamamlandığı anlamına gelmez.'}));}
// Enable a source only after its production handoff integration is accepted.
export const liveHandoffSources=Object.freeze({reviews:true,reviewTasks:true,reporter:false,franchise:false});
export function activeHandoffs(sources,now=Date.now()){const result=new Map();for(const s of Object.values(sources)){if(s.status!=='verified'||!Number.isFinite(s.checked)||now-s.checked<0||now-s.checked>90000)continue;for(const r of s.rows||[]){if(liveHandoffSources[r.source]!==true||!r.id||!r.recordId||!desks[r.from]||!desks[r.to]||r.from===r.to||!r.evidence||r.demo)continue;result.set(r.id,r);}}return [...result.values()];}
export function routes(rows){const grouped=new Map();for(const r of rows){const key=r.from+'>'+r.to;if(!grouped.has(key))grouped.set(key,{key,from:r.from,to:r.to,items:[]});grouped.get(key).items.push(r);}return [...grouped.values()];}
export const coordinatorPaths={"HR":"M 24 30 C24 34 35 32 39 36 L42 39","FIN":"M 42 30 C42 33 45 35 46 37","FRA":"M 60 30 C60 33 56 35 55 37","PERF":"M 78 30 C78 34 67 32 63 36 L59 40","GUARD":"M 32 51 Q35 51 36 51","TASK":"M 69 51 Q66 51 64 51","REV":"M 5 82 C3 73 6 64 15 63 C23 60 31 61 37 57","OPS":"M 40 89 C44 88 43 72 44 65 L45 61","SALE":"M 60 82 C63 72 61 68 54 62","COM":"M 77 82 C81 71 76 65 59 60","SEO":"M 95 82 C98 71 94 61 79 60 Q68 59 63 56"};
function reversePath(path){const parts=[...path.matchAll(/([MCQL])([^MCQL]+)/g)].map(m=>({cmd:m[1],n:m[2].trim().split(/\s+/).map(Number)}));let point=parts.shift().n;const segments=parts.map(p=>{const start=point;point=p.n.slice(-2);return {...p,start,end:point}});return 'M '+point.join(' ')+' '+segments.reverse().map(p=>p.cmd+' '+(p.cmd==='C'?[...p.n.slice(2,4),...p.n.slice(0,2),...p.start]:p.cmd==='Q'?[...p.n.slice(0,2),...p.start]:p.start).join(' ')).join(' ');}
export function routePath(from,to){if(to==='COO'&&coordinatorPaths[from])return coordinatorPaths[from];if(from==='COO'&&coordinatorPaths[to])return reversePath(coordinatorPaths[to]);const [x,y]=desks[from].point,[xx,yy]=desks[to].point;const cy=Math.abs(y-yy)<10?Math.max(y,yy)+14:(y+yy)/2,cx=(x+xx)/2;
 // Split the same curve at its midpoint so the directional arrow stays visible outside the desk label.
 if(to==='COO'){const ax=(x+cx)/2,ay=(y-2+cy)/2,bx=(cx+xx)/2,by=(cy+yy)/2;return `M ${x} ${y-2} Q ${ax} ${ay} ${(ax+bx)/2} ${(ay+by)/2} Q ${bx} ${by} ${xx} ${yy}`;}
 return `M ${x} ${y-2} Q ${cx} ${cy} ${xx} ${yy}`;}
