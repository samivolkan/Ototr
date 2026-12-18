import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { createHandler, sanitizeSnapshot } from './handler.mjs';
const sanitizeArchive=(payload:any)=>payload?sanitizeSnapshot(payload).records:[];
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
async function rows(table:string,fields:string,limit=20000,filter?:(q:any)=>any){
 const items:any[]=[];for(let from=0;from<limit;from+=500){let q=db.from(table).select(fields).range(from,from+499);if(filter)q=filter(q);const {data,error}=await q;if(error)throw Error(table);items.push(...(data||[]));if(!data||data.length<500)break;}return items;
}
async function lookup(p:number,d:number|null){
 const {data:province,error}=await db.from('market_geo_provinces').select('name').eq('code',p).maybeSingle();if(error||!province)return null;
 if(d===null)return {province:province.name,district:''};
 const {data:district,error:de}=await db.from('market_geo_districts').select('name').eq('code',d).eq('province',p).maybeSingle();if(de||!district)return null;
 return {province:province.name,district:district.name};
}
Deno.serve(createHandler({
 origins:(env('MARKET_ALLOWED_ORIGINS')||'https://samivolkan.github.io').split(',').map(o=>o.trim()).filter(Boolean),
 env,
 authenticate:async(token:string)=>{const {data,error}=await db.auth.getUser(token);return error?null:data.user?.id||null},
 actor:async(uid:string)=>{
  const {data,error}=await db.from('app_users').select('role,is_active,branch_id').eq('auth_user_id',uid).eq('is_active',true).maybeSingle();
  if(error)throw Error('role');if(!data)return null;
  if(['CEO','GENERAL_MANAGER'].includes(data.role)||(data.role==='FRANCHISE_SALES'&&!data.branch_id))return data;
  // Module-specific read grant, not an ERP-wide role elevation.
  const grant=await db.from('market_intelligence_access').select('auth_user_id,can_plan').eq('auth_user_id',uid).eq('enabled',true).maybeSingle();
  if(grant.error)throw Error('market access');
  return {...data,market_read:!!grant.data,market_plan:grant.data?.can_plan===true};
 },
 snapshot:async()=>{const {data,error}=await db.from('market_intelligence_snapshots').select('payload').eq('province','Bursa').maybeSingle();if(error)throw Error('snapshot');return data?.payload||null},
 nationalData:async()=>{
  const [metrics,branches,runs,alerts,points,assessments,archive,geoDistricts,referencePoints]=await Promise.all([
   rows('market_intelligence_metrics','province_code,vehicle_count,car_count,park_period,transfer_count,car_transfers,transfer_period,park_source,transfer_source,notary_count,notary_source,notary_source_date,updated_at',100),
   rows('market_intelligence_branches','source_id,source_key,brand,branch,province_code,district_code,district_match,address,phone,source_url,lat,lon,coordinate_source,presence,first_seen,last_seen,last_changed,missing_runs',20000,q=>q.order('source_id')),
   rows('market_intelligence_source_runs','source_key,source_url,period,state,row_count,finished_at,note',500,q=>q.order('period',{ascending:false}).order('source_key')),
   rows('market_intelligence_alerts','id,event_type,source_key,province_code,district_code,title,detail,recipients,created_at,status',500,q=>q.order('created_at',{ascending:false}).order('id',{ascending:false})),
   rows('market_intelligence_points','id,province_code,district_code,kind,label,address,lat,lon,source_url,source_note,created_at',1000,q=>q.eq('active',true).order('id')),
   rows('market_intelligence_assessments','id,province_code,district_code,assessment,created_at',200,q=>q.order('created_at',{ascending:false}).order('id')),
   db.from('market_intelligence_snapshots').select('payload').eq('province','Bursa').maybeSingle(),
   rows('market_geo_districts','code,province,name',1000),
   rows('market_intelligence_reference_points','source_id,source_key,province_code,district_code,kind,label,address,phone,lat,lon,source_url,source_note,source_date',5000,q=>q.eq('active',true).order('source_id'))
  ]);
  if(archive.error)throw Error('archive');
  const districtMap=new Map(geoDistricts.filter(d=>d.province===16).map(d=>[d.name,d.code]));
  // Complete official Pilot source is the national display's canonical Pilot set; pilot history remains in Bursa legacy archive.
  const replaces=new Set(branches.filter(b=>b.province_code===16&&b.presence==='listed').map(b=>b.source_key==='pilot'?'pilot garage':b.source_key==='umran'?'ümran':b.source_key==='experix'?'experix':b.source_key==='yamanlar'?'yamanlar':''));
  const records=sanitizeArchive(archive.data?.payload).filter(r=>!(r.status==='Kaynakta listeli'&&[...replaces].filter(Boolean).some(b=>r.brand.toLocaleLowerCase('tr').includes(b)))).map(r=>({source_id:'archive:'+r.id,source_key:'bursa_archive',brand:r.brand,branch:r.branch,province_code:16,district_code:districtMap.get(r.district)||null,district_match:districtMap.has(r.district)?'archive':'unknown',address:r.address,phone:r.phone,source_url:r.source,lat:r.lat,lon:r.lon,coordinate_source:r.coordinateSource,presence:r.kind==='OtoTR'?'own':r.status==='Kaynakta listeli'||r.status==='Saha doğrulandı'?'listed':'candidate',archive_status:r.status,google_place_id:r.googlePlaceId,first_seen:r.sourceDate,last_seen:r.sourceDate}));
  return {metrics,branches:[...records,...branches],runs,alerts,points,referencePoints,assessments,coverage:{bursa_archive_records:sanitizeArchive(archive.data?.payload).length,branch_limit_reached:branches.length>=20000}};
 },
 importTransfers:async(items:any,period:string,sourceUrl:string)=>{
  const {data,error}=await db.rpc('market_import_transfers',{items,ref_period:period,source_url:sourceUrl});if(error)throw Error('transfer import');return data;
 },
 geoLookup:lookup,
 saveAssessment:async(uid:string,p:number,d:number|null,assessment:any,geo:any)=>{
  const {data,error}=await db.from('market_intelligence_assessments').insert({actor_uid:uid,province_code:p,district_code:d,assessment}).select('id').single();if(error)throw Error('assessment');
  const {error:alertError}=await db.from('market_intelligence_alerts').insert({event_key:'assessment:'+data.id,event_type:'assessment_review',source_key:'internal',province_code:p,district_code:d,title:[geo.province,geo.district].filter(Boolean).join(' / ')+' lokasyon incelemesi',detail:'FRA-03: kanıtları teyit et; FIN ve operasyon incelemesi sonrası CEO/GM kararına hazırla. Otomatik yatırım kararı yok.'});if(alertError)throw Error('assessment queue');return data.id;
 },
 savePoint:async(uid:string,point:any)=>{const {data,error}=await db.from('market_intelligence_points').insert({actor_uid:uid,...point}).select('id').single();if(error)throw Error('point');return data.id},
 deactivatePoint:async(id:string)=>{const {error}=await db.from('market_intelligence_points').update({active:false}).eq('id',id);if(error)throw Error('point')},
 consume:async(uid:string)=>{const {data,error}=await db.rpc('market_intelligence_consume', {actor_uid:uid});if(error)throw Error('quota');return data===true}
}));

