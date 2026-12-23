import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {property,gscScope,gaScope,catalog,google,performanceReport,inspections,analyticsReport,safeCode} from './report.mjs';
import {profiles,choices,directory} from './profiles.mjs';
import {linkInput,properties,inspect,explore,snapshot,maps,review,chooseModel,needsReview,opportunityReport,measureOpportunities} from './workspace.mjs';
const origin='https://samivolkan.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization,content-type,apikey','Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
const env=(key:string)=>{const value=Deno.env.get(key);if(!value)throw Error('CONFIGURATION_REQUIRED');return value};
const db=createClient(env('SUPABASE_URL'),Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||env(JSON.parse(env('SUPABASE_SECRET_KEYS')).default),{auth:{persistSession:false,autoRefreshToken:false}});
const callback=env('SUPABASE_URL')+'/functions/v1/google-business-oauth';
const table=()=>db.from('seo_search_private');
const checked=(x:any)=>{if(x.error)throw Error('STORAGE_ERROR');return x.data};
const get=async()=>checked(await table().select('*').eq('property',property).single());
const save=async(data:any)=>checked(await table().update(data).eq('property',property));
const iso=(n=0)=>new Date(Date.now()+n).toISOString();
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const utf=new TextEncoder();
const sha=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',utf.encode(s)));
const key=async()=>crypto.subtle.importKey('raw',decode(env('GOOGLE_TOKEN_ENCRYPTION_KEY')),'AES-GCM',false,['encrypt','decrypt']);
async function protect(value:string){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return b64(iv)+'.'+b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode(property)},await key(),utf.encode(value))));
}
async function reveal(value:string){
 const [iv,cipher]=value.split('.');
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:utf.encode(property)},await key(),decode(cipher)));
}
async function exchange(fields:Record<string,string>){
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
 body:new URLSearchParams({client_id:env('GOOGLE_OAUTH_CLIENT_ID'),client_secret:env('GOOGLE_OAUTH_CLIENT_SECRET'),...fields})});
 const data=await r.json();
 if(!r.ok||!data.access_token)throw Error('RECONNECT_REQUIRED');
 return data;
}
const owner=async()=>checked(await db.from('google_business_connections').select('connected_by').eq('id','ototr-primary').single()).connected_by;
async function start(user:string){
 const state='seo_'+random(), verifier=random();
 const params=new URLSearchParams({client_id:env('GOOGLE_OAUTH_CLIENT_ID'),redirect_uri:callback,state,response_type:'code',
   scope:gscScope+' '+gaScope,access_type:'offline',prompt:'select_account consent',code_challenge_method:'S256',code_challenge:b64(await sha(verifier))});
 await save({pending_by:user,nonce_hash:b64(await sha(state)),expires_at:iso(600000),verifier});
 return reply({url:'https://accounts.google.com/o/oauth2/v2/auth?'+params});
}
async function authorize(body:any){
 if(!/^seo_[\w-]{43}$/.test(body.state))return reply({error:'INVALID_STATE'},400);
 const hash=b64(await sha(body.state));
 const row=checked(await table().select('verifier,pending_by').eq('nonce_hash',hash).gt('expires_at',iso()).maybeSingle());
 if(!row||row.pending_by!==await owner())return reply({error:'EXPIRED'},400);
 const take=checked(await table().update({nonce_hash:null,verifier:null,expires_at:null,pending_by:null}).eq('nonce_hash',hash).select('property').maybeSingle());
 if(!take)return reply({error:'EXPIRED'},400);
 try{
   if(!body.code)throw Error('CANCELLED');
   const data=await exchange({code:body.code,code_verifier:row.verifier,grant_type:'authorization_code',redirect_uri:callback});
   if(!data.refresh_token||!data.scope?.split(' ').includes(gscScope))throw Error('GSC_SCOPE_REQUIRED');
   const site=await google('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property),data.access_token,null);
   if(!['siteOwner','siteFullUser','siteRestrictedUser'].includes(site.permissionLevel))throw Error('PROPERTY_DENIED');
   await save({owner_id:row.pending_by,encrypted_token:await protect(data.refresh_token),scopes:data.scope,connected_at:iso(),last_auth_error:null});
   return reply({ok:true});
 }catch(e){await save({last_auth_error:safeCode(e)});return reply({error:safeCode(e)},409)}
}
const fields='inventory,profiles,performance,inspections,analytics,errors,connected_at,last_auth_error,last_attempt,lease_until,seo_ai_note,seo_auto_review,seo_ai_error,seo_profile_map,seo_profile_revision';
async function status(canConnect:boolean){
 const row=checked(await table().select(fields).eq('property',property).single());
 const [links,work]=await Promise.all([db.from('seo_branch_links').select('*').order('label'),db.from('seo_work_items').select('fingerprint,stage,updated_at')]);
 return reply({...row,canConnect,property,links:checked(links),work:checked(work),aiReady:Boolean(Deno.env.get('OPENAI_API_KEY'))});
}
async function businessAccess(){
 const c=checked(await db.from('google_business_connections').select('oauth_client_id,refresh_token_encrypted,scope').eq('id','ototr-primary').single());
 if(c.oauth_client_id!==env('GOOGLE_OAUTH_CLIENT_ID')||!c.scope.includes('business.manage'))throw Error('GBP_RECONNECT');
 const [iv,cipher]=c.refresh_token_encrypted.split('.');
 const refresh_token=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await key(),decode(cipher)));
 const {access_token}=await exchange({grant_type:'refresh_token',refresh_token});
 return access_token;
}
async function profileReport(list:any,old:any,chosen:any){
 return profiles(await businessAccess(),list.branches,old,chosen);
}
async function access(row:any){
 if(!row.encrypted_token)throw Error('GSC_NOT_CONFIGURED');
 if(row.owner_id!==await owner())throw Error('RECONNECT_REQUIRED');
 const {access_token}=await exchange({grant_type:'refresh_token',refresh_token:await reveal(row.encrypted_token)});
 return access_token;
}
async function refreshLinks(token:string,period:any){
 const list=checked(await db.from('seo_branch_links').select('id,source_version,url,property'));
 for(let i=0;i<list.length;i+=3)await Promise.all(list.slice(i,i+3).map(async(link:any)=>{
   let update:any;
   try{update={snapshot:await snapshot(token,link,period),last_error:null}}
   catch(e){update={last_error:safeCode(e)}}
   checked(await db.from('seo_branch_links').update(update).eq('id',link.id).eq('source_version',link.source_version));
 }));
}
async function analyse(row:any,automatic=false){
 if(!Deno.env.get('OPENAI_API_KEY'))throw Error('AI_NOT_READY');
 const now=iso();
 const delay=row.seo_ai_note?.at&&row.seo_ai_note.at>=row.seo_ai_attempt?300000:90000;
 let stmt=table().update({seo_ai_attempt:now}).eq('property',property)
     .or('seo_ai_attempt.is.null,seo_ai_attempt.lt.'+iso(-delay));
 if(automatic)stmt=stmt.eq('seo_auto_review',true);
 const lock=checked(await stmt.select('property').maybeSingle());
 if(!lock)throw Error('AI_WAIT');
 try{
   const key=env('OPENAI_API_KEY');
   const model=await chooseModel(key,Deno.env.get('SEO_OPENAI_MODEL')||'gpt-5.4-mini');
   const note=await review(row,key,model);
   checked(await table().update({seo_ai_note:note,seo_ai_error:null}).eq('property',property).eq('seo_ai_attempt',now));
 }catch(e){
   checked(await table().update({seo_ai_error:safeCode(e)}).eq('property',property).eq('seo_ai_attempt',now));
   throw e;
 }
}
async function workspace(body:any,own:boolean){
 const {action}=body;
 if(!own&&['measureOpportunities','opportunities','profilesList','profileBind','autoReview','properties','link','unlink','review'].includes(action))return reply({error:'ONLY_OWNER'},403);
 const row=await get();
 const links=()=>db.from('seo_branch_links');
 const conflict=()=>reply({error:'CONFLICT'},409);
 if(action==='profilesList'||action==='profileBind'){
   const branch=row.inventory?.branches?.find((b:any)=>b.url===body.url);
   if(!branch)throw Error('BAD_URL');
   const accessToken=await businessAccess(),list=await directory(accessToken);
   const map={...row.seo_profile_map};
   const reserved=new Set([...Object.keys(map).filter(u=>u!==branch.url).map(u=>map[u].key),
     ...(row.profiles?.rows||[]).filter((r:any)=>r.url!==branch.url).map((r:any)=>r.locationKey)]);
   const valid=choices(list).filter((x:any)=>!reserved.has(x.key));
   if(action==='profilesList')return reply({options:valid,revision:row.seo_profile_revision});
   if(row.seo_profile_revision!==body.revision||Date.parse(row.lease_until)>Date.now())return conflict();
   const selected=valid.find((x:any)=>x.key===body.key);
   if(body.key!==''&&!selected)throw Error('PROFILE_UNMATCHED');
   if(selected)map[branch.url]=selected;else delete map[branch.url];
   const refreshed=await profiles(accessToken,row.inventory.branches,null,map,list);
   const report=refreshed.rows.find((r:any)=>r.url===branch.url);
   if(selected&&(!report?.checked||report.error))throw Error(report?.error||'PROFILE_UNMATCHED');
   if(selected&&row.inventory.branches.some((b:any)=>b.url!==branch.url&&row.profiles?.rows?.find((r:any)=>r.url===b.url)?.checked&&!refreshed.rows.find((r:any)=>r.url===b.url)?.checked))throw Error('CONFLICT');
   const other=(row.profiles?.rows||[]).filter((r:any)=>r.url!==branch.url);
   const update={seo_profile_map:map,seo_profile_revision:crypto.randomUUID(),profiles:{...row.profiles,rows:[...other,report]}};
   const accepted=checked(await table().update(update).eq('property',property).eq('seo_profile_revision',row.seo_profile_revision)
     .or('lease_until.is.null,lease_until.lt.'+iso()).select('property').maybeSingle());
   return accepted?await status(own):conflict();
 }
 if(action==='unlink'){
   const deleted=checked(await links().delete().eq('id',body.id).eq('source_version',body.version).select('id').maybeSingle());
   return deleted?await status(own):conflict();
 }
 if(action==='stage'){
   const {fingerprint,stage}=body;
   if(!['open','doing','review','done'].includes(stage)||typeof fingerprint!=='string'||fingerprint.length>720||
     !/^(index|canonical|missing|ctr|decline|inspect|trend)\|https:\/\//.test(fingerprint))return reply({error:'ACTION'},400);
   const url=fingerprint.split('|')[1];
   if(!row.inventory?.urls?.includes(url)&&!checked(await links().select('id').eq('url',url).maybeSingle()))return reply({error:'BAD_URL'},400);
   checked(await db.from('seo_work_items').upsert({fingerprint,stage,updated_at:iso()}));
   return await status(own);
 }
 if(action==='review'){
   await analyse(row);
   return await status(own);
 }
 if(action==='autoReview'){
   if(typeof body.enabled!=='boolean')throw Error('ACTION');
   if(body.enabled&&!Deno.env.get('OPENAI_API_KEY'))throw Error('AI_NOT_READY');
   await save({seo_auto_review:body.enabled});
   return await status(own);
 }
 const token=await access(row);
 if(action==='properties')return reply({sites:await properties(token)});
 const site=body.property||property;
 if(action==='link'){
   const link=linkInput(body,row.inventory?.branches);
   const sites=await properties(token);
   if(!sites.some((s:any)=>s.site===link.property))throw Error('WRONG_SITE');
   const all=checked(await links().select('id,url'));
   if(all.some((x:any)=>x.id!==body.id&&x.url.replace(/\/$/,'')===link.url.replace(/\/$/,'')))throw Error('DUPLICATE');
   if(!body.id&&all.length>=15)throw Error('LINK_LIMIT');
   if(!row.performance?.end)throw Error('NO_FINAL_DATA');
   const snap=await snapshot(token,link,row.performance);
   const v={...link,snapshot:snap,last_error:null,source_version:crypto.randomUUID(),updated_at:iso()};
   const saved=await (body.id?links().update(v).eq('id',body.id).eq('source_version',body.version):links().insert(v)).select('id').maybeSingle();
   if(saved.error?.code==='23505')throw Error('DUPLICATE');
   return checked(saved)?await status(own):conflict();
 }
 if(typeof site!=='string'||site.length>500)throw Error('WRONG_SITE');
 let bound:any=null;
 if(body.linkId){
   bound=checked(await links().select('property,url').eq('id',body.linkId).eq('property',site).maybeSingle());
   if(!bound)throw Error('WRONG_SITE');
 }else if(site!==property)throw Error('WRONG_SITE');
 if(!own&&bound&&site!==property&&action!=='explore'&&!(action==='inspect'&&body.url===bound.url))throw Error('WRONG_SITE');
 if(action==='measureOpportunities')return reply(await measureOpportunities(token,site,body));
 if(action==='opportunities')return reply(await opportunityReport(token,site,bound?{...body,page:bound.url,exactPage:true}:body));
 if(action==='inspect')return reply(await inspect(token,site,body.url));
 if(action==='maps')return reply({maps:await maps(token,site),at:iso()});
 if(action==='explore'){
   const input=bound?{...body,page:bound.url,exactPage:true}:body;
   return reply(await explore(token,site,input));
 }
 throw Error('ACTION');
}
async function sync(daily:boolean){
 const current=await get();
 if(current.lease_until&&Date.parse(current.lease_until)>Date.now())return 'RUNNING';
 if(!daily&&current.last_attempt&&Date.now()-Date.parse(current.last_attempt)<300000&&
    (!current.connected_at||current.connected_at<=current.last_attempt))return 'TOO_SOON';
 const lease=iso(135000);
 let stmt=table().update({last_attempt:iso(),lease_until:lease}).eq('property',property).eq('seo_profile_revision',current.seo_profile_revision);
 stmt=current.lease_until?stmt.eq('lease_until',current.lease_until):stmt.is('lease_until',null);
 if(!checked(await stmt.select('property').maybeSingle()))return 'RUNNING';
 const patch:any={errors:{},lease_until:null};
 async function run(id:string,fn:()=>Promise<any>){
   try{patch[id]={...await fn(),at:iso()}}
   catch(e){patch.errors[id]=safeCode(e)}
 }
 try{
   await run('inventory',catalog);
   const list=patch.inventory||current.inventory;
   if(!current.encrypted_token)throw Error('GSC_NOT_CONFIGURED');
   if(current.owner_id!==await owner())throw Error('RECONNECT_REQUIRED');
   const {access_token:token}=await exchange({grant_type:'refresh_token',refresh_token:await reveal(current.encrypted_token)});
   if(!list)throw Error('INVENTORY_EMPTY');
   await Promise.all([
     run('profiles',()=>profileReport(list,current.profiles,current.seo_profile_map)),
     run('performance',()=>performanceReport(token,list.branches)),
     run('inspections',()=>inspections(token,list.urls,current.inspections?.rows))
   ]);
   if(patch.performance){
     await refreshLinks(token,patch.performance).catch(e=>{patch.errors.links=safeCode(e)});
     if(current.ga_property&&current.scopes?.split(' ').includes(gaScope))
       await run('analytics',()=>analyticsReport(token,current.ga_property,patch.performance.start,patch.performance.end));
     else patch.errors.analytics='GA_PERMISSION_REQUIRED';
   }else patch.errors.analytics='PERIOD_UNAVAILABLE';
 }catch(e){patch.errors.connection=safeCode(e)}
 finally{checked(await table().update(patch).eq('lease_until',lease).eq('property',property))}
 if(daily&&current.seo_auto_review&&patch.performance&&patch.inspections&&patch.inventory){
   const latest=await get();
   if(needsReview(latest))await analyse(latest,true).catch(e=>console.warn('SEO_AUTO',safeCode(e)));
 }
 return 'DONE';
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'POST_REQUIRED'},405);
 try{
  const body=await req.json();
  if(body.action==='exchange')return await authorize(body);
  if(body.action==='daily'){
    const token=req.headers.get('x-seo-worker');
    if(!token)return reply({error:'DENIED'},401);
    const digest=Array.from(await sha(token),b=>b.toString(16).padStart(2,'0')).join('');
    const row=checked(await db.from('seo_report_cache').select('enabled,token_digest').eq('source','technical').single());
    if(!row.enabled||digest!==row.token_digest)return reply({error:'DENIED'},403);
    return reply({state:await sync(true)});
  }
  const jwt=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'');
  const user=jwt?(await db.auth.getUser(jwt)).data?.user:null;
  if(!user)return reply({error:'LOGIN'},401);
  const own=user.id===await owner();
  if(!own&&!(Deno.env.get('GOOGLE_BUSINESS_ADMIN_USER_IDS')||'').split(',').map(s=>s.trim()).includes(user.id))return reply({error:'DENIED'},403);
  if(['measureOpportunities','opportunities','profilesList','profileBind','autoReview','stage','inspect','explore','maps','link','unlink','review','properties'].includes(body.action)){
    try{return await workspace(body,own)}
    catch(e){return reply({error:safeCode(e)},400)}
  }
  if(body.action==='connect')return own?await start(user.id):reply({error:'ONLY_OWNER'},403);
  if(body.action==='sync'){
    const state=await sync(false);
    if(state!=='DONE')return reply({error:state},409);
  }else if(body.action!=='status')return reply({error:'ACTION'},400);
  return await status(own);
 }catch{return reply({error:'SERVICE_ERROR'},503)}
});
