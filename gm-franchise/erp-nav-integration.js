(function mountGmFranchiseNavigation() {
  'use strict';

  const marker = 'data-gm-franchise-link';
  const moduleUrl = new URL('gm-franchise/', document.baseURI).href;
  let legalPanel;

  function openLegalReview() {
    const wrap = document.querySelector('.main .wrap');
    if (!wrap) {
      window.location.assign(new URL('gm-franchise/legal-review.html', document.baseURI));
      return;
    }
    if (!legalPanel) {
      legalPanel = document.createElement('section');
      legalPanel.className = 'franchise-legal-panel';
      const frame = document.createElement('iframe');
      frame.title = 'Franchise Hukuk İncelemesi';
      frame.src = new URL('gm-franchise/legal-review.html?embedded=1&v=20261219-actions', document.baseURI).href;
      frame.style.cssText = 'width:100%;height:calc(100vh - 105px);min-height:520px;border:0;background:#f5f5f3';
      legalPanel.appendChild(frame);
      wrap.appendChild(legalPanel);
    }
    wrap.classList.add('franchise-legal-open');
    if (!document.getElementById('franchise-legal-style')) {
      const style = document.createElement('style');
      style.id = 'franchise-legal-style';
      style.textContent = '.wrap.franchise-legal-open{padding:0!important;max-width:none!important;width:100%!important}.wrap.franchise-legal-open > :not(.franchise-legal-panel){display:none!important}.franchise-legal-panel{width:100%;min-width:0}';
      document.head.appendChild(style);
    }
    if (location.hash !== '#franchise-hukuk') history.pushState({franchiseLegal:true}, '', '#franchise-hukuk');
    legalPanel.hidden = false;
    legalPanel.querySelector('iframe')?.contentWindow?.postMessage({type:'ototr-legal-resume'}, location.origin);
  }

  function closeLegalReview() {
    legalPanel?.parentElement?.classList.remove('franchise-legal-open');
    if (legalPanel) legalPanel.hidden = true;
  }

  function mountPublicPreviewBoundary() {
    if (location.hostname !== 'raw.githack.com' || document.querySelector('[data-ototr-public-preview]')) return;
    const banner = document.createElement('div');
    banner.setAttribute('data-ototr-public-preview', '');
    banner.setAttribute('role', 'status');
    banner.textContent = 'KAMUYA AÇIK SENTETİK DEMO ÖNİZLEMESİ · Gerçek kişi, aday, çalışan, şube, finans veya sözleşme verisi girmeyin. Bu ekran üretim sistemi değildir.';
    Object.assign(banner.style, {
      position: 'sticky',
      top: '0',
      zIndex: '10000',
      padding: '10px 16px',
      background: '#7f1d1d',
      color: '#fff',
      font: '700 12px/1.4 system-ui, sans-serif',
      textAlign: 'center',
      letterSpacing: '.02em'
    });
    document.body.prepend(banner);
  }

  function mount() {
    const nav = document.getElementById('nav');
    if (!nav || nav.querySelector(`[${marker}]`)) return;

    const node = document.createElement('div');
    node.className = 'nav-node';
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(marker, '');
    button.setAttribute('aria-label', 'GM Franchise Yönetim Merkezi pilotunu aç');
    button.innerHTML = '<i data-lucide="handshake" aria-hidden="true"></i><span>Franchise Yönetim Merkezi</span>';
    button.addEventListener('click', () => window.location.assign(moduleUrl));
    node.appendChild(button);

    const franchiseHeading = [...nav.querySelectorAll('.nav-title')]
      .find(title => ['Bayi ve Franchise','Franchise Yönetimi'].includes(title.textContent.trim()));
    if (franchiseHeading) {
      let nextGroup = franchiseHeading.nextElementSibling;
      while (nextGroup && !nextGroup.classList.contains('nav-title')) nextGroup = nextGroup.nextElementSibling;
      nav.insertBefore(node, nextGroup);
    } else {
      const heading = document.createElement('div');
      heading.className = 'nav-title';
      heading.textContent = 'Franchise Yönetimi';
      heading.setAttribute('data-gm-franchise-heading', '');
      nav.append(heading, node);
    }
    const legal = document.createElement('div');
    legal.className = 'nav-node';
    const review = document.createElement('button');
    review.type = 'button';
    review.innerHTML = '<i data-lucide="file-check-2" aria-hidden="true"></i><span>Franchise Hukuk İncelemesi</span>';
    review.setAttribute('data-franchise-legal-open', '');
    review.addEventListener('click', openLegalReview);
    legal.appendChild(review);
    node.after(legal);
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function start() {
    mountPublicPreviewBoundary();
    mount();
    const nav = document.getElementById('nav');
    if (!nav) return;
    const observer = new MutationObserver(mount);
    observer.observe(nav, { childList: true });
    nav.addEventListener('click', event => {
      if (!event.target.closest('[data-franchise-legal-open]')) closeLegalReview();
    }, true);
    window.addEventListener('popstate', () => location.hash === '#franchise-hukuk' ? openLegalReview() : closeLegalReview());
    window.addEventListener('hashchange', () => location.hash === '#franchise-hukuk' ? openLegalReview() : closeLegalReview());
    if (location.hash === '#franchise-hukuk') openLegalReview();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
  window.addEventListener('load', mount, { once: true });
})();
