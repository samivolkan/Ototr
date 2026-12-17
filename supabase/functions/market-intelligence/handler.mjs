const districts = new Set(['Büyükorhan','Gemlik','Gürsu','Harmancık','İnegöl','İznik','Karacabey','Keles','Kestel','Mudanya','Mustafakemalpaşa','Nilüfer','Orhaneli','Orhangazi','Osmangazi','Yenişehir','Yıldırım']);
const allowedRoles = new Set(['CEO','GENERAL_MANAGER','FRANCHISE_SALES']);
export function canReadMarket(user){
 return user?.is_active===true && ((allowedRoles.has(user.role) && (user.role!=='FRANCHISE_SALES'||!user.branch_id)) || user.market_read===true);
}
const fields = 'id,displayName,formattedAddress,location,rating,userRatingCount,googleMapsUri,businessStatus,nationalPhoneNumber,websiteUri,attributions';
const recordKeys = ['id','brand','branch','province','district','address','phone','company','kind','status','source','source2','site','sourceDate','lat','lon','coordinateSource','certificate','hours','notes','franchise','lastVisit','verification','googlePlaceId','googleMatchStatus','googleMatchSource'];
const textField=(value,max=5000)=>typeof value==='string'?value.slice(0,max):'';
const isGoogleSource=value=>/google|maps\.app\.goo|goo\.gl/i.test(value);
export function sanitizeSnapshot(snapshot){
 if(!snapshot||!Array.isArray(snapshot.records)||!Array.isArray(snapshot.coverage)||snapshot.records.length>10000)throw Error('invalid snapshot');
 const seen=new Set();
 const records=snapshot.records.map(row=>{
  if(!row||typeof row.id!=='string'||!row.id||seen.has(row.id)||typeof row.brand!=='string'||typeof row.branch!=='string'||row.province!=='Bursa'||!districts.has(row.district))throw Error('invalid branch');
  if(isGoogleSource(String(row.source||''))||isGoogleSource(String(row.source2||'')))throw Error('unlicensed source');
  seen.add(row.id);const record=Object.fromEntries(recordKeys.map(k=>[k,textField(row[k])]));
  record.lat=typeof row.lat==='number'&&Math.abs(row.lat)<=90?row.lat:null;
  record.lon=typeof row.lon==='number'&&Math.abs(row.lon)<=180?row.lon:null;
  if(!record.coordinateSource||isGoogleSource(record.coordinateSource)||record.lat===null||record.lon===null){record.lat=null;record.lon=null;record.coordinateSource='';}
  if(record.googlePlaceId&&!/^[A-Za-z0-9_-]{8,500}$/.test(record.googlePlaceId))record.googlePlaceId='';
  return record;
 });
 const coverage=snapshot.coverage.filter(x=>x&&districts.has(x.district)).map(x=>({district:x.district,searchDate:textField(x.searchDate,20),notes:textField(x.notes),sources:Array.isArray(x.sources)?x.sources.slice(0,30).map(y=>({title:textField(y?.title,300),url:textField(y?.url,2000)})).filter(y=>/^https?:\/\//i.test(y.url)&&!isGoogleSource(y.url)):[]}));
 return {snapshot_date:textField(snapshot.snapshot_date,20),records,coverage};
}
export function createHandler({origins,authenticate,actor,snapshot,consume,env,googleFetch=fetch}){
 const allowed=new Set(origins);
 return async req=>{
  const origin=req.headers.get('origin');
  const cors={'Vary':'Origin','Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type, apikey'};
  if(origin&&allowed.has(origin))cors['Access-Control-Allow-Origin']=origin;
  const out=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
  if(origin&&!allowed.has(origin))return out({error:'Origin izinli değil.'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  try{
   const auth=req.headers.get('authorization')||'';
   if(!/^Bearer\s+\S+$/i.test(auth))return out({error:'ERP oturumu gerekli.'},401);
   const uid=await authenticate(auth.replace(/^Bearer\s+/i,''));
   if(!uid)return out({error:'ERP oturumu geçersiz.'},401);
   const user=await actor(uid);
   if(!canReadMarket(user))return out({error:'Pazar istihbaratı yetkisi gerekli.'},403);
   const url=new URL(req.url);const prefix='/market-intelligence/';const index=url.pathname.indexOf(prefix);const path=index>=0?url.pathname.slice(index+prefix.length):'';
   if(path==='inventory'&&req.method==='GET'){
    if(url.searchParams.get('province')!=='Bursa')return out({error:'Pilot il Bursa.'},400);
    const saved=await snapshot();
    if(!saved)return out({error:'Yetkili envanter içe aktarımı bekleniyor.'},503);
    const data=sanitizeSnapshot(saved);
    const serverKey=env('MARKET_PLACES_SERVER_KEY');
    const browserKey=env('MARKET_MAPS_BROWSER_KEY');
    const mapId=env('MARKET_MAPS_MAP_ID');
    const mapsReady=Boolean(browserKey&&browserKey!==serverKey&&mapId);
    return out({...data,maps:{browserKey:mapsReady?browserKey:'',mapId:mapsReady?mapId:'',placesConfigured:Boolean(serverKey&&serverKey!==browserKey),mapsConfigured:mapsReady},permissions:{export:['CEO','GENERAL_MANAGER'].includes(user.role)}});
   }
   const search=path==='google/search'&&req.method==='POST';
   const detail=path.startsWith('google/place/')&&req.method==='GET';
   if(!search&&!detail)return out({error:'Bilinmeyen işlem.'},404);
   const key=env('MARKET_PLACES_SERVER_KEY');
   if(!key||key===env('MARKET_MAPS_BROWSER_KEY'))return out({error:'Ayrı Places sunucu anahtarı yapılandırılmadı.'},503);
   let endpoint,opts,mask;
   if(search){
    if(Number(req.headers.get('content-length')||0)>4096)return out({error:'Sorgu çok uzun.'},413);
    const raw=await req.text();if(raw.length>4096)return out({error:'Sorgu çok uzun.'},413);
    let body;try{body=JSON.parse(raw)}catch{return out({error:'Geçersiz sorgu.'},400)}
    const q=typeof body?.query==='string'?body.query.trim():'';
    if(!q||q.length>300||!districts.has(body?.district))return out({error:'Bursa ilçesi ve arama terimi gerekli.'},400);
    endpoint='https://places.googleapis.com/v1/places:searchText';
    opts={method:'POST',body:JSON.stringify({textQuery:q+', '+body.district+', Bursa, Türkiye',languageCode:'tr',regionCode:'TR',pageSize:20})};
    mask=fields.split(',').map(f=>'places.'+f).join(',');
   }else{
    const placeId=path.slice('google/place/'.length);
    if(!/^[A-Za-z0-9_-]{8,500}$/.test(placeId))return out({error:'Geçersiz Place ID.'},400);
    const saved=await snapshot();
    if(!saved||!sanitizeSnapshot(saved).records.some(r=>r.googlePlaceId===placeId))return out({error:'Place ID envanterde yok.'},404);
    endpoint='https://places.googleapis.com/v1/places/'+encodeURIComponent(placeId)+'?languageCode=tr&regionCode=TR';
    opts={method:'GET'};mask=fields;
   }
   if(!await consume(uid))return out({error:'Sorgu kotası doldu.'},429);
   let res;try{res=await googleFetch(endpoint,{...opts,headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':mask},signal:AbortSignal.timeout(20000),redirect:'error',cache:'no-store'})}catch{return out({error:'Google bağlantısı kurulamadı.'},502)}
   if(!res.ok)return out({error:'Google sorgusu tamamlanamadı.'},res.status===429?429:res.status===404?404:502);
   const body=await res.text();if(body.length>2000000)return out({error:'Google yanıtı çok büyük.'},502);
   // Never persist or log Google responses. Only send this user-triggered response.
   const parsed=JSON.parse(body);
   return out(search?{places:Array.isArray(parsed.places)?parsed.places:[]}:parsed);
  }catch{return out({error:'ERP hizmeti hazır değil veya geçici hata var.'},503)}
 };
}

