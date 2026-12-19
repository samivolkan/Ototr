export function splitLegalParts(id, body) {
  const text=String(body||'').trim();
  const escaped=String(id).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const pattern=new RegExp('(?:^|\\s)('+escaped+'\\.\\d{1,2}[a-z]?)\\s+','g');
  const matches=[...text.matchAll(pattern)];
  if(!matches.length)return [{id:String(id),text}];
  const parts=[];
  if(text.slice(0,matches[0].index).trim())parts.push({id:String(id),text:text.slice(0,matches[0].index).trim()});
  matches.forEach((m,i)=>{
    const start=m.index+m[0].length;
    const end=matches[i+1]?.index??text.length;
    const value=text.slice(start,end).trim();
    if(parts.at(-1)?.id===m[1])parts.at(-1).text+=' '+value;
    else parts.push({id:m[1],text:value});
  });
  return parts;
}
