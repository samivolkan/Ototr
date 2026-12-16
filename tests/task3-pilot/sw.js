self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  let id = '';
  try { id = event.data?.json().id || ''; } catch { /* Use the generic notification. */ }
  if (!/^TASK3-\d+$/.test(id)) return;
  event.waitUntil(self.registration.showNotification('OTOTR TASK · Yeni görev',{
    body:'Örnek görev atandı: '+id,tag:id,icon:'/icon-192.png',
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/'));
});
