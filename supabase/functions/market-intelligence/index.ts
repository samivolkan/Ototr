import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { createHandler } from './handler.mjs';
// Reuse only explicitly named existing Places server / Maps browser credentials.
const aliases:Record<string,string[]> = {
 MARKET_PLACES_SERVER_KEY:['GOOGLE_PLACES_SERVER_KEY','GOOGLE_PLACES_API_KEY'],
 MARKET_MAPS_BROWSER_KEY:['GOOGLE_MAPS_BROWSER_KEY','GOOGLE_MAPS_JS_API_KEY'],
 MARKET_MAPS_MAP_ID:['GOOGLE_MAPS_MAP_ID','GOOGLE_MAP_ID']
};
const env=(name:string)=>[name,...(aliases[name]||[])].map(n=>Deno.env.get(n)||'').find(Boolean)||'';
// Admin-only operational logs: presence flags, never values, credentials or user data.
const server=env('MARKET_PLACES_SERVER_KEY'), browser=env('MARKET_MAPS_BROWSER_KEY'), mapId=env('MARKET_MAPS_MAP_ID');
console.info('market-intelligence config v2 '+JSON.stringify({places:!!server&&server!==browser,mapsBrowser:!!browser&&server!==browser,mapId:!!mapId,duplicateKey:!!server&&server===browser}));
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createHandler({
 origins:(env('MARKET_ALLOWED_ORIGINS')||'https://samivolkan.github.io').split(',').map(o=>o.trim()).filter(Boolean),
 env,
 authenticate:async(token:string)=>{const {data,error}=await db.auth.getUser(token);return error?null:data.user?.id||null},
 actor:async(uid:string)=>{
  const {data,error}=await db.from('app_users').select('role,is_active,branch_id').eq('auth_user_id',uid).eq('is_active',true).maybeSingle();
  if(error)throw Error('role');if(!data)return null;
  if(['CEO','GENERAL_MANAGER'].includes(data.role)||(data.role==='FRANCHISE_SALES'&&!data.branch_id))return data;
  // Module-specific read grant, not an ERP-wide role elevation.
  const grant=await db.from('market_intelligence_access').select('auth_user_id').eq('auth_user_id',uid).eq('enabled',true).maybeSingle();
  if(grant.error)throw Error('market access');
  return {...data,market_read:!!grant.data};
 },
 snapshot:async()=>{const {data,error}=await db.from('market_intelligence_snapshots').select('payload').eq('province','Bursa').maybeSingle();if(error)throw Error('snapshot');return data?.payload||null},
 consume:async(uid:string)=>{const {data,error}=await db.rpc('market_intelligence_consume', {actor_uid:uid});if(error)throw Error('quota');return data===true}
}));
