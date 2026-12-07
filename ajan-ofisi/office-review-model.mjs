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
export function reviewActions(item){const s=item?.review_snapshot||{},status=item?.status;
 if(s.reply_conflict)return {editable:false,publish:false,verify:!!item.approved_at&&!!item.approved_by};
 const uncertain=['publishing','publish_unknown'].includes(status)||status==='publish_failed'&&!!item?.approved_at;
 return {editable:['approval_pending','publish_failed','draft_failed'].includes(status)&&!uncertain,
 publish:['approval_pending','publish_failed'].includes(status)&&!!item.reply_text&&!uncertain&&!s.legal_hold&&!s.reply_conflict&&!s.rejection,
 verify:uncertain};
}
export function savePayload(item,text){return {branch_id:item.branch_id,account_id:item.account_id,location_id:item.location_id,review_id:item.review_id,item_id:item.id,expected_version:item.version,reply_text:text.trim(),draft_source:'manual'};}
