/* Keeps the reputation radar visible in the shared ERP sidebar when the
   production bundle is generated from the minified app-core build. */
(function () {
  'use strict';
  function ensureReputationNav() {
    var nav = document.getElementById('nav');
    if (!nav || nav.querySelector('[data-nav-route="reputation"]')) return;
    var google = nav.querySelector('[data-nav-route="google-reviews"]');
    if (!google) return;
    var node = document.createElement('div');
    node.className = 'nav-node';
    node.innerHTML = '<button data-nav-route="reputation" type="button"><i data-lucide="radar"></i><span>İtibar Radarı</span></button>';
    google.closest('.nav-node')?.after(node);
    node.querySelector('button').addEventListener('click', function () {
      if (typeof window.route === 'function') window.route('reputation');
      else window.location.hash = '#reputation';
    });
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }
  function ensureNiluferScreenNav() {
    const nav = document.getElementById('nav');
    if (!nav || nav.querySelector('[data-nilufer-review-screen]')) return;
    const google = nav.querySelector('[data-nav-route="google-reviews"]')?.closest('.nav-node');
    if (!google) return;
    const node = document.createElement('div');
    node.className = 'nav-node';
    node.dataset.niluferReviewScreen = '';
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<i data-lucide="monitor" aria-hidden="true"></i><span>Nilüfer Yorum Ekranı</span>';
    button.addEventListener('click', () => window.location.assign(new URL('sunum-32-ekran-v2/nilufer-yorum.html?v=puanlama-20261209', document.baseURI).href));
    node.append(button);
    google.after(node);
    window.lucide?.createIcons?.();
  }
  function ensureReviewNav() {
    ensureReputationNav();
    ensureNiluferScreenNav();
  }
  document.addEventListener('click', function (event) {
    const button = event.target.closest?.('#nav [data-nav-route="google-reviews"]');
    if (!button) return;
    // Use the review center's lightweight entry instead of building every
    // ERP page when the dashboard shell has only rendered its first page.
    event.preventDefault();
    event.stopPropagation();
    const destination = new URL('index.html?reviewPage=1#google-reviews', document.baseURI);
    window.location.assign(destination.href);
  }, true);
  ensureReviewNav();
  new MutationObserver(ensureReviewNav).observe(document.documentElement, { childList: true, subtree: true });
})();
