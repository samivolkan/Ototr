// Node 20.1+ • yalnızca yerel dosyalar ve bellekteki örnek kayıtlar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cleanPage, publicRows} from './backend/rules.mjs';

const src = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(src, fs.existsSync(path.join(src,'../dist/ui.js')) ? '../dist' : '../v2');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const index = 'index.html';
const pages = new Map(fs.readdirSync(root,{recursive:true})
  .filter(f=>path.basename(f)===index).map(f=>[f.split(path.sep).join('/'), read(f)]));
const preview = 'https://example.invalid/repo/v2/';
const live = 'https://ototr.com/';
const hiddenRoutes = new Set();
const titles = new Set(), descriptions = new Set(), canonical = new Set();
let links=0, schemas=0, branches=0, blog=0;
const unique = (set,value,file) => {
  assert(value && !set.has(value),file+' eksik veya tekrarlanan değer '+value);
  set.add(value);
};
for(const [file,html] of pages){
  const coastal=file.startsWith('kiyi/');
  const theme=coastal?'kiyi':'classic';
  const route=file.replace(/^kiyi\//,'').slice(0,-index.length).replace(/\/$/,'');
  const markup=html.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi,'$1</script>');
  const ids=Array.from(markup.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
  assert.equal(ids.length,new Set(ids).size,file+' tekrarlanan id');
  for(const [,ref] of markup.matchAll(/\s(?:href|src)="([^"]*)"/g)){
    assert(ref && !/^(javascript|data):/i.test(ref),file+' geçersiz bağlantı '+ref);
    if(/^\w+:/.test(ref))continue;
    const url=new URL(ref,preview+file);
    assert(url.href.startsWith(preview), file+' önizleme dizini dışına çıkıyor '+ref);
    const target=decodeURIComponent(url.pathname.slice(new URL(preview).pathname.length))+(url.pathname.endsWith('/')?index:'');
    const label=file+' → '+ref;
    assert(fs.statSync(path.join(root,target),{throwIfNoEntry:false})?.isFile(),label);
    if(url.hash)assert(pages.get(target)?.includes('id="'+decodeURIComponent(url.hash.slice(1))+'"'),label);
    links++;
  }
  assert.match(html,/<html lang="tr"/,file);
  assert.match(html,/<meta name="robots" content="noindex[,\"]/i,file);
  const titleMatch=html.match(/<title>([^<]+)<\/title>/)?.[1];
  assert(titleMatch);unique(titles,theme+titleMatch,file);
  assert.match(markup,/src="[^"]*theme\.js\?v=/,file+' ilk görünüm');
  if(route==='yonetim'){
    assert.match(html,/noindex,nofollow/);
    for(const id of ['connect','try','form','preview','save','publish','archive'])assert(ids.includes(id),file+' '+id);
    assert.doesNotMatch(html,/<input[^>]+type="password"/i);
    continue;
  }
  assert.equal(markup.match(/<h1\b/g)?.length,1,file+' h1');
  assert.match(markup,/<select id="appearance">/,file+' tasarım menüsü');
  assert.match(markup,/id="coast-style"/,file+' tema stili');
  if(route)assert.equal((markup.match(/class="wrap page-breadcrumb crumb"/g)||[]).length,1,file+' ortak sayfa konumu');
  else {
    assert.deepEqual([...markup.matchAll(/data-point="(\d+)"/g)].map(m=>Number(m[1])),Array.from({length:10},(_,i)=>i),file+' sıralı araç test noktaları');
    for(const label of ['Şanzıman Kontrolü','OBD Kontrolü','Yol Testi'])assert(markup.includes(label),file+' '+label);
    assert.equal((markup.match(/class="point-cycle"/g)||[]).length,1,file+' otomatik sıra kontrolü');
  }
  if(route==='blog'){
    const toolbar=markup.match(/<div class="blog-tools">[\s\S]*?<\/nav>[\s\S]*?id="query-blog"/)?.[0];
    assert(toolbar&&toolbar.indexOf('category-links')<toolbar.indexOf('id="query-blog"'),file+' kategori yanındaki arama');
    assert.equal((markup.match(/id="query-blog"/g)||[]).length,1,file+' tek arama alanı');
  }
  if(route==='iletisim')assert.match(markup,/<a href="tel:\+905527415143" class="btn primary">[^]*?0552 741 51 43<\/a>/,file);
  {
    assert.match(markup,/id="header-theme"/,file+' masaüstü renk seçici');
    const palettes=Array.from(markup.matchAll(/<div class="tones [^"]+"[^>]*>[\s\S]*?<\/div>/g),m=>m[0]);
    assert.equal(palettes.length,route?2:4,file+' tema sayısı');
    const all=[['gumus','buz','ada','mercan'],['kiyi','bulut','cam','aksam','klasik']];
    for(const [i,palette] of palettes.entries()){
      const buttons=palette.match(/<button\b[^>]*data-tone="[^"]+"[^>]*>/g)||[];
      assert.deepEqual(buttons.map(b=>b.match(/data-tone="([^"]+)"/)?.[1]),all[i%2],file+' renk seçenekleri');
      for(const b of buttons)assert(b.match(/aria-label="([^"]+)"/)?.[1].trim(),file+' renk adı');
      assert.equal(buttons.filter(b=>b.includes('aria-pressed="true"')).length,1,file+' ilk seçili renk');
    }
    assert.match(palettes[0],/data-switch="kiyi"/,file+' Kıyı geçişi');
  }
  const description=html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert(description);unique(descriptions,theme+description,file);
  const toolbar=markup.match(/<nav class="dock"[\s\S]*?<\/nav>/)?.[0]||'';
  assert.match(toolbar,/data-panel="book"[\s\S]*class="drive"[\s\S]*class="dial"[\s\S]*class="chat"/,file+' mobil araç sırası');
  if(coastal)assert(markup.includes('kiyi.css')&&pages.has(file.slice(5)),file+' alternatif');
  for(const tag of ['title','description','image','url'])assert(html.includes('property="og:'+tag+'"'),file+' '+tag);
  const urls=Array.from(html.matchAll(/<link rel="canonical" href="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(urls,route==='yayin'?[]:[live+route],file+' canonical');
  if(urls.length&&!coastal)unique(canonical,urls[0],file);
  const embedded=JSON.parse(html.match(/<script id="public-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  if(embedded.key&&embedded.items.find(x=>x.slug===embedded.key&&x.kind===embedded.kind)?.details.noindex)hiddenRoutes.add(live+route);
  const jsonld=Array.from(html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),m=>JSON.parse(m[1]));
  assert(jsonld.length>0,file);
  for(const x of jsonld){
    assert(x['@context']==='https://schema.org'&&x['@type'],file);
    if(x['@type']==='AutomotiveBusiness'){
      if(!coastal)branches++;
      assert(x.address?.addressLocality&&x.geo?.latitude&&x.geo?.longitude&&x.telephone&&x.hasMap,file);
      assert(pages.get((coastal?'kiyi/':'')+index).includes(route+'/\"'),file+' ana sayfada eksik');
      assert(markup.includes('tel:'+x.telephone)&&markup.includes('https://wa.me/')&&markup.includes('data-location='),file);
    }
    if(x['@type']==='BlogPosting'){
      if(!coastal)blog++;
      assert(x.author?.name&&x.headline&&x.mainEntityOfPage===live+route,file);
    }
    schemas++;
  }
}
assert(branches && blog && pages.has('yonetim/index.html') && pages.has('kiyi/index.html'));
const xml=read('sitemap-production.xml');
const locs=Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1]);
const archive=JSON.parse(fs.readFileSync(path.join(src,'data/archive.json'),'utf8'));
assert.deepEqual(locs.sort(),[...new Set([...[...canonical].filter(u=>!hiddenRoutes.has(u)),...archive.map(x=>x.source)])].sort());
const audit=fs.readFileSync(path.join(src,'SEO.md'),'utf8');
const originals=Array.from(audit.matchAll(/^\| \[\/[^\]]*\]\((https:\/\/ototr\.com\/[^)]*)\)/gm),m=>m[1]);
assert(originals.length>=37);
for(const url of originals)assert(locs.includes(url),'Taşınacak adres bulunamadı '+url);
console.log({html:pages.size,links,schemas,branches,blog,originals:originals.length,sitemap:locs.length});

// Yetki ve yayın kapsamı. Sunucuya yazma işlemi yapılmaz.
const offices=[{id:'a',active:true},{id:'b',active:true},{id:'c',active:false}];
const manager={role:'BRANCH_MANAGER',branch_id:'a'}, hq={role:'CEO'};
const post={kind:'blog',scope:'a',slug:'ornek-yazi',title:'Örnek yazı',summary:'Örnek açıklama. '.repeat(3),
  body:'Deneme metni. '.repeat(10),details:{author:'Merkez',category:'Rehber',featured:true},status:'published'};
const draft={...post,status:'draft'};
const check=(p,actor=hq,current)=>cleanPage(p,actor,offices,current);
for(const role of ['OPERATIONS','GENERAL_MANAGER','CEO'])assert(check(post,{role}).details.featured);
assert.equal(check(draft,manager).details.featured,false);
assert.throws(()=>check(draft,{role:'VISITOR'}));
assert.throws(()=>check(post,manager));
for(const scope of [null,'b'])assert.throws(()=>check({...draft,scope},manager));
assert.throws(()=>check(draft,manager,post));
assert.throws(()=>check({...post,scope:'c'}));
assert.throws(()=>check({...post,revision:1},hq,{...post,revision:2}));
assert.throws(()=>check({...post,slug:'yeni-adres'},hq,post));
assert.throws(()=>check({...post,details:{...post.details,image:'https://example.invalid/x.png',alt:'Deneme'}}));
const office={...post,slug:'ornek-sube',kind:'branch',details:{city:'Bursa',district:'Örnek',address:'Örnek Sokak 1',
  phone:'02240000000',whatsapp:'05550000000',mapsUrl:'https://www.google.com/maps/?q=Bursa',lat:'40',lon:'29',
  weekdays:'08.30 – 18.30',saturday:'09:00-17:00',sunday:'Kapalı',bookingId:'1'}};
assert.equal(check(office).details.weekdays,'08:30-18:30');
for(const patch of [{bookingId:'0'},{lat:'100'},{phone:'1'},{mapsUrl:'javascript:void(0)'},{saturday:'21:00-07:00'}])
  assert.throws(()=>check({...office,details:{...office.details,...patch}}));
const rows=[{...office,id:'internal',revision:4},post,draft,{...post,status:'archived'},{...post,scope:null},
  {...post,scope:'b'},{...office,scope:'c'},{...post,scope:'c'}];
const visible=publicRows(rows,offices);
assert.deepEqual(visible.map(x=>x.scope),['ornek-sube','ornek-sube',null]);
assert(visible.every(x=>!('id'in x||'revision'in x||'status'in x)));
assert.deepEqual(publicRows(rows,[]).map(x=>x.scope),[null]);
console.log('Önizleme, yetki ve görünürlük kontrolleri geçti.');

const waiting={...post,scope:null,details:{...post.details,publishAt:'2027-01-01T11:30',noindex:true}};
assert.equal(publicRows([waiting],offices,Date.parse('2027-01-01T08:29:59Z')).length,0);
assert.equal(publicRows([waiting],offices,Date.parse('2027-01-01T08:30:00Z')).length,1);
assert.equal(check(waiting).details.noindex,true);
assert.throws(()=>check({...office,details:{...office.details,gallery:'https://example.invalid/photo.webp | Ön görünüm'}}));
assert.throws(()=>check({...office,details:{...office.details,secondPhone:'0555'}}));
console.log('Yayın zamanı, arama görünürlüğü ve galeri kontrolleri geçti.');
