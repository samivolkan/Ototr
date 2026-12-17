import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { actors } from './fixture.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const origin=process.env.TASK_TEST_ORIGIN||'http://127.0.0.1:43824';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Only the isolated ERP server is allowed.');
const adminToken=`eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({sub:actors.admin,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.test`;
const workerToken=`eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({sub:actors.worker,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.test`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const errors=[];
async function verifyTaskLifecycle(page, name, worker) {
  const task = page.locator('[data-a="openTask"]').filter({ hasText: name }).first();
  const id = await task.getAttribute('data-id');
  const dataFromServer = async () => {
    const response = await page.request.get(origin+'/api/workspace', {
      headers: { Authorization: 'Bearer ' + adminToken, 'X-Kokpit-Request': '1' },
    });
    assert.equal(response.status(), 200);
    return (await response.json()).data.tasks.find(item => item.id === id);
  };
  const save = async action => {
    // A concurrent employee action may produce a 409 followed by the existing
    // three-way merge retry. Only a final acknowledged write completes this.
    const pending = page.waitForResponse(response => response.url().endsWith('/api/workspace') && response.request().method() === 'PUT' && response.status() === 200);
    await action();
    const response = await pending;
    assert.equal(response.status(), 200, response.ok() ? undefined : await response.text());
  };
  const openArchive = () => page.locator('.sitem[data-r="archive"]').click();
  const archived = page.locator('.content .mini').filter({ hasText: name });
  const drawer = page.locator('.drawer');
  const choose = async (field, value) => {
    await drawer.locator('[data-pop="' + field + '"]').click();
    if (field === 'assignee') {
      const branch = page.getByLabel('Şube', { exact: true });
      await branch.selectOption({ label: 'Genel Merkez' });
      await page.getByText('Bu şubede atanabilir kişi yok.', { exact: true }).waitFor();
      await branch.selectOption({ label: 'Test Bursa Şubesi' });
      await page.getByRole('textbox', { name: 'Kişi ara' }).fill('calisan');
      assert.equal(await page.locator('[data-pop-root] [data-a="popPick"]').count(), 1);
    }
    await save(() => page.locator('[data-pop-root] [data-a="popPick"][data-v="' + value + '"]').click());
  };
  const archive = async () => {
    await task.click();
    await drawer.locator('[data-a="ctxBtn"][data-ctx="task"]').click();
    await save(() => page.locator('[data-a="archiveTask"]').click());
    assert.equal((await dataFromServer()).archived, true);
    await openArchive();
    await archived.waitFor();
  };
  await task.click();
  await choose('assignee', actors.worker);
  assert.equal((await dataFromServer()).assignee, actors.worker);
  // The assigned employee starts the task through the actual acceptance RPC.
  // The previous arbitrary status dropdown intentionally no longer exists.
  await worker.goto(origin+'/isler/app/#tasks');
  await worker.locator('[data-a="openTask"]').filter({hasText:name}).first().click();
  await worker.locator('.erp-task-flow [data-command=accept]:not(:disabled)').click();
  await worker.locator('[data-delivery-reference]').waitFor();
  assert.equal((await dataFromServer()).status, 'progress');
  await worker.locator('.drawer [data-a=closeDrawer]').click();
  await drawer.locator('#d-sub').fill('Arşiv testi için kontrol adımı');
  await save(() => drawer.locator('#d-sub').press('Enter'));
  assert.ok((await dataFromServer()).subtasks.some(item => item.title === 'Arşiv testi için kontrol adımı'));
  assert.equal((await dataFromServer()).status, 'progress', 'Concurrent checklist edit must preserve the employee acceptance/start');
  await drawer.locator('[data-a="closeDrawer"]').click();
  await archive();
  await save(() => archived.locator('[data-a="restoreTask"]').click());
  assert.equal((await dataFromServer()).archived, false);
  await page.locator('.sitem[data-r="tasks"]').click();
  await archive();
  await archived.locator('[data-a="purgeTask"]').click();
  await save(() => page.getByRole('dialog').locator('[data-a="confirmOk"]').click());
  assert.equal(await dataFromServer(), undefined);
  await archived.waitFor({ state: 'detached' });
  await page.reload();
  await openArchive();
  assert.equal(await archived.count(), 0);
}
try {
  console.log('CHECK classic demo and mobile task creation');
  const demo=await browser.newPage({viewport:{width:1440,height:950}});
  demo.on('pageerror',e=>errors.push(e.message));
  await demo.goto(origin+'/isler/app/?demo=1');
  await demo.getByRole('button',{name:'Ana Sayfa'}).first().waitFor();
  assert.match(await demo.locator('body').innerText(),/Ana Sayfa/);
  assert.match(await demo.locator('body').innerText(),/Projeler/);
  assert.equal(await demo.locator('.home-stats .stat').count(),4,'Ana sayfa açık/kabul/onay/gecikme özetlerini göstermeli');
  assert.equal(await demo.locator('.panel-h h2', {hasText:'Proje ilerlemesi'}).count(),0,'Proje özeti ana sayfada yinelenmemeli');
  assert.equal(await demo.locator('.panel-h h2', {hasText:'Son etkinlikler'}).count(),0,'Etkinlik özeti ana sayfada yinelenmemeli');
  for(const label of ['Görevler','Takvim','Zaman çizelgesi']){
    await demo.getByRole('button',{name:label,exact:true}).first().click();
    await demo.waitForTimeout(120);
    assert.ok((await demo.locator('#app').innerText()).length>100,`${label} görünümü açılmalı`);
  }
  await demo.getByRole('button',{name:'Ana Sayfa'}).first().click();
  await demo.getByRole('button',{name:'Yeni görev'}).first().click();
  await demo.getByPlaceholder('Görev adı').fill('TASK2 demo görev testi <img src=x onerror=alert(1)>');
  await demo.getByPlaceholder(/Açıklama ekle/).fill('Demo verisiyle görev oluşturma ve düzenleme');
  await demo.locator('#f-submit').click();
  await demo.waitForFunction(()=>document.body.innerText.includes('TASK2 demo görev testi'));
  assert.doesNotMatch(await demo.locator('#app').innerText(),/Every task across|\bManual\b/,'Kontrol etiketleri Türkçe olmalı');
  assert.equal(await demo.locator('img[src="x"],svg[onload],img[onerror]').count(),0,'Kullanıcı metni HTML olarak çalışmamalı');
  await demo.getByRole('button',{name:'Görevler',exact:true}).first().click();
  await demo.locator('[data-a="openTask"]').filter({hasText:'TASK2 demo görev testi'}).first().click();
  await demo.locator('#d-sub').fill('TASK2 alt görev testi');
  await demo.locator('#d-sub').press('Enter');
  await demo.getByText('TASK2 alt görev testi',{exact:true}).waitFor();
  await demo.locator('#d-cmt').fill('TASK2 yorum testi');
  await demo.getByRole('button',{name:'Yorum ekle'}).click();
  await demo.getByText('TASK2 yorum testi',{exact:true}).waitFor();
  await demo.reload();
  await demo.waitForFunction(()=>document.body.innerText.includes('TASK2 demo görev testi'));

  for(const width of [320,360,390,430]){
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});
    mobile.on('pageerror',e=>errors.push(e.message));
    await mobile.goto(origin+'/isler/app/?demo=1');
    await mobile.getByRole('button',{name:'Ana Sayfa'}).first().waitFor();
    const homeWidth=await mobile.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,content:document.querySelector('.mo-content').clientWidth,bottomNav:getComputedStyle(document.querySelector('.mo-nav')).display}));
    assert.equal(homeWidth.document,width,`${width}px ana sayfada yatay taşma olmamalı`);
    assert.equal(homeWidth.content,width,`${width}px ana sayfa içeriği taşmamalı`);
    assert.equal(homeWidth.bottomNav,'grid','mobil alt gezinme görünmeli');
    await mobile.locator('.mo-nav [data-r=projects]').click();
    await mobile.locator('.mo-project-card').first().click();
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),width,`${width}px proje ayrıntısı taşmamalı`);
    assert.ok(await mobile.locator('.mo-tabs button').first().evaluate(e=>e.getBoundingClientRect().height>=44),'mobil proje sekmeleri dokunmaya uygun olmalı');
    for(const route of ['calendar','timeline','tasks']){
      await mobile.evaluate(route=>location.hash=route,route);
      await mobile.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.startsWith('mobile:'+route+':'),route);
      assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),width,`${width}px ${route} taşmamalı`);
    }
    await mobile.locator('[data-a=openTask]:visible').first().click();
    await mobile.waitForTimeout(400);
    const drawer=await mobile.evaluate(()=>{const r=document.querySelector('.drawer').getBoundingClientRect();return{left:r.left,right:r.right,width:r.width,viewport:innerWidth}});
    assert.equal(drawer.left,0,'mobil görev paneli ekranın soluna yaslanmalı');
    assert.equal(drawer.right,width,'mobil görev paneli ekrana sığmalı');
    let drawerText=await mobile.locator('.drawer').innerText();
    assert.match(drawerText,/Diğer alanlar/,'seyrek kullanılan alanlar açılır bölümde olmalı');
    assert.doesNotMatch(drawerText,/Engelleyen|Tahmin/,'gelişmiş alanlar ilk görünümde kapalı olmalı');
    assert.equal(await mobile.locator('.drawer .dropzone').count(),0,'boş ek yükleme kutusu gösterilmemeli');
    assert.ok(await mobile.locator('.drawer input[data-in=uploadFiles]').count(),'dosya ekleme işlevi korunmalı');
    await mobile.locator('.drawer-extra-toggle').click();
    drawerText=await mobile.locator('.drawer').innerText();
    assert.match(drawerText,/Engelleyen|Tahmin/,'gelişmiş alanlar açılabilmeli');
    assert.doesNotMatch(drawerText,/Blocked by|Drop Files|Start the conversation|Add a description\.\.\./,'mobil görev panelinde İngilizce sabit metin kalmamalı');
    await mobile.close();
  }

  const erp=await browser.newPage({viewport:{width:1440,height:950}});
  erp.on('pageerror',e=>errors.push(e.message));
  erp.on('response',async r=>{
    if(r.url().includes('/api/workspace')&&!r.ok()) console.error('ERP save rejection',r.status(),await r.text());
  });
  console.log('CHECK authenticated app and PWA');
  await erp.addInitScript(token=>localStorage.setItem('ototr-dealer-supabase-session-v1',JSON.stringify({access_token:token,refresh_token:'admin',email:'admin@example.invalid',expires_at:Date.now()+3600000})),adminToken);
  await erp.goto(origin+'/isler/app/');
  await erp.getByRole('button',{name:'Ana Sayfa'}).first().waitFor({timeout:10000});
  const pwa=await erp.evaluate(async()=>{const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('PWA kaydı 10 saniyede tamamlanmadı')),10000))]);const link=document.querySelector('link[rel="manifest"]').href;const manifest=await (await fetch(link)).json();return {scope:reg.scope,shortName:manifest.short_name,iconOk:(await fetch(new URL(manifest.icons[0].src,link))).ok}});
  assert.match(pwa.scope,/\/isler\//);assert.equal(pwa.shortName,'OtoTR Görev');assert.equal(pwa.iconOk,true);
  const cachePaths=await erp.evaluate(async()=>Promise.all((await caches.keys()).map(async key=>(await (await caches.open(key)).keys()).map(request=>new URL(request.url).pathname))).then(groups=>groups.flat()));
  assert.equal(cachePaths.some(path=>path.includes('/api/')),false,'API yanıtları önbelleğe alınmamalı');
  assert.doesNotMatch(await erp.locator('body').innerText(),/Website Redesign|Tanjim Islam|Sarah Chen/,'Demo üyeleri ve demo projeleri ERP oturumunda görünmemeli');
  await erp.locator('[data-r="settings"]').first().click();
  console.log('CHECK all settings surfaces');
  const settings = erp.getByRole('navigation', { name: 'Ayarlar' });
  const expectedSettings = {
    workspace:'Çalışma alanı', appearance:'Görünüm', language:'Dil', datetime:'Tarih ve saat',
    members:'Üyeler', teams:'Ekipler', projects:'Projeler', permissions:'Yetkiler',
    'notif-email':'E-posta', 'notif-push':'Anlık bildirimler', 'notif-mentions':'Bahsetmeler', 'notif-assign':'Görev atamaları',
    profile:'Profil', preferences:'Tercihler', shortcuts:'Klavye kısayolları', password:'Parola',
    sessions:'Oturumlar', '2fa':'İki adımlı doğrulama', plan:'Abonelik planı', payment:'Ödeme', invoices:'Faturalar',
  };
  for (const [key, label] of Object.entries(expectedSettings)) {
    const tab = settings.locator(`button[data-sec="${key}"]`);
    assert.equal(await tab.innerText(), label, key);
    await tab.click();
    await erp.getByRole('heading', { name: label, exact: true }).waitFor();
    assert.doesNotMatch(await erp.locator('.set-in').innerText(), /Workspace name|Choose which emails|Current password|Visa ending in|Default project view|Compact fits|Go to Settings|Spellcheck/);
  }
  await settings.locator('[data-sec="language"]').click();
  await erp.locator('.set-in').getByText('Türkçe', { exact:true }).waitFor();
  await settings.locator('[data-sec="datetime"]').click();
  assert.equal(await erp.locator('select[data-k="tz"]').inputValue(), '(GMT+03:00) Istanbul');
  assert.match(await erp.getByRole('button', { name: 'Saat dilimi' }).innerText(), /İstanbul/);
  await erp.getByRole('button',{name:'Görevler',exact:true}).first().click();
  await erp.waitForFunction(()=>document.body.innerText.includes('Yerel kontrol işi'),undefined,{timeout:10000});
  await erp.locator('[data-a="openTask"]').filter({hasText:'Yerel kontrol işi'}).first().click();
  assert.equal(await erp.locator('#d-desc img, #d-desc script, #d-desc svg').count(),0,'Sunucudan gelen HTML açıklaması güvenli çizilmeli');
  assert.equal(await erp.evaluate(()=>window.__task2_xss||false),false,'Sunucudan gelen açıklama script çalıştırmamalı');
  await erp.getByRole('button',{name:'Kapat'}).last().click();
  const worker=await browser.newPage({viewport:{width:1280,height:850}});
  worker.on('pageerror',e=>errors.push(e.message));
  console.log('CHECK separate employee session and archive lifecycle');
  await worker.addInitScript(token=>localStorage.setItem('ototr-dealer-supabase-session-v1',JSON.stringify({access_token:token,refresh_token:'worker',email:'worker@example.invalid',expires_at:Date.now()+3600000})),workerToken);
  await worker.goto(origin+'/isler/app/');
  await worker.getByRole('button',{name:'Ana Sayfa'}).first().waitFor({timeout:10000});
  await worker.getByRole('button',{name:'Görevler',exact:true}).first().click();
  await worker.locator('select[data-in=operatingScope]').selectOption('authorized');
  await worker.waitForFunction(()=>document.body.innerText.includes('Yerel kontrol işi'),undefined,{timeout:10000});
  await erp.getByRole('button',{name:'Yeni görev'}).first().click();
  await erp.getByPlaceholder('Görev adı').fill('TASK2 ERP ortak kayıt');
  await erp.locator('#f-submit').click();
  // The typed form title is already in the DOM. Wait for acknowledgement and
  // modal closure before checking persistence or refreshing another session.
  await erp.locator('#f-submit').waitFor({state:'detached',timeout:20000});
  const createdWorkspace = await erp.request.get(origin+'/api/workspace', {
    headers: { Authorization: 'Bearer ' + adminToken, 'X-Kokpit-Request': '1' },
  });
  assert.equal(createdWorkspace.status(),200);
  assert.ok((await createdWorkspace.json()).data.tasks.some(t=>t.title==='TASK2 ERP ortak kayıt'),'Başarı sonrası görev sunucuda bulunmalı');
  assert.equal(await erp.evaluate(()=>localStorage.getItem('gr8r.v2')),null,'ERP iş verisi localStorage içine yazılmamalı');
  await erp.reload();
  await erp.waitForFunction(()=>document.body.innerText.includes('TASK2 ERP ortak kayıt'),undefined,{timeout:10000});
  await worker.bringToFront();
  await worker.evaluate(()=>window.dispatchEvent(new Event('online')));
  await worker.waitForFunction(()=>document.body.innerText.includes('TASK2 ERP ortak kayıt'),undefined,{timeout:5000});
  await erp.locator('.sitem[data-r="tasks"]').click();
  await verifyTaskLifecycle(erp, 'TASK2 ERP ortak kayıt', worker);
  await worker.close();
  // Reloaded, filtered history must not block work after permanent deletion.
  await erp.locator('.sitem[data-r="tasks"]').click();
  await erp.getByRole('button',{name:'Yeni görev'}).first().click();
  await erp.getByPlaceholder('Görev adı').fill('TASK2 kalıcı silme sonrası kayıt');
  await erp.locator('#f-submit').click();
  await erp.locator('#f-submit').waitFor({state:'detached',timeout:20000});
  await erp.reload();
  await erp.locator('[data-a="openTask"]').filter({hasText:'TASK2 kalıcı silme sonrası kayıt'}).first().waitFor();
  await erp.locator('.sitem[data-r="inbox"]').click();
  await erp.getByText('Gelen Kutusu boş',{exact:true}).waitFor();
  await erp.getByRole('button', { name: 'Görevlerim’i aç' }).click();
  await erp.getByRole('heading', { name: 'Bugünkü işlerim', exact: true }).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS: Turkish workspace navigation, demo task create/reload, ERP session auto-entry, server workspace save/reload, task archive/restore/permanent deletion, no localStorage task records, no browser errors.');
} finally { await browser.close(); }
