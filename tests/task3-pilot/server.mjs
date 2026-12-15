import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import webPush from 'web-push';

const port = 43829;
const origin = 'http://127.0.0.1:' + port;
const keys = webPush.generateVAPIDKeys();
const vapidDetails = {subject:'https://samivolkan.github.io/Ototr/', ...keys};
let subscription;
let sequence = 0;

const routes = {
  '/': ['index.html','text/html; charset=utf-8'],
  '/pilot.js': ['pilot.js','text/javascript'],
  '/sw.js': ['sw.js','text/javascript'],
};
const manifest = {name:'OTOTR TASK',short_name:'OTOTR TASK',start_url:'/',scope:'/',display:'standalone',
  icons:[192,512].map(size=>({src:'/icon-'+size+'.png',sizes:size+'x'+size,type:'image/png'}))};
const json = (res,status,data) => {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
};
async function readSubscription(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 8192) throw Error('Abonelik boyutu geçersiz.');
  }
  const value = JSON.parse(body);
  const endpoint = new URL(value.endpoint);
  if (endpoint.origin !== 'https://fcm.googleapis.com' ||
    !/^\/fcm\/send\/[\w:%-]+$/.test(endpoint.pathname) || endpoint.search || endpoint.hash ||
    !/^[\w-]{87}$/.test(value.keys?.p256dh) || !/^[\w-]{22}$/.test(value.keys?.auth)) {
    throw Error('Chrome bildirim aboneliği doğrulanamadı.');
  }
  return {endpoint:endpoint.href,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}};
}

createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  if (req.headers.host !== '127.0.0.1:'+port) return json(res,403,{error:'Yerel pilot adresi gerekli.'});
  const path = new URL(req.url,origin).pathname;
  if (req.method==='POST') {
    if (req.headers.origin!==origin || req.headers['sec-fetch-site']!=='same-origin') return json(res,403,{error:'Pilot sayfasını kullanın.'});
    if (path==='/subscribe') {
      try { subscription=await readSubscription(req); return json(res,200,{ok:true}); }
      catch { return json(res,400,{error:'Chrome aboneliği doğrulanamadı.'}); }
    }
    if (path==='/send') {
      if (!subscription) return json(res,409,{error:'Telefonda önce bildirimleri açın.'});
      const id = 'TASK3-' + ++sequence;
      try {
        await webPush.sendNotification(subscription,JSON.stringify({id}),{vapidDetails,TTL:120,urgency:'high',timeout:10000});
        return json(res,200,{id});
      } catch (error) {
        return json(res,502,{error:'Bildirim servisi gönderimi kabul etmedi. Kod: '+(error.statusCode || 'bağlantı')});
      }
    }
  }
  if (req.method!=='GET') return json(res,405,{error:'İşlem desteklenmiyor.'});
  if (path==='/key') return json(res,200,{key:keys.publicKey});
  if (path==='/manifest.webmanifest') return json(res,200,manifest);
  const icon = path.match(/^\/icon-(192|512)\.png$/);
  const entry = icon ? ['../../isler/app/icon-'+icon[1]+'.png','image/png'] : routes[path];
  if (!entry || !Array.isArray(entry)) return json(res,404,{error:'Sayfa bulunamadı.'});
  try {
    const data = await readFile(new URL(entry[0],import.meta.url));
    res.writeHead(200,{'Content-Type':entry[1]});
    res.end(data);
  } catch { json(res,404,{error:'Dosya bulunamadı.'}); }
}).listen(port,'127.0.0.1',()=>console.log(origin));
