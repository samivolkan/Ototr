export function splitLegalParts(id, body) {
  const text=String(body||'').trim();
  const escaped=String(id).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const pattern=new RegExp('(?:^|\\s)('+escaped+'\\.\\d{1,2}[a-z]?)\\s+','g');
  const matches=[];
  let last=0, suffix='';
  for(const m of text.matchAll(pattern)){
    const rank=m[1].slice(String(id).length+1).match(/^(\d+)([a-z]?)$/);
    const n=Number(rank[1]), s=rank[2];
    if(/(?:madde|maddesi)\s*$/iu.test(text.slice(0,m.index))||n<last||(n===last&&s<suffix))continue;
    matches.push(m);last=n;suffix=s;
  }
  if(!matches.length)return [{id:String(id),text}];
  const parts=[];
  const prefix=text.slice(0,matches[0].index).trim();
  if(prefix)parts.push({id:String(id),text:prefix});
  matches.forEach((m,i)=>{
    const value=text.slice(m.index+m[0].length,matches[i+1]?.index??text.length).trim();
    if(parts.at(-1)?.id===m[1])parts.at(-1).text+=' '+value;
    else parts.push({id:m[1],text:value});
  });
  return parts;
}
