export const PROPERTY='sc-domain:ototr.com';
const ENDPOINT='https://searchconsole.googleapis.com/mcp';
const VERSION='2025-03-26';
export async function fetchPeriods(token,periods,fetcher=fetch) {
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
  await rpc(1,'initialize',{protocolVersion:VERSION,capabilities:{},clientInfo:{name:'ototr-seo-sync',version:'1.0'}});
  const list=await rpc(2,'tools/call',{name:'sites_list',arguments:{}});
  if(!findProperty(list))throw Error('PROPERTY_NOT_VISIBLE');
  const results=[];
  for(const period of periods){
    const rows=[];let capped=false;
    for(let offset=0;offset<2000;offset+=1000){
      const result=await rpc(3+offset,'tools/call',{name:'query',arguments:{
        siteUrl:PROPERTY,...period,dimensions:['QUERY','PAGE'],type:'WEB',dataState:'FINAL',rowLimit:1000,startRow:offset
      }});
      const part=findRows(result);
      if(!part)throw Error('MCP_ROWS_UNRECOGNIZED');
      rows.push(...part);
      if(part.length<1000)break;
      if(offset===1000)capped=true;
    }
    results.push({period,rows,capped});
  }
  return results;
}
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
