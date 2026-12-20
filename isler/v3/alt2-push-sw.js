self.addEventListener('push',event=>{
 let payload;try{payload=event.data.json();}catch{return;}
 if(!payload||typeof payload.actor!=='string'||!/^demo-[a-z0-9-]{1,80}$/.test(payload.actor))return;
 event.waitUntil(self.registration.showNotification('OTOTR GÃ¶rev Takip',{body:payload.kind==='test'?'TASK2 V3 telefon bildirimi test edildi.':'Size yeni bir gÃ¶rev atandÄ±. GÃ¶revlerim bÃ¶lÃ¼mÃ¼nÃ¼ aÃ§Ä±n.',icon:'../alt2/icon-192.png',badge:'../alt2/icon-192.png',tag:String(payload.tag||'ototr-task'),data:{actor:payload.actor}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const actor=event.notification.data?.actor;
 const url=new URL('./?demo=task#mytasks',self.registration.scope);if(/^demo-[a-z0-9-]{1,80}$/.test(actor||''))url.searchParams.set('pushActor',actor);
 event.waitUntil((async()=>{const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});const page=pages.find(p=>p.url.startsWith(self.registration.scope));if(page){await page.navigate(url.href);return page.focus();}return self.clients.openWindow(url.href);})());
});
