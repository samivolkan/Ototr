export const PROPERTY='sc-domain:ototr.com';
export const ENDPOINT='https://searchconsole.googleapis.com/mcp';
const VERSION='2025-03-26';
export function unpack(value, depth=0) {
  if(depth>8||value==null)return [];
  if(typeof value==='string'){
    try{return unpack(JSON.parse(value),depth+1);}catch{return [];}
  }
  if(Array.isArray(value))return value.flatMap(v=>unpack(v,depth+1));
  if(typeof value!=='object')return [];
  return [value,...Object.values(value).flatMap(v=>unpack(v,depth+1))];
}
export function findProperty(result) {
  return unpack(result).find(v=>(v.siteUrl||v.site_url)===PROPERTY)||null;
}
export function findRows(result) {
  return unpack(result).find(v=>Array.isArray(v.rows))?.rows??null;
}
export function testPeriod(now=Date.now()) {
  const day=n=>new Date(now-n*86400000).toISOString().slice(0,10);
  return {startDate:day(10),endDate:day(4)};
}
export async function runMcp(token, fetcher=fetch) {
  let session='';
  async function rpc(id,method,params) {
    const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream',
      Authorization:'Bearer '+token,'MCP-Protocol-Version':VERSION};
    if(session)headers['Mcp-Session-Id']=session;
    const r=await fetcher(ENDPOINT,{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(25000),
      body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
    if(!r.ok)throw Error('MCP_HTTP_'+r.status);
    session=r.headers.get('mcp-session-id')||session;
    const body=await r.text();
    let parsed;
    try{parsed=JSON.parse(body);}catch{
      try{parsed=body.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>JSON.parse(l.slice(5).trim())).find(x=>x.id===id);}catch{}
    }
    if(!parsed||parsed.error||!parsed.result||parsed.result.isError)throw Error('MCP_RPC_ERROR');
    return parsed.result;
  }
  const init=await rpc(1,'initialize',{protocolVersion:VERSION,capabilities:{},clientInfo:{name:'ototr-seo-mcp-pilot',version:'1.0'}});
  const list=await rpc(2,'tools/call',{name:'sites_list',arguments:{}});
  const property=findProperty(list);
  if(!property)throw Error('PROPERTY_NOT_VISIBLE');
  const period=testPeriod();
  const result=await rpc(3,'tools/call',{name:'query',arguments:{
    siteUrl:PROPERTY,...period,dimensions:['PAGE'],type:'WEB',dataState:'FINAL',rowLimit:5
  }});
  const rows=findRows(result);
  if(!rows)throw Error('MCP_ROWS_UNRECOGNIZED');
  return {initialized:!!init.serverInfo,property:PROPERTY,permission:property.permissionLevel||property.permission_level||null,
    period,rows:rows.slice(0,5).map(r=>({page:r.keys?.[0]||null,clicks:r.clicks,impressions:r.impressions,ctr:r.ctr,position:r.position}))};
}
