import { reviewDecision } from './office-review-model.mjs';
// Read-only coordination projection. Eligibility is not publication authorization.
export function latestReviews(items){const unique=new Map();for(const r of items||[]){if(r?.kind!=='reply'||r.branch_id!=='branch-google-nilufer'||typeof r.id!=='string'||!r.id)continue;const old=unique.get(r.id);if(!old||Number(r.version||0)>Number(old.version||0)||Number(r.version||0)===Number(old.version||0)&&(Date.parse(r.updated_at||r.created_at)||0)>=(Date.parse(old.updated_at||old.created_at)||0))unique.set(r.id,r);}return [...unique.values()];}
export function reviewStage(r){
 const s=r.review_snapshot||{},a=s.ai_analysis||{};
 if(s.rejection)return {group:'action',label:'Düzeltme bekliyor',waiting:'Koordinatör iade gerekçesini inceleyip yeni taslağı değerlendirir.',priority:1};
 if(s.legal_hold)return {group:'action',label:'Hukuki bekletme',waiting:'Koordinatör Hukuk dosyasındaki sonucu takip eder.',priority:1};
 if(s.reply_conflict&&r.status!=='published')return {group:'action',label:'Google yanıtı farklı',waiting:'Google’daki yanıtı doğrulayın ve farkı inceleyin.',priority:0};
 const candidate=r.draft_source==='openai'&&['4','5'].includes(String(s.rating))&&a.requires_human_review===false&&!!a.generation_id&&!s.legal_hold&&!Object.hasOwn(s,'rejection')&&!s.reply_conflict&&!s.manual_replacement;
 if(r.status==='approval_pending')return candidate?{group:'monitoring',label:'Gönderim sırası bekleniyor',waiting:'Otomatik gönderim adayı. Yayın koşulları sunucuda yeniden kontrol edilir; henüz gönderilmedi.',priority:3}:{group:'action',label:'İnsan onayı bekliyor',waiting:'Yanıt taslağını inceleyin; onaylayın veya düzeltme isteyin.',priority:2};
 return ({preparing:{group:'monitoring',label:'Taslak hazırlanıyor',waiting:'Hazırlık sonucu otomatik izleniyor.',priority:4},publishing:{group:'monitoring',label:'Google’a gönderiliyor',waiting:'Gönderim sonucu bekleniyor. Yeniden gönderim yapmayın.',priority:3},publish_unknown:{group:'action',label:'Gönderim sonucu belirsiz',waiting:'Yeniden göndermeden önce Google’daki sonucu doğrulayın.',priority:0},publish_failed:{group:'action',label:r.approved_at?'Gönderim sonucu doğrulanmalı':'Gönderim hatası',waiting:'Hata kaydını inceleyin. Tekrar göndermeden önce mevcut yanıtı kontrol edin.',priority:0},draft_failed:{group:'action',label:'Taslak hazırlanamadı',waiting:'Hazırlık hatasını inceleyin; yanıt taslağını düzeltin.',priority:1}})[r.status]||{group:'action',label:'Durum doğrulanmalı',waiting:'Kaynak kaydını inceleyin; otomatik işlem başlatılmadı.',priority:0};
}
export function approvalOwnerLabel(item, entry) {
 if (item?.status !== 'approval_pending' || reviewStage(item).label !== 'İnsan onayı bekliyor') return '';
 if (entry?.work_item_id !== item.id) return 'Koordinatör kuyruğu';
 const assignee = entry.assigned_approver;
 const roles = { GENERAL_MANAGER: 'Genel Müdür', CEO: 'CEO', GOOGLE_REVIEW_ADMIN: 'Google Yorum Yöneticisi', COORDINATOR: 'Koordinatör' };
 if (assignee && typeof assignee.name === 'string' && assignee.name.trim() &&
     typeof assignee.role === 'string' && assignee.role.trim()) {
   return assignee.name.trim() + ' · ' + (roles[assignee.role] || assignee.role.trim());
 }
 return entry.state === 'management' ? 'Genel Yönetim kuyruğu' : 'Koordinatör kuyruğu';
}

export function openReviewItems(items){
 return latestReviews(items).filter(r=>!['published','reply_preserved','cancelled','superseded','done','archived'].includes(r.status));
}
export function reviewQueue(items){return openReviewItems(items).map(r=>{const stage=reviewStage(r),decision=reviewDecision(r);return {id:'review:'+r.id,recordId:r.id,source:'reviews',from:'REV',to:'COO',title:'Yorum yanıtı · '+(r.review_snapshot?.reviewer_name||'Google kullanıcısı'),state:stage.label,waiting:stage.waiting,group:stage.group,priority:stage.priority,next_action:decision.action,decision_route:decision.route,can_publish:decision.canPublish,version:r.version,at:r.updated_at||r.created_at,status:r.status};}).sort((a,b)=>a.priority-b.priority||(Date.parse(a.at)||0)-(Date.parse(b.at)||0)||a.id.localeCompare(b.id));}
export function queueSnapshot(items,checked,now=Date.now()){const fresh=Number.isFinite(checked)&&checked>0&&now>=checked&&now-checked<=90000;return {known:fresh,checked: fresh?checked:0,rows:fresh?reviewQueue(items):[]};}

export function reviewQueueCounts(rows) {
 const counts={approval:0,draft:0,publication:0,other:0,monitoring:0,automaticFollowup:0,coordinatorAction:0};
 for(const row of rows){
   const automatic=row.group==='monitoring'||row.status==='publish_unknown'||row.status==='preparing'||row.status==='publishing';
   if(automatic)counts.automaticFollowup++;else counts.coordinatorAction++;
   const key=row.group==='monitoring'?'monitoring':
     ['Düzeltme bekliyor','Hukuki bekletme'].includes(row.state)?'other':
     row.state==='Google yanıtı farklı'||['publish_failed','publish_unknown'].includes(row.status)?'publication':
     row.status==='draft_failed'?'draft':row.status==='approval_pending'?'approval':'other';
   counts[key]++;
 }
 return counts;
}
