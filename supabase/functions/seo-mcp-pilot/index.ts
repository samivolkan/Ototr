import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {PROPERTY,runMcp} from './mcp.mjs';

const cors={'Access-Control-Allow-Origin':'https://samivolkan.github.io',
  'Access-Control-Allow-Headers':'authorization,content-type,apikey',
  'Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(key:string)=>{const v=Deno.env.get(key);if(!v)throw Error('CONFIGURATION_REQUIRED');return v;};
const decode=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const utf=new TextEncoder();
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:cors});
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  try{
    const bearer=req.headers.get('authorization')||'';
    const jwt=bearer.match(/^Bearer (\S+)$/i)?.[1];
    if(!jwt)return reply({error:'LOGIN_REQUIRED'},401);
    const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(env('SUPABASE_SECRET_KEYS')).default;
    const db=createClient(env('SUPABASE_URL'),service,{auth:{persistSession:false,autoRefreshToken:false}});
    const auth=await db.auth.getUser(jwt);
    if(auth.error||!auth.data.user)return reply({error:'LOGIN_REQUIRED'},401);
    const owner=await db.from('google_business_connections').select('connected_by').eq('id','ototr-primary').single();
    if(owner.error||owner.data.connected_by!==auth.data.user.id)return reply({error:'OWNER_REQUIRED'},403);
    const saved=await db.from('seo_search_private').select('owner_id,encrypted_token,scopes').eq('property',PROPERTY).single();
    if(saved.error||saved.data.owner_id!==auth.data.user.id||!saved.data.encrypted_token)return reply({error:'GSC_NOT_CONFIGURED'},409);
    if(!String(saved.data.scopes||'').split(/\s+/).some(s=>s==='https://www.googleapis.com/auth/webmasters.readonly'||s==='https://www.googleapis.com/auth/webmasters'))
      return reply({error:'GSC_SCOPE_REQUIRED'},409);
    const [iv,cipher]=String(saved.data.encrypted_token).split('.');
    const key=await crypto.subtle.importKey('raw',decode(env('GOOGLE_TOKEN_ENCRYPTION_KEY')),'AES-GCM',false,['decrypt']);
    const refresh=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:utf.encode(PROPERTY)},key,decode(cipher)));
    const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      body:new URLSearchParams({client_id:env('GOOGLE_OAUTH_CLIENT_ID'),client_secret:env('GOOGLE_OAUTH_CLIENT_SECRET'),
        grant_type:'refresh_token',refresh_token:refresh})});
    const token=await response.json();
    if(!response.ok||!token.access_token)return reply({error:'GOOGLE_RECONNECT_REQUIRED'},409);
    const result=await runMcp(token.access_token);
    return reply({ok:true,checkedAt:new Date().toISOString(),...result});
  }catch(e){
    const code=e instanceof Error&&/^(MCP_HTTP_\d{3}|MCP_RPC_ERROR|PROPERTY_NOT_VISIBLE|MCP_ROWS_UNRECOGNIZED|CONFIGURATION_REQUIRED)$/.test(e.message)?e.message:'PILOT_FAILED';
    return reply({ok:false,error:code},502);
  }
});
