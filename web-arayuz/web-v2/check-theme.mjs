// First paint, consent reset and history restoration, with isolated storage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const src=path.dirname(fileURLToPath(import.meta.url));
const dist=path.resolve(src,fs.existsSync(path.join(src,'../dist/theme.js'))?'../dist':'../v2');
const script=new vm.Script(fs.readFileSync(path.join(dist,'theme.js'),'utf8'));
const colors=['kiyi','cam','aksam','bulut','klasik','gumus','buz','ada','mercan'];
const pages=fs.readdirSync(dist,{recursive:true}).filter(file=>path.basename(file)==='index.html');
const local=new Map();
const storage={getItem:key=>local.get(key),setItem:(k,v)=>local.set(k,v),removeItem:key=>local.delete(key)};
function mount(initial,query='',blocked=false){
 const root={dataset:{tone:initial}},events={},sheet={},meta={},controls={};
 const preference={addEventListener:(name,fn)=>controls[name]=fn};
 const document={documentElement:root,querySelector:()=>meta,querySelectorAll:()=>[],
  getElementById:id=>({'coast-style':sheet,appearance:preference,forget:preference})[id],
  addEventListener:(name,fn)=>events[name]=fn};
 const window={localStorage:storage,sessionStorage:storage,addEventListener:(name,fn)=>events[name]=fn};
 if(blocked)for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw Error('Disabled')}});
 let address=new URL('https://example.invalid/v2/yayin/?tur=blog&slug=rehber'+query+'#icerik');
 const history={replaceState:(state,unused,url)=>address=url};
 script.runInNewContext({document,window,location:address,URL,history});
 events.DOMContentLoaded();
 return {root,sheet,preference,events,controls,address:()=>address};
}
for(const file of pages){
 const html=fs.readFileSync(path.join(dist,file),'utf8');
 assert.match(html,/theme\.js\?v=[^"]+"><\/script>[\s\S]*?<\/head>/,file);
 const initial=html.match(/<html[^>]*data-tone="(\w+)"/)?.[1]||'klasik';
 if(file!=='yonetim/index.html')assert.equal(initial,file.startsWith('kiyi/')?'kiyi':'klasik',file+' varsayılan');
 for(const t of colors){
  local.set('ototr-tone',t);
  const x=mount(initial,'&renk=klasik');
  const coast=['kiyi','cam','aksam','bulut'].includes(t);
  assert.equal(x.root.dataset.tone,t,file);
  assert.equal(x.root.dataset.design,'kiyi',file);
  assert.equal(x.root.dataset.scheme,coast?'dark':'light',file);
  assert.equal(x.sheet.media,'all',file);
  assert.equal(x.preference.value,t,file);
 }
}
local.clear();
const x=mount('klasik','&renk=invalid');
assert.equal(x.root.dataset.tone,'klasik');
for(const t of colors){
 x.controls.change({target:{value:t}});
 assert.equal(local.get('ototr-tone'),t);
 assert.equal(x.address().searchParams.get('renk'),t);
 assert.equal(x.address().searchParams.get('tur'),'blog');
 assert.equal(x.address().searchParams.get('slug'),'rehber');
 assert.equal(x.address().hash,'#icerik');
}
local.set('ototr-tone','cam');x.events.pageshow({persisted:true});
assert.equal(x.root.dataset.tone,'cam');
local.set('ototr-tone','bulut');x.events.storage({key:'ototr-tone'});
assert.equal(x.root.dataset.tone,'bulut');
x.controls.click({currentTarget:{}});
assert.equal(local.has('ototr-tone'),false);
assert.equal(x.address().searchParams.has('renk'),false);
assert.equal(x.root.dataset.tone,'klasik');
const off=mount('kiyi','',true);
off.controls.change({target:{value:'cam'}});
assert.equal(off.root.dataset.tone,'cam');
assert.equal(off.address().searchParams.get('renk'),'cam');
console.log(pages.length+' sayfa × '+colors.length+' görünüm kodu. İlk yükleme, seçim, sıfırlama, geçmiş ve kısıtlı depolama sınamaları geçti.');
