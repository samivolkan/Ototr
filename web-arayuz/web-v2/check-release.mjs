import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=process.argv[2]||'dist';
const prod=process.argv.includes('--production');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const sitemap=read(prod?'sitemap.xml':'sitemap-production.xml');
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.equal(urls.length,new Set(urls).size);
assert.equal(urls.length,43);
for(const url of urls){
 const r=new URL(url).pathname.replace(/^\/|\/$/g,'');
 const html=read(path.join(r,'index.html'));
 assert(html.includes('<link rel="canonical" href="'+url+'">'),url);
 assert.match(html,prod?/<meta name="robots" content="index,follow,/:/<meta name="robots" content="noindex,follow,/);
 assert.equal((html.match(/<h1\b/g)||[]).length,1,url);
 const sc=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
 for(const [,data] of sc)JSON.parse(data);
 assert(sc.length,url);
 const dock=html.match(/<a class="drive"[^>]*>[\s\S]*?<\/a>/)?.[0];
 const isBranch=html.includes('data-kind="branch"');
 assert(dock.includes(isBranch?'Yol Tarifi':'Şubeler'),url);
 assert.match(dock,isBranch?/href="https:\/\//:!r?/href="#subeler"/:/href="(?:\.\.\/|\.\/)+subeler\/"/,url);
}
assert.match(read('yayin/index.html'),/noindex/);
assert.match(read('yonetim/index.html'),/noindex,nofollow/);
assert.match(read('robots.txt'),prod?/Sitemap: https:\/\/ototr\.com\/sitemap\.xml/:/Review build/);
for(const name of ['hero','kiyi']){
 const size=fs.statSync(path.join(root,'assets',name+'.webp')).size;
 for(const width of [768,1200]){
  const derivative=name+'-'+width+'.webp';
  assert(fs.statSync(path.join(root,'assets',derivative)).size<size);
  if(name==='kiyi')assert(read('index.html').includes(derivative));
 }
}
console.log((prod?'Production':'Preview')+': '+urls.length+' sitemap URLs with canonical, robots, h1, schema and contextual dock; responsive image files passed.');
