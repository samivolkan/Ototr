export function periodsAt(now=Date.now()){
 const day=n=>new Date(now-n*86400000).toISOString().slice(0,10);
 return [{startDate:day(31),endDate:day(4)},{startDate:day(59),endDate:day(32)}];
}
export function analyze(current,previous){
 const valid=r=>Array.isArray(r.keys)&&typeof r.keys[0]==='string'&&typeof r.keys[1]==='string'&&Number.isFinite(r.position)&&r.impressions>0;
 const rows=current.filter(valid), old=new Map(previous.filter(valid).map(r=>[JSON.stringify(r.keys),r]));
 const urls=new Map(), pages=new Map();
 for(const r of rows){
  const [query,page]=r.keys;
  if(!page.startsWith('https://ototr.com/'))continue;
  const set=urls.get(query)||new Set();if(r.impressions>=30)set.add(page);urls.set(query,set);
  const list=pages.get(page)||[];list.push(r);pages.set(page,list);
 }
 const findings=[];
 for(const [page,list] of pages){
  const add=(kind,score,reason,action,subset)=>{
   const evidence=[...subset].sort((a,b)=>b.impressions-a.impressions).slice(0,5).map(r=>({
    query:r.keys[0],clicks:r.clicks,impressions:r.impressions,position:r.position,
    previousClicks:old.get(JSON.stringify(r.keys))?.clicks??null,
    otherPages:kind==='overlap'?[...(urls.get(r.keys[0])||[])].filter(u=>u!==page):[]
   }));
   findings.push({page,kind,score,reason,action,evidence});
  };
  const low=list.filter(r=>r.position>=31);
  if(low.length)add('position',Math.min(100,Math.round(Math.log10(1+low.reduce((s,r)=>s+r.impressions,0))*18)),
    '31 ve üzeri konumlarda gösterim var.','Sorguları mevcut sayfanın başlıklarıyla karşılaştır; eksik yanıtları editörle doğrula.',low);
  const ctr=list.filter(r=>r.position<=10&&r.impressions>=100&&r.clicks/r.impressions<0.03);
  if(ctr.length)add('ctr',70,'İlk 10 konumda bazı sorguların CTR değeri %3 altında.',
   'Başlık ve açıklamayı arama niyetiyle karşılaştır; değişikliği onaya sun.',ctr);
  const overlap=list.filter(r=>!/(ototr|oto\s*tr|otorapor)/i.test(r.keys[0])&&(urls.get(r.keys[0])?.size||0)>1&&r.impressions>=30);
  if(overlap.length)add('overlap',60,'Aynı sorguda birden fazla URL gözleniyor.',
   'URL’lerin amaçlarını incele; çakışma doğrulanırsa içerik ayrımını değerlendir.',overlap);
  const loss=list.filter(r=>{const p=old.get(JSON.stringify(r.keys));return p&&p.clicks>=5&&r.clicks<p.clicks*0.7;});
  if(loss.length)add('loss',80,'Her iki dönemde görülen bazı sorgularda tıklama düşmüş.',
   'Sıralama, gösterim ve mevsimselliği inceleyip kaybın nedenini doğrula.',loss);
 }
 return findings.sort((a,b)=>b.score-a.score).slice(0,10);
}
export function measure(rows,page){
 const matches=rows.filter(r=>r.keys?.[1]===page);
 if(!matches.length)return null;
 return {clicks:matches.reduce((s,r)=>s+(r.clicks||0),0),impressions:matches.reduce((s,r)=>s+(r.impressions||0),0)};
}
