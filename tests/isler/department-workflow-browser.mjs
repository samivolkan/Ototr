import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { departmentPeople, departments } from './department-roster-demo.mjs';

const port = '43843';
const origin = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['local-server.mjs', '--hierarchy', '--department-roster'], {
  env: { ...process.env, TASK2_DEMO_PORT: port, TASK2_DEMO_BUILD: process.env.TASK2_DEMO_BUILD ?? 'outputs/task2-member-groups' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw new Error('Demo sunucusu açılmadı'); }),
  ]);
  const leads=Object.keys(departmentPeople).filter(key=>key.endsWith('-lead'));
  for (const [index,actor] of leads.entries()) {
    const id='60000000-0000-4000-8000-'+String(index+1).padStart(12,'0');
    const response=await fetch(origin+'/rest/v1/rpc/task2_org_action', {
      method:'POST', headers:{Authorization:'Bearer '+actor,'Content-Type':'application/json'},
      body:JSON.stringify({p_action:'read',p_data:{id}}),
    });
    assert.ok(response.ok, await response.clone().text());
    const task=await response.json();
    assert.equal(task.owner_name,departmentPeople[actor].name);
  }
  console.log('14 birimin örnek görevinde ayrı sorumlu doğrulandı.');
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  page.setDefaultTimeout(10000);
  const agent = page.getByRole('dialog', { name: 'Ajan ve koordinatör' });
  const org = page.getByRole('dialog', { name: 'Birimler arası işler' });
  const button = (dialog, name) => dialog.getByRole('button', { name, exact: true });
  const openAgent = () => page.getByRole('button', { name: 'Ajan ve koordinatör' }).click();
  async function switchRole(label) {
    await page.getByRole('combobox', { name: 'Demo rolü' }).selectOption({ label });
    await page.locator('.side').getByText(label, { exact: true }).waitFor();
  }
  async function openTask(ref) {
    await openAgent();
    await agent.getByRole('button', { name: new RegExp(ref) }).click();
    await org.getByRole('heading', { name: new RegExp(ref) }).waitFor();
  }
  async function act(action, { owner, note } = {}) {
    await button(org, action).click();
    if (owner) await org.getByLabel('Sorumlu').selectOption({ label: owner });
    if (note) await org.locator('textarea[name=note]').fill(note);
    await button(org, 'İşlemi kaydet').click();
  }
  await page.goto(origin+'/hierarchy-demo/');
  await switchRole('Koordinatör');
  await page.locator('.side').getByText('Üyeler',{exact:true}).click();
  const table=page.locator('table[aria-label="Üye listesi"]');
  await table.locator('thead th').filter({hasText:'Görev rolü'}).waitFor();
  for (const [,unit] of departments) {
    const group=table.locator('tbody[aria-label='+JSON.stringify(unit)+']');
    assert.equal(await group.locator('tr').count(),2,unit);
    await group.locator('tr').nth(1).getByText(unit+' Demo Sorumlusu',{exact:true}).waitFor();
    await group.locator('tr').nth(1).getByText('Birim sorumlusu',{exact:true}).waitFor();
  }
  assert.equal(await table.getByText(/Demo Yedeği/).count(),0);
  console.log('Üyeler ekranında 14 birim, 14 sorumlu ve sıfır yedek.');
  for (const [,unit] of departments) {
    const ref = 'QA-'+randomUUID().slice(0,8);
    const lead = unit+' Demo Sorumlusu';
    await switchRole('Şube Müdürü');
    await openAgent();
    await button(agent,'Koordinatöre ilet').click();
    await agent.getByLabel('Gönderen birim').selectOption({label:'CEO / Genel Müdür / Şube Müdürü'});
    await agent.getByLabel('Koordinatör birimi').selectOption({label:'CEO / Genel Müdür'});
    await agent.getByLabel('Konu').selectOption('directive');
    await agent.getByLabel('Kaynak kayıt numarası').fill(ref);
    await agent.getByLabel('Talimat veya gerekli işlem').fill('Sentetik '+unit+' görev denemesi.');
    await button(agent,'Koordinatör kuyruğuna ekle').click();
    await agent.getByRole('status').getByText(/Talimat koordinatör kuyruğuna alındı/).waitFor();
    await button(agent,'Kapat').click();

    await switchRole('Koordinatör');
    await openAgent();
    await agent.getByRole('button',{name:/Yönetim talimatı.*Yönlendirme bekliyor/}).click();
    await agent.getByRole('heading',{name:new RegExp(ref)}).waitFor();
    const target=agent.getByLabel('Yönlendirilecek birim');
    await target.getByRole('option',{name:'CEO / Genel Müdür / '+unit,exact:true}).waitFor({state:'attached'});
    await target.selectOption({label:'CEO / Genel Müdür / '+unit});
    await button(agent,'Ekibe görev ata').click();
    await button(agent,'TASK2 görevini aç').waitFor();
    await button(agent,'Kapat').click();

    await switchRole(lead);
    await openTask(ref);
    await act('Kabul et');
    await org.getByText('Sorumlu · '+lead,{exact:true}).first().waitFor();
    await act('Sonucu teslim et',{note:'Demo inceleme tamamlandı.'});
    await org.getByText(/Onay bekliyor/).first().waitFor();
    await button(org,'Kapat').click();

    await switchRole('Koordinatör');
    await openTask(ref);
    await act('Onayla ve kapat');
    await org.getByText(/Onaylandı ve kapandı/).waitFor();
    const history=org.getByLabel('İşlem geçmişi');
    for(const label of ['Atandı','Kabul edildi','Teslim edildi','Onaylandı ve kapandı']){
      await history.getByRole('listitem').filter({hasText:label+' ·'}).waitFor();
    }
    await button(org,'Kapat').click();
    await openAgent();
    await agent.getByRole('heading',{name:'Açık TASK2 görevleri'}).waitFor();
    assert.equal(await agent.getByRole('button',{name:new RegExp(ref)}).count(),0);
    await button(agent,'Kapat').click();
    console.log(unit+' · atama, kabul, teslim ve kapanış geçti');
  }
} finally {
  await browser?.close();
  if(server.exitCode===null){
    const stopped=once(server,'exit');
    server.kill();
    await stopped;
  }
}
