import React,{useState} from 'react';
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,CartesianGrid,Tooltip} from 'recharts';
import {Panel,Note,Badge,Metric,Table,Select} from './ui';
const number=n=>n==null?'—':Number(n).toLocaleString('tr-TR',{maximumFractionDigits:2});
const time=value=>value?new Date(value).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'Henüz yok';
export function reportingError(code){
 if(/^ADS_.*_(401|403)$/.test(code||''))return 'Kayıtlı anahtar reklam raporlarını okumaya yetkili değil. Ads Manager hesabına ait Advertiser / Ads API anahtarı gerekir. Yalnız dönüşüm gönderen Conversions API anahtarı veya model API anahtarı rapor erişimi sağlamayabilir.';
 if(/_429$/.test(code||''))return 'OpenAI Ads istek sınırına ulaşıldı. Bir süre sonra tekrar deneyin.';
 if(code==='STORAGE_UNAVAILABLE')return 'Anahtar güvenli depodan okunamadı.';
 return 'Son veri alımı tamamlanamadı. Varsa önceki başarılı rapor korunuyor.';
}
export function ChatReport({reporting}){
 const [selected,setSelected]=useState('all'),[metric,setMetric]=useState('impressions'),[page,setPage]=useState(0);
 const p=reporting?.payload,error=reporting?.lastError;
 const stale=p&&Date.now()-Date.parse(reporting.lastSuccessAt)>2*3600000;
 if(!p)return <Panel title="ChatGPT reklam takibi" subtitle="Gerçek hesap ve kampanya verileri"><div style={{padding:'0 20px 20px'}}><Badge tone="amber">{error?'Rapor erişimi sağlanamadı':'Rapor bekleniyor'}</Badge><Note tone="amber">{error?reportingError(error):'Verileri yenile düğmesiyle kayıtlı anahtarın reklam hesabına erişimini doğrulayın.'}</Note>{error&&<p>Kontrol kodu: {error} · Son deneme: {time(reporting.lastAttemptAt)}</p>}<p>Bağlantı kurulana kadar örnek harcama veya kampanya rakamı gösterilmez.</p></div></Panel>;
 const money=n=>n==null?'—':new Intl.NumberFormat('tr-TR',{style:'currency',currency:p.account.currency}).format(n);
 const choice=p.campaigns.some(c=>c.id===selected)?selected:'all';
 const totals=choice==='all'?p.totals:p.summary.find(r=>r.campaignId===choice);
 const campaigns=p.campaigns.filter(c=>choice==='all'||c.id===choice).map(c=>({...c,...p.summary.find(r=>r.campaignId===c.id)}));
 const rows=p.daily.filter(r=>choice==='all'||r.campaignId===choice);
 const dates=new Map();for(const r of rows){const d=dates.get(r.date)||{date:r.date,value:0};d.value=d.value===null||r[metric]==null?null:d.value+r[metric];dates.set(r.date,d);}
 const graph=[...dates.values()].sort((a,b)=>a.date.localeCompare(b.date));
 const labels={impressions:'Gösterim',clicks:'Tıklama',spend:'Harcama',conversions:'Dönüşüm'};
 return <>
  <Panel title="ChatGPT reklam takibi" subtitle={`${p.account.name} · ${p.account.currency} · ${p.account.timezone}`} action={<Badge tone={error||stale?'amber':'green'}>{error?'Son yenileme başarısız':stale?'Veri güncel değil':'Gerçek API verisi'}</Badge>}>
   <div style={{padding:'0 20px 20px'}}><p>{p.start} — {p.end} · Son 30 gün, bugün dahil · Son başarılı alım: {time(reporting.lastSuccessAt)}</p>
   {error&&<Note tone="amber">{reportingError(error)} Kod: {error}</Note>}
   <Select label="Kampanya" value={choice} onChange={v=>{setSelected(v);setPage(0)}}><option value="all">Tüm kampanyalar</option>{p.campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select>
   <div className="metrics">{[['Gösterim',number(totals?.impressions)],['Tıklama',number(totals?.clicks)],['Harcama',money(totals?.spend)],['CTR',totals?.ctr==null?'—':number(totals.ctr*100)+'%'],['CPC',money(totals?.cpc)],['Dönüşüm',number(totals?.conversions)]].map(([label,value])=><Metric key={label} label={label} value={value} sub="Seçilen dönem · API raporu"/>)}</div>
   <Note>Bugün kısmi olabilir. Harcama ve dönüşümler gecikmeli kesinleşebilir. “—” veri yok anlamına gelir. Dönüşüm penceresi: 30 gün tıklama + 1 gün görüntüleme; reklam etkileşim tarihine göre. Dönüşüm, doğrulanmış ERP satışı değildir.</Note></div>
  </Panel>
  <Panel title="Günlük performans" action={<Select label="Grafik metriği" value={metric} onChange={setMetric}>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</Select>}>
   {graph.length?<div style={{height:280,padding:12}}><ResponsiveContainer width="100%" height="100%"><LineChart data={graph} margin={{left:0,right:20}} accessibilityLayer><CartesianGrid vertical={false}/><XAxis dataKey="date" minTickGap={35}/><YAxis/><Tooltip formatter={v=>[metric==='spend'?money(v):number(v),labels[metric]]}/><Line type="monotone" dataKey="value" name={labels[metric]} stroke="#7468ed" dot={false} connectNulls={false} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>:<Note>API bu dönem için günlük satır döndürmedi.</Note>}
  </Panel>
  <Panel title="Kampanyalar" subtitle="Bütçe limiti harcamadan ayrıdır; bu panel reklam ayarlarını değiştirmez."><Table label="ChatGPT kampanyaları" defaultSort="name" rows={campaigns} columns={[{key:'name',label:'Kampanya'},{key:'status',label:'Durum',render:r=>({active:'Etkin',paused:'Duraklatılmış',archived:'Arşivlenmiş'}[r.status]||r.status)},{key:'budgetMicros',label:'Toplam bütçe limiti',render:r=>money(r.budgetMicros==null?null:r.budgetMicros/1000000)},{key:'impressions',label:'Gösterim',render:r=>number(r.impressions)},{key:'clicks',label:'Tıklama',render:r=>number(r.clicks)},{key:'spend',label:'Harcama',render:r=>money(r.spend)},{key:'conversions',label:'Dönüşüm',render:r=>number(r.conversions)}]}/></Panel>
  <Panel title="Günlük kayıtlar"><Table label="ChatGPT günlük raporu" defaultSort="date" rows={[...rows].sort((a,b)=>b.date.localeCompare(a.date)).slice(page*15,(page+1)*15).map(r=>({...r,name:p.campaigns.find(c=>c.id===r.campaignId)?.name||r.campaignId}))} columns={[{key:'date',label:'Tarih'},{key:'name',label:'Kampanya'},...Object.entries(labels).map(([key,label])=>({key,label,render:r=>key==='spend'?money(r[key]):number(r[key])}))]}/><div className="toolbar" style={{padding:16}}><button className="btn" disabled={page===0} onClick={()=>setPage(page-1)}>Önceki</button><span>{page+1} / {Math.max(1,Math.ceil(rows.length/15))}</span><button className="btn" disabled={(page+1)*15>=rows.length} onClick={()=>setPage(page+1)}>Sonraki</button></div></Panel>
 </>;
}
