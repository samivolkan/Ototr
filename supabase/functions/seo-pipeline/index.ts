import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {parseHTML} from 'npm:linkedom@0.18.12';
import {assertMapping,sourceState,gscRequest,parseGsc,fetchPilot,auditDocument} from './core.mjs';
const cors={'Access-Control-Allow-Origin':'https://samivolkan.github.io','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'};
const out=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const env=(name:string)=>{const v=Deno.env.get(name);if(!v)throw Error('SERVER_CONFIGURATION');return v};
const serviceKey=()=>Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(env('SUPABASE_SECRET_KEYS')).default;
const checked=(r:any)=>{if(r.error)throw Error('DATABASE_ERROR');return r.data};
async function googleToken(c:any){
 if(c.oauth_client_id!==env('GOOGLE_OAUTH_CLIENT_ID'))throw Error('GOOGLE_RECONNECT_REQUIRED');
 const bytes=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
 const [iv,data]=c.refresh_token_encrypted.split('.');
 const key=await crypto.subtle.importKey('raw',bytes(env('GOOGLE_TOKEN_ENCRYPTION_KEY')),'AES-GCM',false,['decrypt']);
 const token=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},key,bytes(data)));
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(20000),body:new URLSearchParams({client_id:env('GOOGLE_OAUTH_CLIENT_ID'),client_secret:env('GOOGLE_OAUTH_CLIENT_SECRET'),refresh_token:token,grant_type:'refresh_token'})});
 const result=await response.json();if(!response.ok||!result.access_token)throw Error('GOOGLE_RECONNECT_REQUIRED');return result.access_token;
}
const safeError=(e:unknown)=>e instanceof Error&&/^[A-Z][A-Z0-9_]{2,80}$/.test(e.message)?e.message:'FETCH_FAILED';
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return out({error:'METHOD_NOT_ALLOWED'},405);
 try{
 const bearer=req.headers.get('authorization')||'';
 const db=createClient(env('SUPABASE_URL'),serviceKey(),{auth:{persistSession:false}});
 const auth=await db.auth.getUser(bearer.replace(/^Bearer\s+/i,''));
 if(auth.error||!auth.data.user)return out({error:'ERP_LOGIN_REQUIRED'},401);
 const user=createClient(env('SUPABASE_URL'),serviceKey(),{global:{headers:{Authorization:bearer}},auth:{persistSession:false}});
 const raw=await req.text();if(raw.length>120000)return out({error:'PAYLOAD_TOO_LARGE'},413);
 const body=JSON.parse(raw);
 if(!['status','audit','gsc','link_task','applied','import'].includes(body.action))return out({error:'INVALID_ACTION'},400);
 const mappings=checked(await user.from('seo_branch_mappings').select('*').order('id'));
 if(body.action==='status'){
  const selected=mappings.find((m:any)=>m.id===body.mappingId);
  if(!selected)return out({mappings,sources:[],findings:[],runs:[],events:[],categories:[]});
  const rows=checked(await user.from('seo_source_snapshots').select('*').eq('mapping_id',selected.id));
  // Legacy GBP cache belongs exclusively to this verified location. Never use as a fallback.
  if(selected.id==='nilufer'&&selected.verified_at&&selected.gbp_location==='locations/13476693615171033693'){
   const legacy=checked(await db.from('seo_report_cache').select('payload,last_success_at,last_error').eq('source','gbp').eq('branch_id','branch-google-nilufer').maybeSingle());
   if(legacy?.payload?.mode==='api')rows.push({mapping_id:selected.id,source:'gbp',last_success_at:legacy.last_success_at,last_error:legacy.last_error,payload:{mode:'api',period:{start:legacy.payload.start,end:legacy.payload.end},dataThrough:legacy.payload.end,integrity:'source_limited',metrics:null}});
  }
  const findings=checked(await user.from('seo_findings').select('*').eq('mapping_id',selected.id).order('updated_at',{ascending:false}).limit(100));
  const events=findings.length?checked(await user.from('seo_finding_events').select('*').in('finding_id',findings.map((f:any)=>f.id)).order('created_at',{ascending:false}).limit(200)):[];
  const runs=checked(await user.from('seo_audit_runs').select('*').eq('mapping_id',selected.id).order('created_at',{ascending:false}).limit(30));
  const categories=selected.project_id?checked(await user.from('task_categories').select('id,name').eq('project_id',selected.project_id).is('archived_at',null)):[];
  const connection=checked(await db.from('google_business_connections').select('scope').eq('id','ototr-primary').maybeSingle());
  const scopes=String(connection?.scope||'').split(/\s+/);
  const sources=['gsc','ga4','gbp','ads'].map(s=>sourceState(selected,s,rows.find((r:any)=>r.source===s)));
  for(const [source,scope] of [['gsc','webmasters.readonly'],['ga4','analytics.readonly']])if(!scopes.includes('https://www.googleapis.com/auth/'+scope)){const state=sources.find(s=>s.source===source)!;state.lastError=source.toUpperCase()+'_READ_PERMISSION_REQUIRED';}
  return out({mappings,findings,runs,events,categories,sources});
 }
 if(body.action==='link_task')return out({taskId:checked(await user.rpc('seo_link_task',{p_finding:body.findingId,p_category:body.categoryId}))});
 if(body.action==='applied'){checked(await user.rpc('seo_mark_applied',{p_finding:body.findingId,p_note:body.note}));return out({status:'applied',verification:'pending'});}
 if(body.action==='import')return out({taskId:checked(await user.rpc('seo_import_local',{p_mapping:body.mappingId,p_category:body.categoryId,p_snapshot:body.snapshot}))});
 const mapping=mappings.find((m:any)=>m.id===body.mappingId);if(!mapping)return out({error:'BRANCH_ACCESS_REQUIRED'},403);
 assertMapping(mapping);
 if(!checked(await db.rpc('seo_claim_operation',{p_mapping:mapping.id,p_operation:body.action})))return out({error:'COOLDOWN_OR_RUNNING'},429);
 if(body.action==='audit'){
  let checks;
  try{const page=await fetchPilot(mapping);checks=auditDocument(parseHTML(page.html).document,mapping.page_url,page.headerNoindex);}
  catch(e){const error=safeError(e);checked(await db.rpc('seo_record_audit',{p_mapping:mapping.id,p_actor:auth.data.user.id,p_status:'failed',p_checks:[],p_error:error}));return out({error,status:'failed'},502);}
  const runId=checked(await db.rpc('seo_record_audit',{p_mapping:mapping.id,p_actor:auth.data.user.id,p_status:'success',p_checks:checks}));
  return out({status:'success',runId,checks});
 }
 const at=new Date().toISOString();
 checked(await db.from('seo_source_snapshots').upsert({mapping_id:mapping.id,source:'gsc'},{onConflict:'mapping_id,source',ignoreDuplicates:true}));
 checked(await db.from('seo_source_snapshots').update({last_attempt_at:at}).eq('mapping_id',mapping.id).eq('source','gsc'));
 try{
  const c=checked(await db.from('google_business_connections').select('*').eq('id','ototr-primary').single());
  if(!String(c.scope).split(/\s+/).includes('https://www.googleapis.com/auth/webmasters.readonly'))throw Error('GSC_READ_PERMISSION_REQUIRED');
  const q=gscRequest(mapping,body.start,body.end),token=await googleToken(c);
  const r=await fetch(q.url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(q.body),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('GSC_HTTP_'+r.status);
  const payload=parseGsc(await r.json(),body.start,body.end);
  checked(await db.from('seo_source_snapshots').update({payload,last_success_at:new Date().toISOString(),last_error:null}).eq('mapping_id',mapping.id).eq('source','gsc'));
  return out({status:'success',payload});
 }catch(e){const error=safeError(e);checked(await db.from('seo_source_snapshots').update({last_error:error}).eq('mapping_id',mapping.id).eq('source','gsc'));return out({error,status:'failed'},409);}
 }catch(e){return out({error:safeError(e)},503);}
});
