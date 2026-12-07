export async function officeRpc(name, body){
 let session=null;
 for(const w of [window,window.parent,window.top]){try{session=await w.OTOTRGetERPAuthSession?.();}catch{}if(session?.access_token)break;}
 if(!session?.access_token)throw Error('ERP merkez yönetici oturumu gerekli. ERP üzerinden Raportör ekranını açın.');
 const response=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE',Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)});
 const value=await response.json();if(!response.ok)throw Error(value.message||'Rapor bağlantısı doğrulanamadı.');
 return value;
}
export async function reporterRpc(action='read',payload={},requestId=null){
 const live=action==='generate_live_review';
 const value=await officeRpc(live?'office_reporter_live_review':'office_reporter',
   live?{p_request_id:requestId}:{p_action:action,p_payload:payload,p_request_id:requestId});
 if(value.source!=='office_reporter'||!Array.isArray(value.reports)||!Array.isArray(value.actions))throw Error('Rapor yanıtı doğrulanamadı.');return value;
}
