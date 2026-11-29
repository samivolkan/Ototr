export const categories={knowledge:'Bilgi',brand:'Marka kuralı',example:'Onaylı örnek',correction:'Düzeltme'};
export const agents=['all','SEO-01','SEO-02','SEO-03','SEO-04'];
export function validateContent(input={}){
 const get=(k,max,required=false)=>{const v=String(input[k]??'').trim();if((required&&!v)||v.length>max)throw Error('INVALID_'+k.toUpperCase());return v;};
 const c={title:get('title',180,true),body:get('body',20000,true),category:get('category',30,true),branch:get('branch',100,true),agent:get('agent',30,true),source_url:get('source_url',1500),valid_until:get('valid_until',10),change_note:get('change_note',1500,true)};
 if(!categories[c.category]||!agents.includes(c.agent))throw Error('INVALID_CATEGORY');
 if(c.source_url){let u;try{u=new URL(c.source_url)}catch{throw Error('INVALID_URL')};if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('INVALID_URL');}
 if(c.valid_until){const d=new Date(c.valid_until+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(c.valid_until)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==c.valid_until)throw Error('INVALID_DATE');}
 if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:GOCSPX-|ya29\.|sk-proj-)[A-Za-z0-9_-]+/.test(c.body+' '+c.source_url))throw Error('SECRET_DETECTED');
 return c;
}
const tokens=s=>[...new Set(String(s).toLocaleLowerCase('tr-TR').normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter(t=>t.length>2))];
export function selectKnowledge(records,{query='',branch='all',agent='all',today=new Date().toISOString().slice(0,10)}={}){
 const terms=tokens(query),eligible=records.filter(r=>!r.archived&&r.approved_revision===r.version&&(!r.valid_until||r.valid_until>=today)&&(r.branch==='all'||r.branch===branch)&&(r.agent==='all'||r.agent===agent));
 const ranked=eligible.map(r=>{const body=tokens(r.title+' '+r.body),title=tokens(r.title);const matches=terms.filter(t=>body.includes(t));return {...r,score:matches.length+terms.filter(t=>title.includes(t)).length*2,matched:matches};}).filter(r=>r.score>0||['brand','correction'].includes(r.category));
 ranked.sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title,'tr'));
 // Always include applicable brand rules and corrections before ordinary evidence.
 const mandatory=ranked.filter(r=>['brand','correction'].includes(r.category)),other=ranked.filter(r=>!['brand','correction'].includes(r.category));
 const sources=[...mandatory,...other].slice(0,12),groups=new Map();
 for(const r of sources){const key=r.title.toLocaleLowerCase('tr-TR').trim();const old=groups.get(key)||[];old.push(r);groups.set(key,old)}
 const conflicts=[...groups.values()].filter(g=>new Set(g.map(r=>r.body.trim())).size>1).map(g=>({title:g[0].title,ids:g.map(r=>r.document_id)}));
 return {sources,conflicts,eligibleCount:eligible.length,truncated:ranked.length>sources.length,method:'Sözcük eşleşmesi + kapsam kuralları; anlamsal çelişki analizi veya LLM yanıtı değildir.'};
}
