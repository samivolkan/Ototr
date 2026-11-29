import {loadReporting} from './reporting.mjs';
import {runWorker} from './worker.mjs';
const cors = {'Access-Control-Allow-Origin':'https://samivolkan.github.io','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'};
const out = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const checked = result => { if(result.error) throw Error('DATABASE_ERROR'); return result.data; };
export function createHandler(db,env,reportLoader=loadReporting){
 return async req => {
  if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
  if(req.method!=='POST') return out({error:'METHOD_NOT_ALLOWED'},405);
  try {
   if(req.headers.has('x-chat-worker')){const result=await runWorker(req,db,env,reportLoader);return out(result.body,result.status);}
   const token=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
   if(!token) return out({error:'ERP_LOGIN_REQUIRED'},401);
   const auth=await db.auth.getUser(token);
   if(auth.error||!auth.data.user) return out({error:'ERP_LOGIN_REQUIRED'},401);
   const connection=checked(await db.from('google_business_connections').select('connected_by').eq('id','ototr-primary').maybeSingle());
   const allowed=[connection?.connected_by,...(env('GOOGLE_BUSINESS_ADMIN_USER_IDS')||'').split(',').map(x=>x.trim()).filter(Boolean)];
   if(!allowed.includes(auth.data.user.id)) return out({error:'SEO_OWNER_ACCESS_REQUIRED'},403);
   const raw=await req.text();
   if(raw.length>4096) return out({error:'INVALID_INPUT'},400);
   let body; try {body=JSON.parse(raw);} catch {return out({error:'INVALID_INPUT'},400);}
   if(!body||!['status','save','delete','sync'].includes(body.action)) return out({error:'INVALID_ACTION'},400);
   if(body.action==='save'){
    const secret=typeof body.apiKey==='string'?body.apiKey.trim():'';
    if(!/^sk-[A-Za-z0-9_-]{20,1024}$/.test(secret)) return out({error:'INVALID_KEY_FORMAT'},400);
    const master=env('GOOGLE_TOKEN_ENCRYPTION_KEY');
    if(!master) return out({error:'STORAGE_UNAVAILABLE'},503);
    const material=await crypto.subtle.importKey('raw',Uint8Array.from(atob(master),c=>c.charCodeAt(0)),'HKDF',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new TextEncoder().encode('ototr-seo-chat-v1'),info:new TextEncoder().encode('openai-api-credential')},material,{name:'AES-GCM',length:256},false,['encrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('ototr-primary:openai')},key,new TextEncoder().encode(secret));
    const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
    checked(await db.from('seo_api_credentials').upsert({id:'openai',encrypted_value:'v1.'+b64(iv)+'.'+b64(cipher),updated_at:new Date().toISOString(),updated_by:auth.data.user.id}));
   }
   if(body.action==='delete') checked(await db.from('seo_api_credentials').delete().eq('id','openai'));
   const record=checked(await db.from('seo_api_credentials').select('updated_at').eq('id','openai').maybeSingle());
   const reporting=record?await reportLoader(db,env,record,body.action):null;
   const schedule=checked(await db.rpc('seo_chat_schedule_status'));
   return out({configured:!!record,updatedAt:record?.updated_at||null,reportingConnected:!!reporting?.payload&&!reporting?.lastError,reporting,schedule});
  } catch { return out({error:'SETTINGS_SERVICE_ERROR'},503); }
 };
}
