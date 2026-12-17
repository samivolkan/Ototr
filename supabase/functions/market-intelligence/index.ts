import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { createHandler } from './handler.mjs';
const env=(name:string)=>Deno.env.get(name)||'';
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createHandler({
 origins:(env('MARKET_ALLOWED_ORIGINS')||'https://samivolkan.github.io').split(',').map(o=>o.trim()).filter(Boolean),
 env,
 authenticate:async(token:string)=>{const {data,error}=await db.auth.getUser(token);return error?null:data.user?.id||null},
 actor:async(uid:string)=>{const {data,error}=await db.from('app_users').select('role,is_active,branch_id').eq('auth_user_id',uid).eq('is_active',true).maybeSingle();if(error)throw Error('role');return data},
 snapshot:async()=>{const {data,error}=await db.from('market_intelligence_snapshots').select('payload').eq('province','Bursa').maybeSingle();if(error)throw Error('snapshot');return data?.payload||null},
 consume:async(uid:string)=>{const {data,error}=await db.rpc('market_intelligence_consume', {actor_uid:uid});if(error)throw Error('quota');return data===true}
}));
