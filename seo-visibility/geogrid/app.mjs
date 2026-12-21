import {PILOT,points,template,parseCSV,validate,stats,color} from './model.mjs';
let rows=[];const $=id=>document.getElementById(id);
for(const k of PILOT.keywords){const o=document.createElement('option');o.value=o.textContent=k;$('keyword').append(o);}
function download(name,body,type){const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function render(){const keyword=$('keyword').value;const data=new Map(rows.filter(r=>r.keyword===keyword).map(r=>[r.point,r]));
  for(const field of ['ototr','rival']){$(field).replaceChildren();for(const p of points()){const v=data.get(p.point)?.[field];const b=document.createElement('button');b.className=color(v);b.textContent=typeof v==='number'?v:v==='not_found'?'20+':v==='failed'?'!':'—';b.title=p.point+' · '+p.lat+', '+p.lng;b.setAttribute('aria-label',p.point+' '+b.textContent);b.onclick=()=>{$('point').textContent=p.point+' · '+p.lat+', '+p.lng+' · OtoTR: '+(data.get(p.point)?.ototr||'ölçülmedi')+' · Rakip: '+(data.get(p.point)?.rival||'ölçülmedi');};$(field).append(b);}}
  const s=stats(rows,keyword);$('metrics').textContent=s.paired?'Ortak ölçüm: '+s.paired+'/49 | İlk 3: OtoTR '+s.ototr.top3+'/'+s.paired+' · Rakip '+s.rival.top3+'/'+s.paired+' | OtoTR önde: '+s.wins+' · Rakip önde: '+s.losses:'Ortak ölçüm: 0/49 — sıralama karşılaştırması henüz yapılamaz.';
  const n=PILOT.keywords.reduce((a,k)=>a+stats(rows,k).paired,0);$('status').textContent=n===147?'147/147 ortak ölçüm':n+'/147 ortak ölçüm';$('report').disabled=!n;
}
$('keyword').onchange=render;
$('template').onclick=()=>download('OTOTR_Nilufer_GeoGrid_template.csv','\uFEFF'+template(),'text/csv;charset=utf-8');
$('upload').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>500000)throw Error('Dosya 500 KB sınırını aşıyor.');const next=validate(parseCSV(await f.text()));rows=next;$('message').textContent='CSV doğrulandı. Kaynağın gerçek Google Haritalar sonuçları olduğunu ayrıca kontrol edin.';render();}catch(err){$('message').textContent='İçe aktarma reddedildi; önceki veri korundu: '+err.message;}finally{e.target.value='';}};
$('report').onclick=()=>download('OTOTR_Nilufer_GeoGrid_ajan.json',JSON.stringify({pilot:PILOT,summary:PILOT.keywords.map(keyword=>({keyword,...stats(rows,keyword)})),rows,reviewRequired:true},null,2),'application/json');
render();
