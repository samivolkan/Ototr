const checked=r=>{if(r.error)throw Error('DATABASE_ERROR');return r.data;};
const metrics=['impressions','clicks','spend','ctr','cpc','cpm','conversions'];
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function decryptCredential(value,master){
 const [version,iv,data]=value.split('.');if(version!=='v1'||!iv||!data||!master)throw Error('STORAGE_UNAVAILABLE');
 const material=await crypto.subtle.importKey('raw',bytes(master),'HKDF',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new TextEncoder().encode('ototr-seo-chat-v1'),info:new TextEncoder().encode('openai-api-credential')},material,{name:'AES-GCM',length:256},false,['decrypt']);
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:new TextEncoder().encode('ototr-primary:openai')},key,bytes(data)));
}
export function normalizeMetrics(row){
 const result={};for(const field of metrics){const raw=row[field];if(raw==null){result[field]=null;continue;}if((typeof raw!=='number'&&typeof raw!=='string')||raw==='')throw Error('ADS_INVALID_METRICS');const value=Number(raw);if(!Number.isFinite(value)||value<0)throw Error('ADS_INVALID_METRICS');if(['impressions','clicks'].includes(field)&&!Number.isSafeInteger(value))throw Error('ADS_INVALID_METRICS');result[field]=value;}return result;
}
export async function fetchReport(secret,fetcher=fetch,now=new Date()){
 async function get(path,phase){
  const response=await fetcher('https://api.ads.openai.com/v1'+path,{method:'GET',headers:{Authorization:'Bearer '+secret,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error(`ADS_${phase}_${response.status}`);return response.json();
 }
 async function pages(path,params,phase){
  const rows=[],cursors=new Set();
  for(let page=0;page<10;page++){
   const result=await get(path+'?'+params,phase);
   if(!Array.isArray(result.data)||typeof result.has_more!=='boolean')throw Error('ADS_INVALID_RESPONSE');
   rows.push(...result.data);if(!result.has_more)return rows;
   if(typeof result.last_id!=='string'||!result.last_id||cursors.has(result.last_id))throw Error('ADS_INCOMPLETE_REPORT');
   cursors.add(result.last_id);params.set('after',result.last_id);
  }throw Error('ADS_INCOMPLETE_REPORT');
 }
 const account=await get('/ad_account','ACCOUNT');
 if(typeof account.id!=='string'||!account.id.startsWith('adacct_')||!(/^[A-Z]{3}$/.test(account.currency_code))||typeof account.timezone!=='string')throw Error('ADS_INVALID_ACCOUNT');
 const end=new Intl.DateTimeFormat('en-CA',{timeZone:account.timezone}).format(now);
 const start=new Date(Date.parse(end+'T12:00:00Z')-29*86400000).toISOString().slice(0,10);
 const campaigns=await pages('/campaigns',new URLSearchParams({limit:'500',order:'asc'}),'CAMPAIGNS');
 const ids=new Set();
 const inventory=campaigns.map(c=>{if(typeof c.id!=='string'||!c.id.startsWith('cmpn_')||ids.has(c.id))throw Error('ADS_INVALID_CAMPAIGNS');ids.add(c.id);return {id:c.id,name:String(c.name||c.id).slice(0,1000),status:String(c.status||'unknown'),startTime:c.start_time??null,endTime:c.end_time??null,budgetMicros:c.budget?.lifetime_spend_limit_micros!=null&&Number.isSafeInteger(Number(c.budget.lifetime_spend_limit_micros))&&Number(c.budget.lifetime_spend_limit_micros)>=0?Number(c.budget.lifetime_spend_limit_micros):null};});
 const insights=async(level,granularity)=>{
  const params=new URLSearchParams({aggregation_level:level,time_granularity:granularity,limit:'2000',attribution_window_days:'30',view_through_attribution_window_days:'1',attribution_time_basis:'ad_event_time'});
  params.append('time_ranges[]',JSON.stringify({type:'date_range',since:start,until:end,timezone:account.timezone}));
  for(const field of [level+'_id',...(level==='campaign'?['campaign_name']:[]),...(granularity==='daily'?['readable_time']:[]),...metrics])params.append('fields[]',field);
  params.append('includes[]','zero_impression_items');return pages('/ad_account/insights',params,'INSIGHTS');
 };
 const totals=await insights('ad_account','none');if(totals.length>1)throw Error('ADS_INVALID_TOTALS');
 const summary=await insights('campaign','none'),daily=await insights('campaign','daily');
 const seen=new Set();
 const normalize=(rows,isDaily)=>rows.map(r=>{
  if(typeof r.campaign_id!=='string'||!ids.has(r.campaign_id))throw Error('ADS_CAMPAIGN_SCOPE_MISMATCH');
  const date=isDaily?r.readable_time:null;if(isDaily&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<start||date>end||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date))throw Error('ADS_INVALID_DATE');
  const identity=r.campaign_id+':'+(date||'total');if(seen.has(identity))throw Error('ADS_DUPLICATE_ROW');seen.add(identity);
  return {campaignId:r.campaign_id,date,...normalizeMetrics(r)};
 });
 return {source:'OpenAI Ads API',syncedAt:now.toISOString(),start,end,account:{id:account.id,name:String(account.name||account.id),currency:account.currency_code,timezone:account.timezone,status:account.status||'unknown'},attribution:{clickDays:30,viewDays:1,timeBasis:'ad_event_time'},campaigns:inventory,totals:totals.length?normalizeMetrics(totals[0]):null,summary:normalize(summary,false),daily:normalize(daily,true)};
}
export async function loadReporting(db,env,credential,action,fetcher=fetch){
 const read=async()=>checked(await db.from('seo_chat_report_cache').select('payload,credential_updated_at,last_attempt_at,last_success_at,last_error').eq('id','openai').single());
 let state=await read();const current=()=>state.credential_updated_at===credential.updated_at;
 if(action==='sync'||!state.last_attempt_at||!current()){
  const claimed=checked(await db.rpc('claim_seo_chat_sync',{p_credential_updated_at:credential.updated_at}));
  if(claimed){
   try{
    const stored=checked(await db.from('seo_api_credentials').select('encrypted_value,updated_at').eq('id','openai').single());
    if(stored.updated_at!==credential.updated_at)throw Error('CREDENTIAL_CHANGED');
    const secret=await decryptCredential(stored.encrypted_value,env('GOOGLE_TOKEN_ENCRYPTION_KEY'));
    const payload=await fetchReport(secret,fetcher);
    checked(await db.from('seo_chat_report_cache').update({payload,last_success_at:payload.syncedAt,last_error:null,lease_until:null}).eq('id','openai').eq('credential_updated_at',credential.updated_at));
   }catch(e){
    const code=/^(ADS_[A-Z_]+(?:_\d{3})?|STORAGE_UNAVAILABLE|CREDENTIAL_CHANGED)$/.test(e.message)?e.message:'ADS_SYNC_FAILED';
    checked(await db.from('seo_chat_report_cache').update({last_error:code,lease_until:null}).eq('id','openai').eq('credential_updated_at',credential.updated_at));
   }state=await read();
  }
 }
 return current()?{payload:state.payload,lastAttemptAt:state.last_attempt_at,lastSuccessAt:state.last_success_at,lastError:state.last_error}:null;
}
