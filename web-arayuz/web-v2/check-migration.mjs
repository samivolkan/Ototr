import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const data=JSON.parse(fs.readFileSync('web-v2/data/migrated.json'));
const root='dist';
const pages=fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('index.html')&&!f.startsWith('yonetim/'));
for(const page of pages){
 const str=fs.readFileSync(path.join(root,page),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 for(const [,u] of str.matchAll(/<(?:a|img|iframe|script)\b[^>]*?\s(?:href|src)="([^"]+)"/gi)){
  assert(!/^https?:\/\/(?:www\.)?ototr\.com(?:\.tr)?(?:\/|$)/i.test(u),page+' legacy navigation '+u);
 }
}
for(const p of data.posts){
 const page=fs.readFileSync('dist/blog/'+p.slug+'/index.html','utf8');
 assert(page.includes('<title>')&&page.includes('BlogPosting')&&page.includes(p.details.image.split('/').pop()));
 const localTables=(p.html.match(/<table>/g)||[]).length;
 assert((page.match(/<table>/g)||[]).length>=localTables,p.slug+' tables');
 assert(page.includes('publication-article'),p.slug);
}
for(const [old,u] of Object.entries(data.assets))assert(fs.statSync(path.join(root,u)).size>0,old);
for(const url of data.sourceRoutes){
 const route=new URL(url,'https://ototr.com/').pathname.replace(/^\/|\/$/g,'');
 assert(fs.existsSync(path.join(root,route,'index.html')),url);
}
console.log('Migration: '+pages.length+' public HTML files, '+data.posts.length+' full articles, '+Object.keys(data.assets).length+' mapped images, '+data.sourceRoutes.length+' original routes, zero legacy static content links.');
