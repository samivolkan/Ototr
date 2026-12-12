import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';

const port='43845';
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['local-server.mjs','--hierarchy','--department-roster','--source-parity'],{
  env:{...process.env,TASK2_DEMO_PORT:port,TASK2_DEMO_BUILD:process.env.TASK2_DEMO_BUILD??'outputs/task2-member-groups'},
  stdio:['ignore','pipe','inherit'],
});
let browser;
try {
  await Promise.race([
    once(server.stdout,'data'),
    once(server,'exit').then(()=>{throw new Error('Kaynak demosu açılmadı');}),
  ]);
  browser=await chromium.launch({channel:'msedge',headless:true});
  async function login(actor, name) {
    const page=await browser.newPage({viewport:{width:1280,height:850}});
    page.setDefaultTimeout(10000);
    await page.goto(origin+'/isler/app/?login=1');
    const form=page.locator('.task2-login-form');
    await form.getByLabel('E-posta').fill(actor+'@example.invalid');
    await form.getByLabel('Parola').fill('local-test-only');
    await form.getByRole('button',{name:'Giriş yap'}).click();
    await page.locator('.side').getByText(name,{exact:true}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Demo rolü'}).count(),0);
    return page;
  }
  const [page, legal]=await Promise.all([
    login('coordinator','Koordinatör'),
    login('hukuk-lead','Hukuk Demo Sorumlusu'),
  ]);
  await legal.getByRole('button',{name:'Ajan ve koordinatör'}).click();
  await legal.getByRole('button',{name:/sözleşme maddesi/}).waitFor();
  assert.equal(await legal.getByRole('region',{name:'Geciken işler'}).count(),0);
  console.log('Koordinatör ve Hukuk sorumlusu TASK2 giriş formundan oturum açtı.');

  const queue=page.getByRole('dialog',{name:'Ajan ve koordinatör'});
  await page.getByRole('button',{name:'Ajan ve koordinatör'}).click();
  const cases=[
    ['Google yorum takibi','GBR','Merkez Yorum Yönetimi'],
    ['Saha satış takibi','SLS','Merkez Satış'],
    ['Müşteri şikâyeti','CMP','Merkez Müşteri Şikâyetleri'],
    ['Finans','FIN','Finans'],
    ['Franchise','FRA','Franchise'],
  ];
  for(const [name,ref,team] of cases) {
    await queue.getByRole('button',{name:new RegExp('^'+name+' · Yönlendirme bekliyor')}).click();
    await queue.getByRole('heading',{name:new RegExp(ref+'-74000000')}).waitFor();
    const targets=queue.getByLabel('Yönlendirilecek birim');
    if (['FIN','FRA'].includes(ref)) assert.equal(await targets.locator('option').count(),2);
    await targets.selectOption({label:'CEO / Genel Müdür / '+team});
    await queue.getByRole('button',{name:'Ekibe görev ata',exact:true}).click();
    await queue.getByRole('button',{name:'TASK2 görevini aç',exact:true}).waitFor();
    await queue.getByRole('button',{name:'Listeye dön',exact:true}).click();
    console.log(name+' · '+team+' birimine atandı');
  }
} finally {
  await browser?.close();
  if(server.exitCode===null){
    const stopped=once(server,'exit');
    server.kill();
    await stopped;
  }
}
