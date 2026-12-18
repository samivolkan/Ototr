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
export function canPlanMarket(user){return canReadMarket(user)&&(['CEO','GENERAL_MANAGER'].includes(user.role)||(user.role==='FRANCHISE_SALES'&&!user.branch_id)||user.market_plan===true)}
function config(env){const serverKey=env('MARKET_PLACES_SERVER_KEY'),browserKey=env('MARKET_MAPS_BROWSER_KEY'),mapId=env('MARKET_MAPS_MAP_ID');const mapsReady=Boolean(browserKey&&browserKey!==serverKey&&mapId);return {browserKey:mapsReady?browserKey:'',mapId:mapsReady?mapId:'',placesConfigured:Boolean(serverKey&&serverKey!==browserKey),mapsConfigured:mapsReady}}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeText=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
export function createHandler({origins,authenticate,actor,snapshot,consume,env,googleFetch=fetch,nationalData,geoLookup,saveAssessment,savePoint,deactivatePoint,importTransfers}){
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
    return out({...data,maps:config(env),permissions:{export:['CEO','GENERAL_MANAGER'].includes(user.role)}});
   }
   if(path==='national'&&req.method==='GET'){
    if(!nationalData)return out({error:'Ulusal veri henüz hazır değil.'},503);
    const data=await nationalData();
    return out({...data,maps:config(env),permissions:{export:['CEO','GENERAL_MANAGER'].includes(user.role),plan:canPlanMarket(user),importTransfers:['CEO','GENERAL_MANAGER'].includes(user.role)}});
   }
   if(path==='transfers/import'&&req.method==='POST'){
    if(!['CEO','GENERAL_MANAGER'].includes(user.role))return out({error:'Yalnız CEO ve Genel Müdür veri içe aktarabilir.'},403);
    if(!importTransfers)return out({error:'İçe aktarım hazır değil.'},503);
    const raw=await req.text();if(raw.length>25000)return out({error:'İstek çok uzun.'},413);
    let b;try{b=JSON.parse(raw)}catch{return out({error:'Geçersiz JSON.'},400)}
    const items=b?.items,period=b?.period,sourceUrl=b?.sourceUrl;
    if(typeof period!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||typeof sourceUrl!=='string'||sourceUrl.length>700||!/^https:\/\/(data|veriportali)\.tuik\.gov\.tr(\/|$)/.test(sourceUrl)||!Array.isArray(items)||items.length!==81||new Set(items.map(x=>x?.province_code)).size!==81||items.some(x=>!x||!Number.isInteger(x.province_code)||x.province_code<1||x.province_code>81||!Number.isInteger(x.transfer_count)||!Number.isInteger(x.car_transfers)||x.car_transfers<0||x.car_transfers>x.transfer_count||x.transfer_count>100000000))return out({error:'81 farklı il, resmi TÜİK kaynak URL, dönem ve geçerli devir sayıları gerekli.'},400);
    try{const count=await importTransfers(items.map(({province_code,transfer_count,car_transfers})=>({province_code,transfer_count,car_transfers})),period,sourceUrl);return out({count,status:'saved'},201)}catch{return out({error:'İçe aktarım reddedildi: dönem veya kaynak kapsamını kontrol edin.'},400)}
   }
   if((path==='assessment'||path==='point')&&req.method==='POST'){
    if(!canPlanMarket(user))return out({error:'Lokasyon planlama yetkisi gerekli.'},403);
    const raw=await req.text();if(raw.length>9000)return out({error:'İstek çok uzun.'},413);
    let b;try{b=JSON.parse(raw)}catch{return out({error:'Geçersiz JSON.'},400)}
    const p=Number(b.provinceCode),d=b.districtCode==null?null:Number(b.districtCode);
    if(!Number.isInteger(p)||p<1||p>81||d!==null&&!Number.isInteger(d)||!geoLookup)return out({error:'Konum seçin.'},400);
    const geo=await geoLookup(p,d);if(!geo)return out({error:'İl/ilçe eşleşmesi bulunamadı.'},400);
    if(path==='assessment'){
     if(!saveAssessment)return out({error:'Planlama hazır değil.'},503);
     const allowed=['demand','competition','access','economy'];
     const scores=Object.fromEntries(allowed.map(k=>[k,finite(b.scores?.[k],0,100)?b.scores[k]:null]));
     const weights=Object.fromEntries(allowed.map(k=>[k,finite(b.weights?.[k],0,100)?b.weights[k]:25]));
     if(Object.values(weights).reduce((a,c)=>a+c,0)!==100)return out({error:'Ağırlık toplamı 100 olmalı.'},400);
     const finance={};for(const k of ['monthlyRent','fixedCost','avgTicket','variableCost','monthlyVehicles','investment']){const v=b.finance?.[k];finance[k]=finite(v,0,1000000000)?v:null}
     finance.royalty=finite(b.finance?.royalty,0,100)?b.finance.royalty:null;
     const assessment={scores,weights,finance,note:safeText(b.note,1500),mode:'human_review',scoreModel:'balanced-four-v1'};
     const id=await saveAssessment(uid,p,d,assessment,geo);return out({id,status:'review'},201);
    }
    const label=safeText(b.label,160),kind=safeText(b.kind,30),sourceNote=safeText(b.sourceNote,300),sourceUrl=safeText(b.sourceUrl,1000),address=safeText(b.address,500);
    if(!savePoint||!label||!sourceNote||!['notary','gallery','candidate_site','industrial','other'].includes(kind)||isGoogleSource(sourceUrl+' '+sourceNote)||(sourceUrl&&!/^https?:\/\//i.test(sourceUrl)))return out({error:'Nokta adı, türü ve bağımsız kaynak gerekli. Google içeriği kaydedilmez.'},400);
    const lat=b.lat==null?null:b.lat,lon=b.lon==null?null:b.lon;
    if((lat!==null||lon!==null)&&(!finite(lat,35,43)||!finite(lon,25,45)))return out({error:'Koordinat Türkiye sınır aralığında olmalı.'},400);
    const id=await savePoint(uid,{province_code:p,district_code:d,kind,label,address,lat,lon,source_url:sourceUrl||null,source_note:sourceNote});return out({id,status:'saved'},201);
   }
   if(path.startsWith('point/')&&path.endsWith('/deactivate')&&req.method==='POST'){
    if(!canPlanMarket(user)||!deactivatePoint)return out({error:'Nokta düzenleme yetkisi gerekli.'},403);
    const id=path.split('/')[1];if(!uuid.test(id))return out({error:'Geçersiz nokta.'},400);
    await deactivatePoint(id);return out({status:'inactive'});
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
    if(!q||q.length>300)return out({error:'Arama terimi gerekli.'},400);
    let province='Bursa',district='';
    if(body?.provinceCode!=null){
     const p=Number(body.provinceCode),d=body.districtCode==null?null:Number(body.districtCode);if(!geoLookup||!Number.isInteger(p)||p<1||p>81||d!==null&&!Number.isInteger(d))return out({error:'Geçerli il ve ilçe seçin.'},400);
     const g=await geoLookup(p,d);if(!g)return out({error:'İl/ilçe eşleşmesi geçersiz.'},400);province=g.province;district=g.district||'';
    }else{if(!districts.has(body?.district))return out({error:'Bursa ilçesi ve arama terimi gerekli.'},400);district=body.district}
    const pageToken=typeof body?.pageToken==='string'&&body.pageToken.length<=1200?body.pageToken:'';
    endpoint='https://places.googleapis.com/v1/places:searchText';
    opts={method:'POST',body:JSON.stringify({textQuery:[q,district,province,'Türkiye'].filter(Boolean).join(', '),languageCode:'tr',regionCode:'TR',pageSize:20,...(pageToken?{pageToken}:{})})};
    mask=fields.split(',').map(f=>'places.'+f).join(',')+',nextPageToken';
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
   return out(search?{places:Array.isArray(parsed.places)?parsed.places:[],nextPageToken:typeof parsed.nextPageToken==='string'?parsed.nextPageToken:''}:parsed);
  }catch{return out({error:'ERP hizmeti hazır değil veya geçici hata var.'},503)}
 };
}


