import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {PROPERTY,fetchPeriods} from './mcp.mjs';
import {periodsAt,analyze} from './analysis.mjs';
const cors={'Access-Control-Allow-Origin':'https://samivolkan.github.io','Access-Control-Allow-Headers':'authorization,content-type,apikey',
 'Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'};
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:cors});
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error('CONFIGURATION_REQUIRED');return v;};
const decode=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const check=(r:any)=>{if(r.error)throw Error('DATABASE_ERROR');return r.data;};
async function googleToken(db:any){
 const owner=check(await db.from('google_business_connections').select('connected_by').eq('id','ototr-primary').single());
 const saved=check(await db.from('seo_search_private').select('owner_id,encrypted_token,scopes').eq('property',PROPERTY).single());
 if(!saved?.encrypted_token||saved.owner_id!==owner?.connected_by)throw Error('GSC_NOT_CONFIGURED');
 if(!String(saved.scopes||'').split(/\s+/).some(s=>s==='https://www.googleapis.com/auth/webmasters.readonly'||s==='https://www.googleapis.com/auth/webmasters'))throw Error('GSC_SCOPE_REQUIRED');
 const [iv,cipher]=saved.encrypted_token.split('.');
 const key=await crypto.subtle.importKey('raw',decode(env('GOOGLE_TOKEN_ENCRYPTION_KEY')),'AES-GCM',false,['decrypt']);
 const refresh=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:new TextEncoder().encode(PROPERTY)},key,decode(cipher)));
 const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
  body:new URLSearchParams({client_id:env('GOOGLE_OAUTH_CLIENT_ID'),client_secret:env('GOOGLE_OAUTH_CLIENT_SECRET'),grant_type:'refresh_token',refresh_token:refresh})});
 const token=await res.json();
 if(!res.ok||!token.access_token)throw Error('GOOGLE_RECONNECT_REQUIRED');
 return token.access_token;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let db:any,claimed=false;
 try{
  const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(env('SUPABASE_SECRET_KEYS')).default;
  db=createClient(env('SUPABASE_URL'),service,{auth:{persistSession:false,autoRefreshToken:false}});
  const body=await req.json().catch(()=>({}));
  const action=body.action||'status';
  if(!['status','sync','applied','scheduled'].includes(action))return reply({error:'INVALID_ACTION'},400);
  if(action==='scheduled'){
   const secret=req.headers.get('x-ototr-cron')||'';
   if(!secret||!check(await db.rpc('seo_mcp_cron_authorized',{p_secret:secret})))return reply({error:'FORBIDDEN'},403);
  }else{
   const jwt=(req.headers.get('authorization')||'').match(/^Bearer (\S+)$/i)?.[1];
   if(!jwt)return reply({error:'LOGIN_REQUIRED'},401);
   const auth=await db.auth.getUser(jwt);
   if(auth.error||!auth.data.user)return reply({error:'LOGIN_REQUIRED'},401);
   const owner=check(await db.from('google_business_connections').select('connected_by').eq('id','ototr-primary').single());
   if(owner?.connected_by!==auth.data.user.id)return reply({error:'OWNER_REQUIRED'},403);
  }
  if(action==='status'){
   const state=check(await db.from('seo_mcp_sync_state').select('last_attempt,last_success,last_error,lease_until,payload').eq('id',true).single());
   const changes=check(await db.from('seo_mcp_changes').select('id,page,note,applied_at,measured_at,measurement').order('applied_at',{ascending:false}).limit(30));
   return reply({ok:true,state,changes});
  }
  if(action==='applied'){
   const state=check(await db.from('seo_mcp_sync_state').select('payload').eq('id',true).single());
   const page=String(body.page||''),note=String(body.note||'').trim();
   const baseline=state?.payload?.pageMetrics?.[page];
   if(!baseline||!note||note.length>500)return reply({error:'INVALID_CHANGE'},400);
   const change=check(await db.from('seo_mcp_changes').insert({page,note,baseline:{...baseline,period:state.payload.period}}).select('id').single());
   return reply({ok:true,change});
  }
  if(!check(await db.rpc('seo_mcp_claim')))return reply({error:'SYNC_RUNNING'},429);
  claimed=true;
  const periods=periodsAt();
  const token=await googleToken(db);
  const [current,previous]=await fetchPeriods(token,periods);
  const findings=analyze(current.rows,previous.rows);
  const pageMetrics:Record<string,{clicks:number,impressions:number}>=Object.create(null);
  for(const r of current.rows){
   const page=r.keys?.[1];
   if(!page?.startsWith('https://ototr.com/'))continue;
   const metric=pageMetrics[page]||{clicks:0,impressions:0};
   metric.clicks+=r.clicks||0;metric.impressions+=r.impressions||0;pageMetrics[page]=metric;
  }
  const payload={period:periods[0],previousPeriod:periods[1],findings,pageMetrics,
   coverage:{currentRows:current.rows.length,previousRows:previous.rows.length,capped:current.capped||previous.capped}};
  const stamp=new Date().toISOString();
  check(await db.from('seo_mcp_sync_state').update({payload,last_success:stamp,last_error:null,lease_until:null}).eq('id',true));
  claimed=false;
  // Compare only once the finalized 28-day window is entirely after the recorded change.
  const pending=check(await db.from('seo_mcp_changes').select('id,page,applied_at,baseline').is('measured_at',null));
  for(const c of pending||[]){
   const nextDay=new Date(c.applied_at);nextDay.setUTCDate(nextDay.getUTCDate()+1);
   if(periods[0].startDate<nextDay.toISOString().slice(0,10))continue;
   const after=pageMetrics[c.page]||null;
   check(await db.from('seo_mcp_changes').update({measured_at:stamp,measurement:{period:periods[0],after,
    note:after?'Gözlenen sorgu satırları karşılaştırıldı; nedensellik göstermez.':'Bu dönemde örneklenen satırlarda sayfa bulunamadı.'}}).eq('id',c.id));
  }
  return reply({ok:true,lastSuccess:stamp,coverage:payload.coverage,findingsCount:findings.length});
 }catch(e){
  const code=e instanceof Error&&/^(MCP_HTTP_\d{3}|MCP_RPC_ERROR|PROPERTY_NOT_VISIBLE|MCP_ROWS_UNRECOGNIZED|CONFIGURATION_REQUIRED|DATABASE_ERROR|GSC_NOT_CONFIGURED|GSC_SCOPE_REQUIRED|GOOGLE_RECONNECT_REQUIRED)$/.test(e.message)?e.message:'SYNC_FAILED';
  if(claimed&&db)await db.from('seo_mcp_sync_state').update({lease_until:null,last_error:code}).eq('id',true);
  return reply({error:code},502);
 }
});
