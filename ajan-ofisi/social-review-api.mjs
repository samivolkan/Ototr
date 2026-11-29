const endpoint='https://bsjkohwbtrfwrqcyhsfz.supabase.co/rest/v1/rpc/social_review';
const messages={ERP_LOGIN_REQUIRED:'ERP oturumu gerekli. Ajan ofisine dönüp yeniden giriş yapın.',SOCIAL_OWNER_REQUIRED:'Bu masa yalnız mevcut karar masası sahibine açıktır.',REVISION_CONFLICT:'İçerik veya karar başka bir cihazda değişti. Listeyi yenileyip güncel sürümü inceleyin.',NOT_FOUND:'İçerik bulunamadı veya bu hesaba ait değil.',CONFIRM_REQUIRED:'Metni, medyayı ve hedefi incelediğinizi işaretleyin.',INVALID_NOTE:'Düzeltme notu gerekli; not en fazla 2000 karakter olabilir.',SECRET_DETECTED:'Notta gizli anahtar bulunuyor. Kaydedilmedi.'};
export async function socialRequest(action='read',payload={},requestId=null){
 let session;
 for(let i=0;i<20;i++){session=await window.OTOTRGetERPAuthSession?.();if(session?.access_token)break;await new Promise(r=>setTimeout(r,250));}
 if(!session?.access_token)throw Error(messages.ERP_LOGIN_REQUIRED);
 let response;try{response=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(20000),headers:{apikey:'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE',Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_payload:payload,p_request_id:requestId})});}catch{throw Error('Sunucu yanıtı alınamadı. Kaydedilmiş olabilir; tekrar karar vermeden önce listeyi yenileyin.');}
 const result=await response.json();if(!response.ok)throw Error(messages[result.message]||(response.status===401?messages.ERP_LOGIN_REQUIRED:'İşlem tamamlanmadı. '+(result.message||response.status)));
 if(result.source!=='social_review'||result.storage!=='server'||result.publisherConnected!==false||result.publicationAuthorized!==false||!Array.isArray(result.posts)||!Array.isArray(result.history))throw Error('Sunucu yanıtı doğrulanamadı.');
 return result;
}
