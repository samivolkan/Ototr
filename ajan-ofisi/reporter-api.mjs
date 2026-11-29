export async function reporterRpc(action='read',payload={},requestId=null){
 let session=null;
 for(const w of [window,window.parent,window.top]){try{session=await w.OTOTRGetERPAuthSession?.();}catch{}if(session?.access_token)break;}
 if(!session?.access_token)throw Error('ERP merkez yönetici oturumu gerekli. ERP üzerinden Raportör ekranını açın.');
 const live=action==='generate_live_review';
 const response=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/rest/v1/rpc/'+(live?'office_reporter_live_review':'office_reporter'),{method:'POST',headers:{apikey:'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE',Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(live?{p_request_id:requestId}:{p_action:action,p_payload:payload,p_request_id:requestId}),cache:'no-store',signal:AbortSignal.timeout(20000)});
 const value=await response.json();if(!response.ok)throw Error(value.message||'Rapor bağlantısı doğrulanamadı.');
 if(value.source!=='office_reporter'||!Array.isArray(value.reports)||!Array.isArray(value.actions))throw Error('Rapor yanıtı doğrulanamadı.');return value;
}
