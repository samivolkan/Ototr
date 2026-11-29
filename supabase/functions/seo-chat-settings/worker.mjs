const checked=r=>{if(r.error)throw Error('DATABASE_ERROR');return r.data;};
export async function runWorker(req,db,env,loadReporting){
 const token=req.headers.get('x-chat-worker')||'';
 if(!token||token.length>256)return {status:401,body:{error:'UNAUTHORIZED'}};
 const config=checked(await db.from('seo_chat_report_cache').select('worker_token_digest,worker_enabled').eq('id','openai').single());
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(!config?.worker_token_digest||digest!==config.worker_token_digest)return {status:401,body:{error:'UNAUTHORIZED'}};
 let body;try{body=await req.json();}catch{return {status:400,body:{error:'INVALID_INPUT'}};}
 if(body?.action!=='worker')return {status:403,body:{error:'WORKER_ACTION_ONLY'}};
 if(!config.worker_enabled)return {status:200,body:{status:'disabled'}};
 const started=new Date().toISOString();
 const update=async value=>checked(await db.from('seo_chat_report_cache').update(value).eq('id','openai'));
 await update({last_worker_attempt_at:started,last_worker_status:'running',last_worker_error:null});
 try{
  const credential=checked(await db.from('seo_api_credentials').select('updated_at').eq('id','openai').maybeSingle());
  if(!credential){await update({last_worker_status:'no_key'});return {status:200,body:{status:'no_key'}};}
  const report=await loadReporting(db,env,credential,'sync');
  if(!report?.lastAttemptAt||Date.parse(report.lastAttemptAt)<Date.parse(started)){
   await update({last_worker_status:'skipped'});return {status:200,body:{status:'skipped'}};
  }
  if(report.lastError)throw Error(report.lastError);
  if(!report.lastSuccessAt||Date.parse(report.lastSuccessAt)<Date.parse(started))throw Error('SYNC_NOT_CONFIRMED');
  await update({last_worker_status:'success',last_worker_success_at:new Date().toISOString(),last_worker_error:null});
  return {status:200,body:{status:'success'}};
 }catch(e){
  const error=/^(ADS_[A-Z_]+(?:_\d{3})?|STORAGE_UNAVAILABLE|CREDENTIAL_CHANGED|SYNC_NOT_CONFIRMED)$/.test(e.message)?e.message:'WORKER_FAILED';
  await update({last_worker_status:'failed',last_worker_error:error});
  return {status:502,body:{status:'failed',error}};
 }
}
