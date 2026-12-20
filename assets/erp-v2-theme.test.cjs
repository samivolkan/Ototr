const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const code=fs.readFileSync(__dirname+'/erp-v2-theme.js','utf8'),key='ototr.erp.appearance.v2';
const tones=['kiyi','bulut','cam','aksam','gumus','buz','ada','mercan'];
function mount(value,blocked=false){
 const root={dataset:{}}, events={}, storage=new Map([[key,value]]);
 const localStorage={getItem:k=>{if(blocked)throw Error();return storage.get(k)},setItem:(k,v)=>storage.set(k,v)};
 vm.runInNewContext(code,{document:{documentElement:root,readyState:'loading',addEventListener:(n,f)=>events[n]=f},location:{pathname:'/Ototr/isler/app/'},localStorage,addEventListener:(n,f)=>events[n]=f});
 return {root,events,storage};
}
test('All eight preferences restore on an ERP module',()=>{for(const t of tones){let x=mount(t);assert.equal(x.root.dataset.ototrAppearance,t);assert.equal(x.root.dataset.ototrModule,'tasks')}});
test('Unavailable storage and invalid value safely default',()=>{assert.equal(mount('unknown').root.dataset.ototrAppearance,'kiyi');assert.equal(mount('cam',true).root.dataset.ototrAppearance,'kiyi')});
test('Cross-tab and browser history updates',()=>{let x=mount('cam');x.events.storage({key,newValue:'mercan'});assert.equal(x.root.dataset.ototrAppearance,'mercan');x.storage.set(key,'bulut');x.events.pageshow();assert.equal(x.root.dataset.ototrAppearance,'bulut')});
test('Visual-only module has no network or session hooks',()=>{assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|supabase|access_token|sessionStorage)\b/i);const css=fs.readFileSync(__dirname+'/erp-v2-theme.css','utf8');for(const t of tones.slice(1))assert(css.includes('data-ototr-appearance='+t))});
