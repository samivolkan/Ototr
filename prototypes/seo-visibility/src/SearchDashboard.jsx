import React,{useEffect,useRef,useState} from 'react';
import {ChartLine,Buildings,Globe,MagnifyingGlass,Plugs,ArrowClockwise,ArrowSquareOut,DownloadSimple,ChartBar,MapPin} from '@phosphor-icons/react';
import {LineChart,Line,CartesianGrid,Tooltip,ResponsiveContainer,XAxis,YAxis} from 'recharts';
import {HostedSources} from './HostedSources';
import {combine,counts,errors,filterPages,states} from './searchModel.mjs';
import {nf} from './format';

const api='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-search';
const consoleURL='https://search.google.com/search-console?resource_id=sc-domain%3Aototr.com';
const tabs=[['overview','Genel bakış',ChartLine],['branches','Şubeler',Buildings],['index','Dizin takibi',Globe],['queries','Sorgular',MagnifyingGlass],['ga','Analytics',ChartBar],['local','İşletme profili ve reklamlar',MapPin],['sources','Bağlantılar',Plugs]];
const dt=v=>v?new Date(v).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'}):'—';
const day=v=>v?v.split('-').reverse().join('.'):'—';
const pct=n=>n==null?'—':'%'+nf(n*100,2);
const show=(k,v)=>k==='ctr'?pct(v):nf(v,k==='position'?1:0);
const titles={clicks:'Tıklama',impressions:'Gösterim',ctr:'Tıklama oranı',position:'Ort. konum'};
const err=e=>errors[e]||'Veri alınamadı ('+e+').';
const path=u=>new URL(u).pathname;
function Status({v}){return <span className={'sc-pill '+v}>{states[v]||states.unknown}</span>}
function Empty({children}){return <div className="sc-empty">{children||'Bu kapsamda Google verisi yok.'}</div>}
function Block({title,sub,action,children}){return <section className="sc-block"><header><div><h2>{title}</h2>{sub&&<small>{sub}</small>}</div>{action}</header>{children}</section>}
function Grid({headers,rows}){return rows.length?<div className="sc-scroll"><table><thead><tr>{headers.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((x,j)=><td key={j}>{x}</td>)}</tr>)}</tbody></table></div>:<Empty/>}
function exportIndex(rows){
 const csv=[['Sayfa','Tür','Dizin','Son Google kaydı','Denetim','Tarama','Google standart URL','Tıklama','Gösterim'],...rows.map(r=>[r.url,r.kind,states[r.state],r.reason||r.error,dt(r.checked),dt(r.crawl),r.canonical,r.metric?.clicks,r.metric?.impressions])].map(row=>row.map(s=>'"'+String(s??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));link.download='ototr-dizin.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function Index({rows,filter,setFilter,at}){
 const [term,setTerm]=useState(''),[kind,setKind]=useState('');
 const n=counts(rows),list=filterPages(rows,filter,kind,term);
 return <Block title="Google dizin takibi" sub={'Son denetim '+dt(at)+' · '+list.length+' / '+rows.length+' sayfa'} action={<button disabled={!list.length} onClick={()=>exportIndex(list)}><DownloadSimple/> CSV indir</button>}>
  <p>Google’ın kaydı son tarama tarihini yansıtır. Özellikle eski hatalarda sayfanın bugünkü durumu farklı olabilir.</p>
  <div className="sc-filters">{Object.entries({'':'Tümü',...states}).map(([v,name])=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{name} · {v?n[v]:rows.length}</button>)}
   <select aria-label="Sayfa türü" value={kind} onChange={e=>setKind(e.target.value)}><option value="">Tüm türler</option>{['Blog','Şube','Diğer'].map(v=><option key={v}>{v}</option>)}</select>
   <input aria-label="Sayfa ara" placeholder="Adres, şube veya neden ara" value={term} onChange={e=>setTerm(e.target.value)}/>
  </div>
  <Grid headers={['Sayfa','Durum','Google açıklaması','Son tarama','Tıklama','Gösterim']} rows={list.map(r=>[
   <><a href={r.url} target="_blank" rel="noreferrer">{path(r.url)} <ArrowSquareOut/></a><small>{r.kind}{r.canonical&&r.canonical!==r.url?' · Google standart adresi '+r.canonical:''}</small></>,
   <Status v={r.state}/>,<>{r.reason||(r.error?err(r.error):'Denetim bekleniyor')}<small>{r.changedAt?'Son değişim '+dt(r.changedAt)+' · ':''}{r.checked?'Kontrol '+dt(r.checked):r.lastKnown?'Önceki durum '+states[r.lastKnown.state]+' · '+dt(r.lastKnown.checked):''}</small></>,dt(r.crawl),nf(r.metric?.clicks),nf(r.metric?.impressions)
  ])}/>
 </Block>
}
function Branches({rows,select}){
 return <Block title="Şube performansı" sub="Her şubenin kendi açılış sayfası · İl sayfaları ayrı tutulur">
 <Grid headers={['Şube','Dizin',...Object.values(titles),'Site haritası']} rows={rows.filter(r=>r.branch).map(r=>[
 <><button className="sc-link" onClick={()=>select(r.url)}>{r.branch.name} ↗</button><small>{path(r.url)}</small></>,<Status v={r.state}/>,...Object.keys(titles).map(k=>show(k,r.metric?.[k])),r.branch.inSitemap?'Listede':'Eksik'])}/>
 </Block>
}
function ProfileSummary({report,inv}){
 const list=(inv?.branches||[]).map(b=>({name:b.name,...report?.rows?.find(r=>r.url===b.url)}));
 return <Block title="Google İşletme Profili · Şubeler" sub="Son 28 gün · Google rapor gecikmesi için son üç gün hariç">
 <Grid headers={['Şube','Dönem','Telefon tıklaması','Yol tarifi','Web sitesi tıklaması','Kontrol']} rows={list.map(r=>[
 r.name,r.checked?day(r.start)+' – '+day(r.end):'—',nf(r.calls),nf(r.directions),nf(r.website),<>{r.error?err(r.error):r.checked?'Veri alındı':'Bekliyor'}<small>{r.checked?(r.error?'Son geçerli kayıt ':'')+dt(r.checked):''}</small></>])}/>
 <p>Telefon tıklamaları ve yol tarifi istekleri etkileşimdir. Google’ın tek bir işletme kaydıyla eşleştirilemeyen şubelerin değerleri boş kalır.</p>
 </Block>
}
function Trend({report}){
 const [metric,setMetric]=useState('clicks');
 return <Block title="Günlük arama performansı" sub="Google Search Console · Web" action={<select value={metric} aria-label="Grafik metriği" onChange={e=>setMetric(e.target.value)}>{Object.entries(titles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}>
 {report?.days?.length?<div style={{height:220}}><ResponsiveContainer width="100%" height="100%"><LineChart data={report.days} margin={{right:24,left:0,top:12}}><CartesianGrid vertical={false} stroke="#e9edf5"/><XAxis dataKey="key" tickFormatter={s=>day(s).slice(0,5)} minTickGap={25}/><YAxis width={55} reversed={metric==='position'} tickFormatter={v=>metric==='ctr'?pct(v):nf(v,1)}/><Tooltip labelFormatter={day} formatter={v=>[show(metric,v),titles[metric]]}/><Line type="linear" dataKey={metric} dot={false} strokeWidth={3} stroke="#664ad9" isAnimationActive={false}/></LineChart></ResponsiveContainer></div>:<Empty>Günlük grafik için Google verisi bekleniyor.</Empty>}
 </Block>
}
function QueryList({report}){
 const [q,change]=useState('');
 const queries=(report?.queries||[]).filter(r=>r.key.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
 return <Block title="Arama sorguları" sub="Google’ın paylaştığı ilk 150 sorgu · Gizlenen aramalar toplamda yer alabilir" action={<input aria-label="Sorgu ara" placeholder="Sorgu ara" value={q} onChange={e=>change(e.target.value)}/>}>
 <Grid headers={['Sorgu',...Object.values(titles)]} rows={queries.map(r=>[r.key,...Object.keys(titles).map(k=>show(k,r[k]))])}/>
 </Block>
}
export function App(){
 const [tab,setTab]=useState('overview'),[data,set]=useState(null),[busy,working]=useState('status'),[notice,message]=useState(''),[branch,choose]=useState(''),[filter,setFilter]=useState('');
 const gen=useRef(0),auto=useRef(false);
 async function load(action='status'){
   const id=++gen.current;
   working(action);message('');
   try{
     for(let i=0;i<20&&!window.OTOTRGetERPAuthSession;i++)await new Promise(r=>setTimeout(r,300));
     if(id!==gen.current)return;
     const session=await window.OTOTRGetERPAuthSession?.();
     if(!session?.access_token)throw Error('LOGIN');
     const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},cache:'no-store',signal:AbortSignal.timeout(115000),body:JSON.stringify({action})});
     const body=await res.json();
     if(id!==gen.current)return;
     if(!res.ok)throw Error(body.error||'SERVICE_ERROR');
     if(action==='connect'){
       if(new URL(body.url).origin!=='https://accounts.google.com')throw Error('SERVICE_ERROR');
       window.top.location.href=body.url;return;
     }
     set(body);
     if(action==='status'&&!(Date.parse(body.lease_until)>Date.now())&&body.connected_at&&(!body.last_attempt||Date.parse(body.connected_at)>Date.parse(body.last_attempt))&&!auto.current){
       auto.current=true;await load('sync');return;
     }
   }catch(e){
     if(id!==gen.current)return;
     if(['LOGIN','DENIED'].includes(e.message))set(null);
     message(err(errors[e.message]?e.message:'SERVICE_ERROR'));
   }finally{if(id===gen.current)working('')}
 }
 useEffect(()=>{load();const clear=()=>{gen.current++;set(null)};const restore=e=>{if(e.persisted)load()};window.addEventListener('pagehide',clear);window.addEventListener('pageshow',restore);return()=>{clear();window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',restore)}},[]);
 useEffect(()=>{
   if(!data?.lease_until||busy||Date.parse(data.lease_until)<=Date.now())return;
   const timer=setTimeout(()=>load('status'),15000);
   return ()=>clearTimeout(timer);
 },[data,busy]);
 const rows=combine(data),n=counts(rows),inv=data?.inventory,perf=data?.performance,ix=data?.inspections,ga=data?.analytics,issues={...data?.errors};
 if(data?.connected_at&&issues.connection==='GSC_NOT_CONFIGURED')delete issues.connection;
 const running=busy==='sync'||Date.parse(data?.lease_until)>Date.now();
 const focused=inv?.branches?.find(b=>b.url===branch),report=focused?perf?.byBranch?.[branch]:perf?.site;
 const gaRows=(ga?.rows||[]).filter(r=>!focused||r.path===path(branch));
 const connect=<button className="sc-primary" disabled={!!busy||!data?.canConnect} onClick={()=>load('connect')}><Plugs/>{data?.connected_at?'Google iznini yenile':'Google’a bağlan'}</button>;
 const select=url=>{choose(url);setTab('overview')};
 const goIndex=v=>{setFilter(v);setTab('index')};
 return <main className="sc">
 <div className="sc-top"><div><small>OTOTR &nbsp; / &nbsp; ototr.com</small><h1>SEO ve Görünürlük</h1></div>
 <div className="sc-tools">{window.self===window.top&&<a href="../index.html#seo-visibility">ERP’ye dön</a>}
 <button disabled={!!busy} onClick={()=>load()}><ArrowClockwise/>{busy?'Kontrol ediliyor…':'Durumu yenile'}</button>
 {data?.connected_at?<button className="sc-primary" disabled={!!busy||running} onClick={()=>load('sync')}>{busy==='sync'?'Google verileri alınıyor…':'Verileri şimdi al'}</button>:data&&connect}</div></div>
 <nav>{tabs.map(([k,label,Icon])=><button key={k} aria-pressed={tab===k} onClick={()=>{setTab(k);setFilter('')}}><Icon/>{label}</button>)}</nav>
 <div className="sc-body">
 {notice&&<div role="alert" className="sc-alert">{notice}</div>}
 {busy&&!data&&<Empty>ERP erişimi ve son veri alımı kontrol ediliyor…</Empty>}
 {data&&<>
 {running&&<div className="sc-progress" role="status">Google bağlantısı kuruldu. Arama verileri ve sayfaların dizin durumu güncelleniyor. Bu işlem birkaç dakika sürebilir.</div>}
 {!running&&(data.last_auth_error||issues.connection||(!data.connected_at&&!busy))&&<div className="sc-alert">{err(data.last_auth_error||issues.connection||'GSC_NOT_CONFIGURED')} {!data.connected_at?'Search Console ve Analytics için yalnız okuma izni kullanılır.':'Son başarılı kayıtlar korunuyor.'} {!data.canConnect&&'Bağlantıyı hesap sahibi kurabilir.'}</div>}
 {Object.entries(issues).filter(([k])=>k!=='connection').map(([k,v])=><div key={k} className="sc-alert">{{inventory:'Site haritası',performance:'Search Console',inspections:'Dizin',analytics:'Analytics',profiles:'İşletme Profili'}[k]} · {err(v)} Önceki kayıt varsa tarihiyle gösterilir.</div>)}
  {data.connected_at&&!running&&[perf,ix,ga,inv,data?.profiles].some(v=>v?.at&&Date.now()-Date.parse(v.at)>30*3600000)&&<div className="sc-alert">Güncellemesi geciken kaynak var. Bağlantılar sekmesinden son başarılı alım saatini kontrol edin.</div>}
 {['overview','queries','ga','index','branches'].includes(tab)&&<div className="sc-range"><div><strong>{tab==='ga'?'Google Analytics 4':'Google Search Console'}</strong> · {(tab==='ga'?ga:perf)?day((tab==='ga'?ga:perf).start)+' – '+day((tab==='ga'?ga:perf).end):'Dönem bekleniyor'}<small>Son başarılı alım {dt((tab==='ga'?ga:perf)?.at)} · Günlük yenileme 06.45 TSİ</small></div>
 {['overview','queries','ga'].includes(tab)&&<select aria-label="Şube seçimi" value={focused?branch:''} onChange={e=>choose(e.target.value)}><option value="">Tüm site</option>{inv?.branches.map(b=><option key={b.url} value={b.url}>{b.name}</option>)}</select>}</div>}
 {tab==='overview'&&<>
 <div className="sc-cards">{Object.entries(titles).map(([k,label])=><article key={k}><span>{label}</span><strong>{show(k,report?.total?.[k])}</strong><small>Önceki 28 gün · {show(k,report?.previous?.[k])}</small></article>)}</div>
 <div className="sc-split"><Trend report={report}/><Block title="Site geneli · Dizin" sub={inv?inv.sitemapSize+' site haritası adresi · '+inv.branches.length+' şube':'Liste bekleniyor'}>
 <div className="sc-index">{Object.entries(states).map(([k,v])=><button key={k} onClick={()=>goIndex(k)}><Status v={k}/><strong>{!inv||(!ix&&k!=='unknown')?'—':n[k]} ›</strong></button>)}<small>Son denetim {dt(ix?.at)}</small></div></Block></div>
 {focused?<QueryList report={report}/>:<Branches rows={rows} select={select}/>}</>}
 {tab==='branches'&&<><Branches rows={rows} select={select}/><ProfileSummary report={data?.profiles} inv={inv}/></>}
 {tab==='index'&&<Index rows={rows} at={ix?.at} filter={filter} setFilter={setFilter}/>}
 {tab==='queries'&&<QueryList report={report}/>}
 {tab==='ga'&&<Block title="Organik arama oturumları" sub="GA4 · ototr.com ve www.ototr.com · Açılış sayfasına göre"><p>Listelenen adresler için toplam oturum <strong>{gaRows.length?nf(gaRows.reduce((sum,r)=>sum+r.sessions,0)):'—'}</strong></p><Grid headers={['Sayfa','Oturum','Etkileşimli oturum','Önemli etkinlik']} rows={gaRows.map(r=>[r.path,nf(r.sessions),nf(r.engaged),nf(r.events,2)])}/></Block>}
 {tab==='sources'&&<Block title="Bağlantı ve veri kontrolü" sub={'Son deneme '+dt(data.last_attempt)+' · Türkiye saati'} action={connect}>
 <Grid headers={['Kaynak','Kapsam','Son başarılı alım','Durum']} rows={[[ 'inventory','Şubeler ve site haritası','ototr.com/subeler · sitemap.xml',inv],['performance','Search Console','sc-domain:ototr.com · Web · 28 gün',perf],['inspections','URL Denetimi','Site haritası ve şube adresleri',ix],['analytics','Google Analytics 4','Organik arama',ga],['profiles','İşletme Profili','Aktif şubeler · 28 gün',data?.profiles]].map(([k,name,scope,source])=>[name,scope,dt(source?.at),issues[k]||k!=='inventory'&&issues.connection?'Kontrol gerekli':source?.at?Date.now()-Date.parse(source.at)>30*3600000?'Gecikmiş':k==='profiles'&&source.rows?.every(r=>r.error)?'Eşleşme bekliyor':(k==='inspections'&&n.unknown)||(k==='profiles'&&source.rows?.some(r=>r.error))?'Kısmi':'Veri alındı':'Bekliyor'])}/>
 <p>Google izin tarihi {dt(data.connected_at)} · <a href={consoleURL} target="_blank" rel="noreferrer">Search Console’u aç ↗</a></p>
 <p>Şubeler aktif şube listesindeki bağlantılardan alınır. Dizin kontrolü bu adreslerle site haritasını kapsar. Google’ın tarama isteğini kabul etmesi dizine girdiği anlamına gelmez. Bir çizgi, ölçümün bulunmadığını belirtir.</p>
 </Block>}
 </>}
 {tab==='local'&&data&&<ProfileSummary report={data?.profiles} inv={inv}/>}
 {tab==='local'&&<div className="sc-local"><HostedSources/></div>}
 </div></main>
}
