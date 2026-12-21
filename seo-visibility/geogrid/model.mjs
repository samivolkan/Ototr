export const PILOT = Object.freeze({
  branch: 'Bursa Nilüfer', center: [40.204876,28.945941], spacingKm: 1, size: 7, depth:20,
  keywords:['oto ekspertiz','oto ekspertiz fiyatları','araç ekspertiz'],
  businesses:[{name:'OtoTR Nilüfer',id:'ChIJs4ef6RMEEQYRTfkOwwx-74s'},{name:'Otorapor Küçük Sanayi',id:'ChIJbSjuSkkRyhQR3_hUoa0qmrE'}]
});
export function points() {
  const [lat,lng]=PILOT.center;
  return Array.from({length:49},(_,i)=>({point:'G'+String(i+1).padStart(2,'0'),lat:+(lat+(3-Math.floor(i/7))/111.195).toFixed(6),lng:+(lng+(i%7-3)/(111.195*Math.cos(lat*Math.PI/180))).toFixed(6)}));
}
export const columns=['keyword','point','lat','lng','ototr_place_id','rival_place_id','ototr','rival','measured_at','provider','evidence','depth'];
export const template=()=>[columns.join(','),...PILOT.keywords.flatMap(keyword=>points().map(p=>[keyword,p.point,p.lat,p.lng,...PILOT.businesses.map(b=>b.id),'','','','','',PILOT.depth].join(',')))].join('\n');
export function parseCSV(text) {
  const rows=[];let row=[],field='',quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
    else if(c==='"'&&field==='')quoted=true;else if(c===','){row.push(field);field='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(v=>v!==''))rows.push(row);row=[];field='';}else field+=c;}
  if(quoted)throw Error('Kapanmamış CSV tırnağı.');
  row.push(field);if(row.some(v=>v!==''))rows.push(row);
  if(JSON.stringify(rows.shift())!==JSON.stringify(columns))throw Error('CSV başlıkları şablonla aynı olmalı.');
  return rows.map((r,i)=>{if(r.length!==columns.length)throw Error('Satır '+(i+2)+': sütun sayısı hatalı');return Object.fromEntries(columns.map((c,j)=>[c,r[j].trim()]));});
}
function rank(v,depth){if(v===''||v==='failed'||v==='not_found')return v; if(!/^\d+$/.test(v)||+v<1||+v>depth)throw Error('Geçersiz sıra: '+v);return +v;}
export function validate(rows){
  const seen=new Set(),grid=new Map(points().map(p=>[p.point,p]));let provider=null,first=Infinity,last=-Infinity;
  if(rows.length>147)throw Error('En fazla 147 satır.');
  const valid=rows.map(r=>{
    const p=grid.get(r.point),key=r.keyword+'|'+r.point;
    if(!PILOT.keywords.includes(r.keyword)||!p||seen.has(key))throw Error('Geçersiz veya tekrarlanan nokta: '+key);
    seen.add(key);
    if(!r.lat||!r.lng||!Number.isFinite(+r.lat)||!Number.isFinite(+r.lng)||Math.abs(+r.lat-p.lat)>0.00005||Math.abs(+r.lng-p.lng)>0.00005)throw Error('Koordinat şablonla uyuşmuyor: '+key);
    if(r.ototr_place_id!==PILOT.businesses[0].id||r.rival_place_id!==PILOT.businesses[1].id||+r.depth!==20)throw Error('İşletme kimliği veya arama derinliği hatalı.');
    const ototr=rank(String(r.ototr),20),rival=rank(String(r.rival),20);
    if(typeof ototr==='number'&&ototr===rival)throw Error('İki farklı işletme aynı sırada olamaz.');
    if(ototr!==''||rival!==''){
      const at=Date.parse(r.measured_at);
      if(!r.provider||!r.evidence||!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d\d:\d\d)$/.test(r.measured_at)||!Number.isFinite(at)||at>Date.now()+300000)throw Error('Ölçüm kaynağı, kanıt ve ISO saat gerekli: '+key);
      if(provider&&provider!==r.provider)throw Error('Bir turda tek sağlayıcı kullanılmalı.');
      provider=r.provider;first=Math.min(first,at);last=Math.max(last,at);
    }
    return {...r,ototr,rival};
  });
  if(last-first>86400000)throw Error('Aynı turda ölçümler en fazla 24 saat aralıklı olmalı.');
  return valid;
}
const measured=v=>typeof v==='number'||v==='not_found';
export function stats(rows,keyword){
  const list=rows.filter(r=>r.keyword===keyword);
  const both=list.filter(r=>measured(r.ototr)&&measured(r.rival));
  const metrics=field=>({top3:both.filter(r=>typeof r[field]==='number'&&r[field]<=3).length,top10:both.filter(r=>typeof r[field]==='number'&&r[field]<=10).length,notFound:both.filter(r=>r[field]==='not_found').length});
  return {paired:both.length,total:49,ototr:metrics('ototr'),rival:metrics('rival'),wins:both.filter(r=>(r.ototr==='not_found'?21:r.ototr)<(r.rival==='not_found'?21:r.rival)).length,losses:both.filter(r=>(r.ototr==='not_found'?21:r.ototr)>(r.rival==='not_found'?21:r.rival)).length};
}
export const color=v=>v==='failed'?'failed':v==='not_found'?'not-found':typeof v!=='number'?'missing':v<=3?'top3':v<=10?'top10':'top20';
