export function reviewReasons(item){
 if(item.status==='draft_failed')return item.last_error?[item.last_error]:[];
 if(item.status!=='approval_pending')return item.last_error?[item.last_error]:[];
 const s=item.review_snapshot||{},a=s.ai_analysis||{},out=[];
 if(s.legal_hold)out.push('Hukuki bekletme kaydı var; yayın kilitli.');
 if(s.rejection)out.push('Önceki taslak reddedildi: '+(s.rejection.reason||'Gerekçe kayıtta belirtilmemiş.'));
 if(s.reply_conflict)out.push('Google’daki yanıt kayıtlı taslaktan farklı; yeniden inceleme gerekiyor.');
 if(a.requires_human_review===true)out.push('AI değerlendirmesi insan incelemesi istedi.');
 if(item.reply_text?.trim()&&item.draft_source==='manual')out.push('Taslak elle düzenlenmiş; insan onayı gerekiyor.');
 else if(item.draft_source!=='openai')out.push('Otomatik gönderime uygun doğrulanmış AI taslağı değil.');
 if(s.rating!=null&&!['4','5'].includes(String(s.rating)))out.push('Yıldız puanı otomatik gönderimin 4–5 yıldız kapsamı dışında.');
 if(a.requires_human_review!==true&&(a.requires_human_review!==false||!a.generation_id))out.push('Otomatik gönderim için güvenlik değerlendirmesi eksik.');
 if(item.last_error)out.push('Son işlem notu: '+item.last_error);
 return out.length?out:['Kayıtta özel bir insan incelemesi gerekçesi bulunmuyor; süreli gönderim veya genel onay durumu kontrol edilmeli.'];
}
export function reviewComment(comment){
 const text=String(comment??'').trim();
 const original=text.split(/\s*\(Translated by Google\)\s*/i,1)[0].trim();
 return original||text||'Yalnız yıldız değerlendirmesi';
}
export function reviewDecision(item, context={}) {
 const s=item?.review_snapshot||{}, a=s.ai_analysis||{}, rating=Number(s.rating), status=item?.status;
 const transientError=/(timeout|tempor|unavailable|429|5\d\d|provider_error|zaman aşım|bağlantı)/i.test(String(item?.last_error||''));
 if(s.legal_hold) return {route:'management', action:'legal_review', canPublish:false, reason:'Hukuki bekletme var.'};
 if(s.reply_conflict && String(s.current_reply||'').trim()) return {route:'coordinator', action:'preserve_existing_reply', canPublish:false, reason:'Google’daki mevcut yanıt korunmalı.'};
 if(['publish_unknown','publishing'].includes(status) || (status==='publish_failed' && item?.approved_at)) return {route:'coordinator', action:'verify_live_without_publish', canPublish:false, reason:'Gönderim sonucu kesinleşmedi; yeniden yayın yok.'};
 if(s.google_reply_state==='PENDING') return {route:'coordinator', action:'follow_moderation_backoff', canPublish:false, reason:'Google moderasyonu bekleniyor.'};
 if(s.google_reply_state==='REJECTED') return {route:'coordinator', action:'revise_rejected_draft', canPublish:false, reason:'Google yanıtı reddetti; yeni taslak gerekir.'};
 if(status==='draft_failed') return {route:'coordinator', action:transientError?'retry_draft_bounded':'inspect_draft_failure', canPublish:false, reason:item?.last_error||'Taslak üretilemedi.'};
 if(context.liveAvailable===false) return {route:'coordinator', action:'retry_live_read_bounded', canPublish:false, reason:'Canlı Google verisi alınamadı.'};
 if(context.aiAvailable===false) return {route:'coordinator', action:'retry_ai_bounded', canPublish:false, reason:'Yapay zekâ yanıtı alınamadı.'};
 if(!Number.isFinite(rating) || rating<4 || a.requires_human_review===true || s.rejection) return {route:'management', action:'human_decision', canPublish:false, reason:'Yorum politika/itibar incelemesi gerektiriyor.'};
 if(status==='approval_pending' && item?.draft_source==='openai' && a.requires_human_review===false && a.generation_id) return {route:'automatic', action:'safe_publish_after_server_checks', canPublish:true, reason:'Düşük riskli 4–5 yıldızlı yorum.'};
 return {route:'coordinator', action:'inspect_and_route', canPublish:false, reason:'Eksik veya doğrulanmamış kanıt.'};
}
export function reviewActions(item){const s=item?.review_snapshot||{},status=item?.status;
 if(s.reply_conflict)return {editable:false,publish:false,verify:!!item.approved_at&&!!item.approved_by};
 const uncertain=['publishing','publish_unknown'].includes(status)||status==='publish_failed'&&!!item?.approved_at;
 return {editable:['approval_pending','publish_failed','draft_failed'].includes(status)&&!uncertain,
 publish:['approval_pending','publish_failed'].includes(status)&&!!item.reply_text&&!uncertain&&!s.legal_hold&&!s.reply_conflict&&!s.rejection,
 verify:uncertain};
}
export function savePayload(item,text){return {branch_id:item.branch_id,account_id:item.account_id,location_id:item.location_id,review_id:item.review_id,item_id:item.id,expected_version:item.version,reply_text:text.trim(),draft_source:'manual'};}
