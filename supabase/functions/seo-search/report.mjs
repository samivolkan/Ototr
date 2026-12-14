export const property='sc-domain:ototr.com', root='https://ototr.com';
export const gscScope='https://www.googleapis.com/auth/webmasters.readonly', gaScope='https://www.googleapis.com/auth/analytics.readonly';
const branch=/^\/([a-z0-9-]+)\/([a-z0-9-]+)\/oto-ekspertiz\/?$/;
const names={nilufer:'Nilüfer',inegol:'İnegöl',gebze:'Gebze',kocaeli:'Kocaeli',bursa:'Bursa'};
const name=s=>names[s]||s.split('-').map(x=>x[0]?.toLocaleUpperCase('tr')+x.slice(1)).join(' ');
export function inventory(xml,html){
  if(!/<urlset[\s>]/i.test(xml))throw Error('SITEMAP_FORMAT');
  const all=new Set();
  for(const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/ig)){
    const u=new URL(m[1].replaceAll('&amp;','&'));
    if(u.origin===root&&!u.username&&!u.password&&!u.hash) all.add(u.href);
  }
  const branches=new Map();
  for(const m of html.matchAll(/\bhref=["']([^"']+)["']/ig)){
    let u;try{u=new URL(m[1],root)}catch{continue}
    const match=u.pathname.match(branch);
    if(u.origin!==root||!match||u.username||u.password)continue;
    const url=root+u.pathname;
    branches.set(url,{url,name:name(match[1])+' '+name(match[2]),inSitemap:all.has(url)});
  }
  if(!all.size||!branches.size)throw Error('INVENTORY_EMPTY');
  return {urls:[...new Set([...all,...branches.keys()])],sitemapSize:all.size,branches:[...branches.values()].sort((a,b)=>a.name.localeCompare(b,'tr'))};
}
export async function catalog(){
  async function get(path){
    const res=await fetch(root+path,{signal:AbortSignal.timeout(12000),redirect:'error'});
    if(!res.ok)throw Error('INVENTORY_'+res.status);
    return res.text();
  }
  return inventory(...await Promise.all([get('/sitemap.xml'),get('/subeler')]));
}
export async function google(url,token,body){
  const r=await fetch(url,{method:body?'POST':'GET',signal:AbortSignal.timeout(10000),redirect:'error',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const data=await r.json().catch(()=>null);
  if(!r.ok||!data){
    const code=data?.error?.details?.find(x=>x.reason)?.reason;
    throw Error(code==='SERVICE_DISABLED'?'API_DISABLED':'GOOGLE_'+r.status);
  }
  return data;
}
const date=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+86400000*n).toISOString().slice(0,10);
const metrics=row=>({clicks:row.clicks,impressions:row.impressions,ctr:row.ctr,position:row.position});
export async function performanceReport(token,branches){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date());
  const query=async(startDate,endDate,dimensions,page,rowLimit=1000)=>{
    const body={startDate,endDate,dimensions,type:'web',dataState:'final',rowLimit};
    if(page)body.dimensionFilterGroups=[{filters:[{dimension:'page',operator:'equals',expression:page}]}];
    const result=await google('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query',token,body);
    return (result.rows||[]).map(r=>({key:r.keys?.[0],...metrics(r)}));
  };
  const dates=await query(date(today,-34),today,['date']);
  const end=dates.map(r=>r.key).sort().at(-1);
  if(!end)throw Error('NO_FINAL_DATA');
  const start=date(end,-27),prevStart=date(start,-28),prevEnd=date(start,-1);
  async function summary(page){
    const [total,previous,days,queries]=await Promise.all([
      query(start,end,[],page),query(prevStart,prevEnd,[],page),query(start,end,['date'],page),query(start,end,['query'],page,150)
    ]);
    return {total:total[0]||null,previous:previous[0]||null,days,queries};
  }
  const site=await summary();
  const pages=await query(start,end,['page'],null,2500);
  const byBranch={};
  for(const {url} of branches)byBranch[url]=await summary(url);
  return {start,end,prevStart,prevEnd,site,pages,byBranch};
}
export function verdict(v){
  if(v==='PASS')return 'indexed';
  if(v==='NEUTRAL'||v==='FAIL')return 'excluded';
  return 'unknown';
}
export async function inspections(token,urls,oldRows=[]){
  const previous=new Map(oldRows.map(r=>[r.url,r])),rows=[];
  const inspect=async url=>{
    try{
      const data=await google('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',token,{inspectionUrl:url,siteUrl:property,languageCode:'tr-TR'});
      const d=data.inspectionResult?.indexStatusResult;
      if(!d)throw Error('MISSING_RESULT');
      const old=previous.get(url),state=verdict(d.verdict),prior=old?.checked?old:old?.lastKnown;
      const changedAt=prior&&prior.state!=='unknown'&&state!=='unknown'&&prior.state!==state?new Date().toISOString():prior?.changedAt;
      return {url,state,changedAt,reason:d.coverageState,crawl:d.lastCrawlTime,canonical:d.googleCanonical,checked:new Date().toISOString()};
    }catch(e){
      const old=previous.get(url);
      return {url,state:'unknown',error:safeCode(e),lastKnown:old?.checked?{state:old.state,checked:old.checked}:old?.lastKnown};
    }
  };
  // Bound requests to stay inside the property inspection quota.
  if(urls.length>250)throw Error('INSPECTION_LIMIT');
  for(let i=0;i<urls.length;i+=7){
    const batch=await Promise.all(urls.slice(i,i+7).map(inspect));
    if(!i&&batch.every(x=>x.error&&['API_DISABLED','GOOGLE_401','GOOGLE_403','GOOGLE_429'].includes(x.error)))throw Error(batch[0].error);
    rows.push(...batch);
  }
  if(!rows.some(r=>r.checked))throw Error('INSPECTION_FAILED');
  return {rows};
}
export async function analyticsReport(token,id,startDate,endDate){
  if(!/^\d+$/.test(id))throw Error('GA_PROPERTY_REQUIRED');
  const report=await google('https://analyticsdata.googleapis.com/v1beta/properties/'+id+':runReport',token,{
    dateRanges:[{startDate,endDate}],dimensions:[{name:'landingPage'}],
    dimensionFilter:{andGroup:{expressions:[
      {filter:{fieldName:'sessionDefaultChannelGroup',stringFilter:{matchType:'EXACT',value:'Organic Search'}}},
      {filter:{fieldName:'hostName',inListFilter:{values:['ototr.com','www.ototr.com']}}}
    ]}},metrics:[{name:'sessions'},{name:'engagedSessions'},{name:'keyEvents'}],limit:'1000'
  });
  return {start:startDate,end:endDate,rows:(report.rows||[]).map(r=>({path:r.dimensionValues[0].value,sessions:+r.metricValues[0].value,engaged:+r.metricValues[1].value,events:+r.metricValues[2].value}))};
}
export function safeCode(e){
  return /^[A-Z][A-Z_0-9]{2,60}$/.test(e?.message)?e.message:'SOURCE_UNAVAILABLE';
}
