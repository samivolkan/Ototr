const button = document.querySelector('#subscribe');
const statusLine = document.querySelector('#status');
async function call(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
async function initialize() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw Error('Chrome üzerinden açın.');
  await navigator.serviceWorker.register('/sw.js');
  const worker = await navigator.serviceWorker.ready;
  const {key} = await call('/key');
  button.disabled = false;
  button.onclick = async () => {
    try {
      const existing = await worker.pushManager.getSubscription();
      const keyBytes = Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
      const sameKey = existing && new Uint8Array(existing.options.applicationServerKey).every((byte,index)=>byte===keyBytes[index]);
      if (existing && !sameKey) await existing.unsubscribe();
      const subscription = sameKey ? existing : await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes});
      await call('/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(subscription)});
      statusLine.textContent = 'Telefon kaydedildi. Uygulamayı kapatabilirsiniz.';
    } catch (error) { statusLine.textContent = error.message; }
  };
}
initialize().catch(error=>{statusLine.textContent=error.message;});
document.querySelector('#send').onclick = async () => {
  try {
    const {id} = await call('/send',{method:'POST'});
    statusLine.textContent = id + ' bildirim servisine gönderildi. Telefonda görünüp görünmediğini kontrol edin.';
  } catch(error) {statusLine.textContent=error.message;}
};
