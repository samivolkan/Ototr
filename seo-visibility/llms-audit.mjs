const style = document.createElement('style');
style.textContent = `
.sc.llms-audit-active .sc-body > :not(#llms-audit) {display:none!important}
#llms-audit {padding:20px;overflow-wrap:anywhere}
#llms-audit a {text-decoration:underline;color:inherit}
#llms-audit li {margin:8px 0}
`;
document.head.append(style);

function mount() {
  const main = document.querySelector('main.sc.sd');
  const nav = main?.querySelector('nav');
  const body = main?.querySelector('.sc-body');
  if (!main || !nav || !body || nav.querySelector('[data-llms-audit]')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.llmsAudit = '1';
  button.textContent = 'LLMs kontrolü';
  button.setAttribute('aria-pressed', 'false');
  nav.append(button);
  const panel = document.createElement('section');
  panel.id = 'llms-audit';
  panel.hidden = true;
  panel.innerHTML = '<h2>llms.txt kontrolü</h2><p role="status">Son doğrulama yükleniyor.</p><div data-report></div>';
  body.append(panel);
  button.addEventListener('click', () => {
    main.classList.remove('gsc-opportunities-active');
    main.classList.add('llms-audit-active');
    panel.hidden = false;
    nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  });
  nav.addEventListener('click', e => {
    if (e.target.closest('button') && !button.contains(e.target)) {
      main.classList.remove('llms-audit-active');
      panel.hidden = true;
      button.setAttribute('aria-pressed', 'false');
    }
  }, true);
  fetch(new URL('./llms-audit.json', import.meta.url), {cache:'no-cache'})
    .then(r => { if (!r.ok) throw Error('Rapor alınamadı'); return r.json(); })
    .then(r => {
      panel.querySelector('[role=status]').textContent = 'Son canlı doğrulama: ' + new Date(r.checkedAt).toLocaleString('tr-TR', {timeZone:'Europe/Istanbul'});
      const list = document.createElement('ul');
      for (const value of [
        'HTTP ' + r.http + ' · ' + r.contentType,
        r.h1 + ' H1 · ' + r.h2 + ' H2',
        r.workingLinks + '/' + r.links + ' çalışan bağlantı',
        'Ana sayfa bağlantısı: ' + (r.homepageLink ? 'Var' : 'Yok')
      ]) {
        const item = document.createElement('li');
        item.textContent = value;
        list.append(item);
      }
      const link = document.createElement('a');
      link.href = 'https://ototr.com/llms.txt';
      link.textContent = 'Canlı llms.txt dosyasını aç';
      panel.querySelector('[data-report]').append(list, link);
    })
    .catch(() => { panel.querySelector('[role=status]').textContent = 'Son doğrulama raporu yüklenemedi.'; });
}
new MutationObserver(mount).observe(document.documentElement, {childList:true, subtree:true});
mount();
