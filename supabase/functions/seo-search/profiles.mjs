import {google,root,safeCode} from './report.mjs';
const clean=v=>String(v||'').replace(/\D/g,'').slice(-10);
const fold=v=>String(v||'').toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export function matchProfile(branch,phone,locations){
  const [,city,district]=new URL(branch.url).pathname.split('/');
  const matches=locations.filter(loc=>{
    const title=fold(loc.title).replace(/\s/g,'');
    if(!title.includes('ototr')||!/^locations\/\d+$/.test(loc.name)||loc.openInfo?.status==='CLOSED_PERMANENTLY')return false;
    const phones=[loc.phoneNumbers?.primaryPhone,...(loc.phoneNumbers?.additionalPhones||[])].map(clean);
    const area=fold([loc.title,loc.storefrontAddress?.locality,loc.storefrontAddress?.administrativeArea,...(loc.storefrontAddress?.addressLines||[])].join(' '));
    const exact=(loc.websiteUri||'').split(/[?#]/)[0].replace(/\/$/,'')===branch.url;
    return exact||(phone?.length===10&&phones.includes(phone)&&(area.includes(district)||area.includes(city)));
  });
  return matches.length===1?matches[0]:null;
}
export async function directory(token){
  const results=new Map();
  async function list(url,key){
    let cursor='',all=[];
    do{
     const target=new URL(url);
     if(cursor)target.searchParams.set('pageToken',cursor);
     const data=await google(target.href,token,null);
     all.push(...(data[key]||[]));cursor=data.nextPageToken;
    }while(cursor&&all.length<500);
    return all;
  }
  const accounts=await list('https://mybusinessaccountmanagement.googleapis.com/v1/accounts','accounts');
  for(const a of accounts){
    if(!/^accounts\/\d+$/.test(a.name))continue;
    const locs=await list('https://mybusinessbusinessinformation.googleapis.com/v1/'+a.name+'/locations?readMask=name,title,phoneNumbers,websiteUri,storefrontAddress,openInfo&pageSize=100','locations');
    for(const loc of locs)results.set(loc.name,loc);
  }
  return [...results.values()];
}
const metricMap={CALL_CLICKS:'calls',BUSINESS_DIRECTION_REQUESTS:'directions',WEBSITE_CLICKS:'website'};
export function summarize(body,start,end){
  const byDate=new Map();
  for(const item of body.multiDailyMetricTimeSeries||[])for(const series of item.dailyMetricTimeSeries||[]){
    const key=metricMap[series.dailyMetric];
    if(!key||series.dailySubEntityType)continue;
    for(const point of series.timeSeries?.datedValues||[]){
      const d=point.date||{},date=[d.year,('0'+d.month).slice(-2),('0'+d.day).slice(-2)].join('-');
      const value=Number(point.value??0);
      if(date<start||date>end||!Number.isSafeInteger(value)||value<0)throw Error('GBP_INVALID_METRIC');
      const row=byDate.get(date)||{};
      if(key in row)throw Error('GBP_DUPLICATE');
      row[key]=value;byDate.set(date,row);
    }
  }
  const totals={calls:0,directions:0,website:0};
  for(let ms=Date.parse(start);ms<=Date.parse(end);ms+=86400000){
    const row=byDate.get(new Date(ms).toISOString().slice(0,10));
    for(const key of Object.keys(totals)){
      if(row?.[key]==null)throw Error('GBP_INCOMPLETE');
      totals[key]+=row[key];
    }
  }
  return totals;
}
export function choices(locations){
  return locations.filter(loc=>fold(loc.title).replace(/\s/g,'').includes('ototr')&&/^locations\/\d+$/.test(loc.name)&&loc.openInfo?.status!=='CLOSED_PERMANENTLY')
    .map(loc=>({key:loc.name,title:loc.title,area:[loc.storefrontAddress?.locality,loc.storefrontAddress?.administrativeArea,...(loc.storefrontAddress?.addressLines||[])].filter(Boolean).join(' · ').slice(0,180)}));
}
export function resolveProfile(branch,phone,locations,chosen={}){
  const selection=chosen[branch.url];
  if(selection)return choices(locations).some(x=>x.key===selection.key)?locations.find(x=>x.name===selection.key):null;
  return matchProfile(branch,phone,locations.filter(item=>!Object.values(chosen).some(x=>x.key===item.name)));
}
export async function profiles(token,branches,old,chosen={},provided=null){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
  const date=n=>new Date(Date.parse(today)-86400000*n).toISOString().slice(0,10);
  const start=date(30),end=date(3),params=new URLSearchParams();
  for(const metric of Object.keys(metricMap))params.append('dailyMetrics',metric);
  for(const [part,day] of [['start_date',start],['end_date',end]]){
    day.split('-').forEach((v,i)=>params.set('dailyRange.'+part+'.'+['year','month','day'][i],String(+v)));
  }
  const locations=provided||await directory(token);
  const rows=await Promise.all(branches.map(async branch=>{
    const url=branch.url;
    try{
      if(new URL(url).origin!==root)throw Error('BRANCH_UNKNOWN');
      let phone='';
      if(!chosen[url]){
        const doc=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6000)});
        if(!doc.ok)throw Error('BRANCH_UNKNOWN');
        phone=clean((await doc.text()).match(/"telephone"\s*:\s*"([^"]{6,24})"/i)?.[1]);
      }
      const match=resolveProfile(branch,phone,locations,chosen);
      if(!match)throw Error('PROFILE_UNMATCHED');
      const body=await google('https://businessprofileperformance.googleapis.com/v1/'+match.name+':fetchMultiDailyMetricsTimeSeries?'+params,token,null);
      return {url,start,end,profileTitle:match.title,locationKey:match.name,...summarize(body,start,end),checked:new Date().toISOString()};
    }catch(e){
      const last=old?.rows?.find(x=>x.url===url);
      return {...last,url,error:safeCode(e)};
    }
  }));
  if(rows.every(r=>r.error)&&old?.rows?.some(r=>r.checked))throw Error('GBP_UNAVAILABLE');
  return {rows,start,end};
}
