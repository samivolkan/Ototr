import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';

const origin='http://127.0.0.1:43839';
const server=spawn(process.execPath,['local-server.mjs','--hierarchy'],{
  env:{...process.env,TASK2_DEMO_PORT:'43839',TASK2_DEMO_BUILD:process.env.TASK2_DEMO_BUILD??'outputs/task2-member-groups'},
  stdio:['ignore','pipe','inherit'],
});
let browser;
try {
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Demo sunucusu başlamadı');})]);
  browser = await chromium.launch({channel:'msedge', headless:true});
  const page = await browser.newPage({viewport:{width:1280,height:850}});
  page.setDefaultTimeout(10000);
  const ref = 'QA-' + randomUUID().slice(0,8);
  const rolePicker = page.getByRole('combobox', {name:'Demo rolü'});
  const agent = page.getByRole('dialog', {name:'Ajan ve koordinatör'});
  const org = page.getByRole('dialog', {name:'Birimler arası işler'});
  const button = (dialog, name) => dialog.getByRole('button', {name,exact:true});
  const openAgent = () => page.getByRole('button', {name:'Ajan ve koordinatör'}).click();
  async function switchRole(label) {
    await rolePicker.selectOption({label});
    await page.locator('.side').getByText(label,{exact:true}).waitFor();
  }
  async function act(name,note,owner) {
    await button(org,name).click();
    if (owner) await org.getByLabel('Sorumlu').selectOption({label:owner});
    if (note) await org.locator('textarea[name=note]').fill(note);
    await button(org,'İşlemi kaydet').click();
  }

  await page.goto(origin+'/hierarchy-demo/');
  await switchRole('Şube Müdürü');
  await openAgent();
  await button(agent,'Koordinatöre ilet').click();
  await agent.getByLabel('Gönderen birim').selectOption({label:'CEO / Genel Müdür / Şube Müdürü'});
  await agent.getByLabel('Koordinatör birimi').selectOption({label:'CEO / Genel Müdür'});
  await agent.getByLabel('Konu').selectOption('franchise');
  await agent.getByLabel('Kaynak kayıt numarası').fill(ref);
  await agent.getByLabel('Talimat veya gerekli işlem').fill('Geçici Franchise başvuru kontrolü.');
  const response = page.waitForResponse(r => r.url().endsWith('/rpc/task2_agent_intake') &&
    r.request().postDataJSON()?.p_action === 'submit');
  await button(agent,'Koordinatör kuyruğuna ekle').click();
  const submission = await response;
  assert.ok(submission.ok(), await submission.text());
  await button(agent,'Kapat').click();

  await switchRole('Koordinatör');
  await openAgent();
  await agent.getByRole('button',{name:/Franchise.*Yönlendirme bekliyor/}).click();
  await agent.getByRole('heading',{name:new RegExp(ref)}).waitFor();
  await agent.getByLabel('Yönlendirilecek birim').selectOption({label:'CEO / Genel Müdür / Franchise Sorumlusu'});
  await button(agent,'Ekibe görev ata').click();
  await button(agent,'Listeye dön').click();
  const parallelTask=agent.getByRole('button',{name:new RegExp('Franchise takibi.*'+ref)});
  await parallelTask.getByText(/Kabul bekliyor/).waitFor();
  await parallelTask.click();
  await org.getByRole('heading',{name:new RegExp(ref)}).waitFor();
  console.log('Koordinatör kuyruğundan Franchise birimine atandı');
  await button(org,'Kapat').click();

  await switchRole('Franchise Sorumlusu');
  await openAgent();
  await parallelTask.click();
  await act('Kabul et',null,'Franchise Ajanı');
  await org.getByText('Sorumlu · Franchise Ajanı').first().waitFor();
  await button(org,'Kapat').click();
  await switchRole('Franchise Ajanı');
  await openAgent();
  await agent.getByLabel('Görev kapsamı').selectOption('incoming');
  const assigned=agent.getByRole('button',{name:new RegExp('Franchise takibi.*'+ref)});
  await assigned.getByText(/İşlemde/).waitFor();
  await assigned.click();
  await act('Sonucu teslim et','Sentetik Franchise kontrolü tamamlandı.');
  await org.getByText(/Onay bekliyor/).first().waitFor();
  console.log('Franchise görevi kabul edip teslim etti');
  await button(org,'Kapat').click();

  await switchRole('Koordinatör');
  await openAgent();
  await parallelTask.getByText(/Onay bekliyor/).waitFor();
  await parallelTask.click();
  await act('Onayla ve kapat');
  await org.getByText(/Onaylandı ve kapandı/).waitFor();
  await button(org,'Kapat').click();
  await openAgent();
  await agent.getByRole('heading',{name:'Açık TASK2 görevleri'}).waitFor();
  assert.equal(await parallelTask.count(),0);
  console.log('Koordinatör görevi kapattı; açık listeden kaldırıldı');
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped=once(server,'exit');
    server.kill();
    await stopped;
  }
}
