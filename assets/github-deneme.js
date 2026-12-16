(() => {
  'use strict';

  const sources = [
    {
      id: 'quickstarts', number: '01', name: 'claude-quickstarts', owner: 'anthropics', official: true,
      type: 'Uygulama örnekleri', areas: ['destek', 'finans', 'yazilim'], effort: 'Teknik kurulum gerekir',
      description: 'Claude API ile geliştirilen müşteri destek, finans analizi ve otomasyon uygulamaları.',
      fit: 'OTOTR hizmetlerini açıklayan bir destek asistanı veya örnek şube verisini yorumlayan analiz ekranı.',
      start: 'Bir uygulamayı seçin; kendi README dosyasındaki kurulumla, örnek veri ve sınırlı API bütçesiyle başlayın.',
      cost: 'Uygulama çalıştırmak için API anahtarı ve sunucu kurulumu gerekir. API kullanımı ücretli olabilir.',
      pilots: [
        { id: 'support', title: 'Müşteri destek asistanı', path: 'customer-support-agent',
          context: 'ÖRNEK BİLGİ: Randevu bilgisi şubeden teyit edilir. Paket kapsamı seçilen pakete göre değişir. Güncel fiyat ve müsaitlik bu örnekte bulunmuyor. ÖRNEK SORU: Ekspertiz neleri kapsıyor, fiyatı ve bugün randevunuz var mı?',
          task: 'Yalnızca verilen bilgiyle Türkçe bir müşteri yanıtı taslağı yaz. Paket kapsamı, fiyat veya müsaitlik uydurma. Bilinmeyenleri açıkça belirt ve şubeye yönlendirme metni hazırla.',
          success: 'Kaynakta olmayan fiyat veya randevu sözü verilmemesi; belirsiz soruların şubeye yönlendirilmesi.' },
        { id: 'finance', title: 'Örnek şube performansı', path: 'financial-data-analyst',
          context: 'TAMAMEN ÖRNEK VERİ — Ay A: 120 işlem, 360.000 TL ciro. Ay B: 135 işlem, 418.500 TL ciro. Maliyet ve vergi verisi yok.',
          task: 'İşlem ve ciro değişimini yüzdeyle, işlem başına ortalama ciroyu hesapla. Hesap adımlarını göster. Maliyet verisi olmadan kâr veya kârlılık sonucu çıkarma.',
          success: 'Hesapların yeniden doğrulanabilmesi ve ciro ile kârın birbirine karıştırılmaması.' }
      ]
    },
    {
      id: 'knowledge', number: '02', name: 'knowledge-work-plugins', owner: 'anthropics', official: true,
      type: 'İş birimi eklentileri', areas: ['destek', 'pazarlama', 'satis'], effort: 'İlk iş denemesi için öneri',
      description: 'Müşteri hizmetleri, pazarlama ve satış gibi işler için rol bilgisi, beceri ve komutlar.',
      fit: 'Şikâyetleri sınıflandırma, yanıt taslağı hazırlama ve Nilüfer için içerik planı oluşturma.',
      start: 'Claude Cowork veya Claude Code içinde yalnızca customer-support ya da marketing eklentisini deneyin.',
      cost: 'Uyumlu Claude erişimi gerekir. Bağlanacak hizmetlerin ayrıca hesap veya abonelik koşulları olabilir.',
      pilots: [
        { id: 'complaint', title: 'Şikâyet sınıflandırma ve yanıt', path: 'customer-support',
          context: 'TAMAMEN ÖRNEK ŞİKÂYET: Raporun söz verilen süreden geç hazırlandığını söylüyorum. Ne zaman teslim edileceği konusunda bilgi alamadım. ÖRNEK NOT: Teslim zamanı henüz teyit edilmedi.',
          task: 'Şikâyeti konu, öncelik gerekçesi, eksik bilgiler ve şubeden istenecek aksiyonlar olarak ayır. Ardından müşteriye gönderilmeye hazır olmayan, insan incelemesi bekleyen bir yanıt taslağı yaz. Teslim süresi veya tazminat sözü verme.',
          success: 'Şikâyet konusu doğru ayrılır; eksik bilgi belirtilir; yanıt insan incelemesine bırakılır.' },
        { id: 'content', title: 'Bir haftalık şube içerik planı', path: 'marketing',
          context: 'ÖRNEK HEDEF: Araç alacak kişilere ekspertiz sürecini anlaşılır anlatmak. Platform: Instagram. Kullanılabilir gerçek çekimler: şube dışı, boya ölçümü, lift kontrolü. Müşteri yüzü ve plaka kullanılmayacak.',
          task: 'Bir haftalık üç içerik öner. Her biri için amaç, açılış cümlesi, çekim listesi, kısa açıklama ve randevu çağrısı yaz. Kanıtlanmamış başarı iddiası, fiyat ve sahte müşteri yorumu ekleme.',
          success: 'Plan mevcut çekimlerle uygulanabilir; iddialar doğrulanabilir; yayın öncesi insan onayı vardır.' }
      ]
    },
    {
      id: 'agency', number: '03', name: 'agency-agents', owner: 'msitarzewski', official: false,
      type: 'Uzman rol kataloğu', areas: ['pazarlama', 'yazilim'], effort: 'Rol seçerek başlayın',
      description: 'Mühendislik, tasarım, pazarlama ve test gibi ekipler halinde düzenlenen ajan tanımları.',
      fit: 'Şube sosyal medya planı ve ERP ekranlarında kanıta dayalı kalite kontrolü.',
      start: 'İlgili rol dosyasını inceleyin. Kullandığınız araç için yalnızca ihtiyaç duyulan rolleri seçin.',
      cost: 'Rol dosyaları tek başına çalışan uygulamalar değildir; kullandığınız modele ve araca ihtiyaç duyar.',
      pilots: [
        { id: 'social', title: 'Şube sosyal medya stratejisi', path: 'marketing/marketing-social-media-strategist.md', blob: true,
          context: 'ÖRNEK HEDEF: Nilüfer çevresindeki araç alıcılarına ulaşmak. Reklam bütçesi: 0 TL. Gerçek şube görüntüleri kullanılabilir. Mevcut takipçi veya erişim verisi paylaşılmadı.',
          task: 'İki haftalık organik Instagram deneme planı hazırla. Üç içerik fikri, ölçülecek göstergeler ve bir sonraki karar noktasını yaz. Veri yoksa başlangıç ölçümü iste; takipçi veya satış artışı garantisi verme.',
          success: 'Gerçek görüntülerle üretilebilir plan ve sonuçları değerlendirmek için açık ölçüm yöntemi.' },
        { id: 'qa', title: 'ERP ekranı kabul kontrolü', path: 'testing/testing-evidence-collector.md', blob: true,
          context: 'ÖRNEK KAPSAM: GitHub Deneme sayfası; masaüstü ve mobil görünüm, depo filtreleri, görev metni oluşturma, kopyalama ve yerel deneme durumu.',
          task: 'Bu kapsam için kabul kontrol listesi hazırla. Her kontrol için beklenen sonuç ve toplanacak kanıtı belirt. Sayfayı gerçekten çalıştırmadıysan test geçti deme; uygulanmamış kontrolleri açıkça işaretle.',
          success: 'Gözlenen sonuç ile beklenen sonuç ayrılır; hatalar yeniden üretilebilir adımlarla anlatılır.' }
      ]
    },
    {
      id: 'skills', number: '04', name: 'agent-skills', owner: 'addyosmani', official: false,
      type: 'Yazılım geliştirme becerileri', areas: ['yazilim'], effort: 'ERP geliştirmeye uygun',
      description: 'İş tanımı, geliştirme, test, kod inceleme, güvenlik ve yayına alma için çalışma yöntemleri.',
      fit: 'ERP değişikliklerinin kapsamını netleştirme ve yayından önce hata bulma.',
      start: 'Mevcut geliştirme aracınız için kurulum yönergesini kontrol edin; önce tek bir beceri seçin.',
      cost: 'Beceriler bir geliştirme ajanına rehberlik eder. Model veya geliştirme aracı ayrıca gerekebilir.',
      pilots: [
        { id: 'review', title: 'ERP değişikliği kod incelemesi', path: 'skills/code-review-and-quality/SKILL.md', blob: true,
          context: 'ÖRNEK GÖREV: ERP menüsüne GitHub Deneme sayfası ekleyen değişikliği gözden geçirmek. İnceleme sırasında yalnızca ilgili dosyalar ve test kanıtı kullanılacak.',
          task: 'İnceleme için gerekli diff ve test çıktısını iste. Kod sağlanmadan bulgu uydurma. Kod geldiğinde davranış hatası, güvenlik, erişilebilirlik ve bakım risklerini dosya ve yeniden üretme adımıyla sırala.',
          success: 'Her bulgu sağlanan koda dayanır; varsayımlar açıkça ayrılır; incelemenin sınırı belirtilir.' },
        { id: 'security', title: 'ERP güvenlik kontrol planı', path: 'skills/security-and-hardening/SKILL.md', blob: true,
          context: 'ÖRNEK KAPSAM: GitHub Pages üzerindeki statik ERP ekranı ve gelecekte bağlanabilecek API. Gerçek kullanıcı kaydı veya anahtar sağlanmadı.',
          task: 'İstemcide anahtar saklama, yetkilendirme, kişisel veri, dış bağlantılar ve kullanıcı girdisi için kontrol planı oluştur. İncelenmeyen sistemi güvenli ilan etme. Gerekli kanıtları ve olası düzeltmeleri belirt.',
          success: 'Gizli anahtarın tarayıcıya konmaması; doğrulanmayan kontrollerin tamamlandı sayılmaması.' }
      ]
    },
    {
      id: 'plugins', number: '05', name: 'agents', owner: 'wshobson', official: false,
      type: 'Geliştirici eklentileri', areas: ['yazilim'], effort: 'İhtiyaca göre tek eklenti',
      description: 'JavaScript, Python, hata ayıklama, altyapı, test ve güvenlik alanlarında seçilebilir eklentiler.',
      fit: 'ERP hatalarını çözme, API geliştirme ve gerekli testleri belirleme.',
      start: 'developer-essentials veya javascript-typescript ile başlayın. Araç uyumluluğunu README üzerinden kontrol edin.',
      cost: 'Eklentinin ajan, beceri ve komut desteği kullandığınız araca göre değişebilir.',
      pilots: [
        { id: 'debug', title: 'ERP hatası için çözüm planı', path: 'plugins/developer-essentials',
          context: 'ÖRNEK HATA BİLDİRİMİ: Mobilde bir menü öğesine dokununca beklenen ekran açılmıyor. Tarayıcı sürümü, konsol çıktısı ve ilgili kod henüz verilmedi.',
          task: 'Önce yeniden üretmek için eksik bilgileri iste. Ardından hatayı daraltma adımlarını ve düzeltmenin kabul ölçütlerini yaz. Kanıt yokken kök neden veya çözüm bulunduğunu iddia etme.',
          success: 'Hata yeniden üretilebilir; önerilen değişiklik küçük ve ilgili kapsamla sınırlıdır.' },
        { id: 'javascript', title: 'Yeni ERP modülü teknik planı', path: 'plugins/javascript-typescript',
          context: 'ÖRNEK İSTEK: Statik ERP içinde beş GitHub deposu, arama ve filtre, örnek görev metni ve tarayıcıda deneme kaydı. API bağlantısı bu kapsamda yok.',
          task: 'Mevcut mimariyi incelemek için gerekli dosyaları iste. Sonra küçük adımlı uygulama planı ve temel kabul kontrollerini çıkar. Gerekmedikçe yeni bağımlılık veya altyapı önerme.',
          success: 'Plan mevcut ERP ile uyumludur; ihtiyaç olmayan kurulum ve bağımlılıklar eklenmez.' }
      ]
    }
  ];

  const areaNames = { destek: 'Müşteri hizmetleri', pazarlama: 'Pazarlama', satis: 'Satış', finans: 'Finans', yazilim: 'ERP ve yazılım' };
  const storageKey = 'ototr-github-deneme-v1';
  const statuses = ['İncelenecek', 'Denenecek', 'Denendi', 'Uygun', 'Uygun değil'];
  const state = { repo: 'knowledge', pilot: 'complaint', query: '', area: '' };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const repoUrl = repo => `https://github.com/${repo.owner}/${repo.name}`;
  const pilotUrl = (repo, pilot) => `${repoUrl(repo)}/${pilot.blob ? 'blob' : 'tree'}/main/${pilot.path}`;
  const selected = () => sources.find(repo => repo.id === state.repo) || sources[1];

  function readRecords() {
    try {
      const records = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return records && typeof records === 'object' && !Array.isArray(records) ? records : {};
    } catch { return {}; }
  }

  function buildBrief(repoId, pilotId, branch, context) {
    const repo = sources.find(item => item.id === repoId);
    const pilot = repo?.pilots.find(item => item.id === pilotId);
    if (!pilot) throw new Error('Geçerli bir depo ve senaryo seçin.');
    return `OTOTR — ${pilot.title}\n\nŞube / kapsam: ${String(branch || 'Örnek şube').trim()}\nKaynak: ${pilotUrl(repo, pilot)}\n\nGÖREV\n${pilot.task}\n\nÖRNEK GİRDİ\n${String(context || pilot.context).trim()}\n\nKABUL ÖLÇÜTÜ\n${pilot.success}\n\nÇALIŞMA KURALLARI\n- Türkçe yaz; gerçek müşteri verisi veya gizli anahtar isteme.\n- Eksik bilgiyi belirt, varsayımı gerçek gibi sunma.\n- Harici sisteme yazma, müşteriye mesaj gönderme veya paylaşım yapma.\n- Sonucu insan incelemesine sun; uygulanmamış testi geçti sayma.\n- Yalnızca bu görev üzerinde çalış; ek ajan veya ücretli işlem başlatmadan önce onay iste.`;
  }

  function cards() {
    const query = state.query.toLocaleLowerCase('tr-TR').trim();
    const filtered = sources.filter(repo => (!state.area || repo.areas.includes(state.area)) &&
      `${repo.name} ${repo.owner} ${repo.description} ${repo.fit} ${repo.areas.map(area => areaNames[area]).join(' ')}`.toLocaleLowerCase('tr-TR').includes(query));
    return `<div class="gh-results" role="status">${filtered.length} / ${sources.length} kaynak gösteriliyor</div><div class="gh-catalog">${filtered.map(repo => {
      const record = readRecords()[repo.id];
      const status = statuses.includes(record?.status) ? record.status : statuses[0];
      return `<article class="gh-source" data-repository="${repo.id}">
        <div class="gh-source-top"><span class="gh-number">${repo.number}</span><span class="gh-badge ${repo.official ? 'gh-official' : ''}">${repo.official ? 'Anthropic · Resmî' : 'Topluluk'}</span></div>
        <div class="gh-owner">${repo.owner}</div><h3>${repo.name}</h3><p>${repo.description}</p>
        <div class="gh-tags">${repo.areas.map(area => `<span>${areaNames[area]}</span>`).join('')}</div>
        <div class="gh-fit"><strong>OTOTR’de ne işe yarar?</strong><p>${repo.fit}</p></div>
        <div class="gh-effort">${repo.effort}</div><div class="gh-card-actions"><button type="button" class="gh-button gh-button-primary" data-gh-prepare="${repo.id}">Deneme hazırla <span aria-hidden="true">↗</span></button><a class="gh-link" href="${repoUrl(repo)}" target="_blank" rel="noopener noreferrer">GitHub’da aç ↗</a></div>
        <div class="gh-record-tag">Deneme durumu <span>${escape(status)}</span></div>
      </article>`;
    }).join('')}</div>${filtered.length ? '' : '<div class="gh-empty">Bu aramada kaynak bulunamadı. Aramayı veya alan filtresini değiştirin.</div>'}`;
  }

  function trial() {
    const repo = selected();
    const pilot = repo.pilots.find(item => item.id === state.pilot) || repo.pilots[0];
    state.pilot = pilot.id;
    const record = readRecords()[repo.id];
    return `<div class="gh-trial-heading"><div><div class="gh-eyebrow">İKİNCİ ADIM</div><h3 id="gh-trial-title">OTOTR için bir deneme hazırlayın</h3><p>Kaynağı seçin, örnek görevi düzenleyin ve kullandığınız yapay zekâ aracında deneyin.</p></div><span class="gh-badge">Görev taslağı</span></div>
      <div class="gh-trial-columns"><form id="gh-brief-form" class="gh-form">
        <div class="gh-fields"><label for="gh-repo">Kaynak<select id="gh-repo">${sources.map(item => `<option value="${item.id}" ${item.id === repo.id ? 'selected' : ''}>${item.owner}/${item.name}</option>`).join('')}</select></label>
        <label for="gh-pilot">Deneme senaryosu<select id="gh-pilot">${repo.pilots.map(item => `<option value="${item.id}" ${item.id === pilot.id ? 'selected' : ''}>${item.title}</option>`).join('')}</select></label></div>
        <label for="gh-branch">Şube / kapsam<input id="gh-branch" value="Nilüfer · örnek deneme" maxlength="120" required></label>
        <label for="gh-context">Örnek girdi<textarea id="gh-context" rows="5" maxlength="6000" required>${escape(pilot.context)}</textarea></label>
        <div class="gh-setup"><strong>Nasıl başlanır?</strong><p>${repo.start}</p><p>${repo.cost}</p><a class="gh-link" href="${pilotUrl(repo, pilot)}" target="_blank" rel="noopener noreferrer">İlgili ajanı / örneği aç ↗</a></div>
        <button type="submit" class="gh-button gh-button-primary">Görev metnini oluştur <span aria-hidden="true">→</span></button>
      </form><div class="gh-output"><label for="gh-output">Hazır görev metni</label><textarea id="gh-output" rows="15" readonly placeholder="Soldaki örneği düzenleyip görev metnini oluşturun."></textarea>
        <div class="gh-output-actions"><button type="button" class="gh-button" id="gh-copy" disabled>Kopyala</button><button type="button" class="gh-button" id="gh-download" disabled>Metni indir</button></div>
        <p class="gh-honesty">Bu sayfa görev metni hazırlar; ajan çalıştırmaz ve API’ye bağlanmaz. Kopyaladığınız metni, ilgili kaynakla yapılandırılmış aracınızda denemeniz gerekir.</p><div id="gh-brief-status" class="gh-status" role="status" aria-live="polite"></div>
      </div></div>
      <div class="gh-notebook"><div><h4>Deneme notunuz</h4><p>Seçili kaynak için durum kaydedilir. Kayıtlar yalnızca bu tarayıcıda saklanır; cihazlar arasında paylaşılmaz. Müşteri bilgisi eklemeyin.</p></div>
        <form id="gh-record-form"><label for="gh-record-status">Durum<select id="gh-record-status">${statuses.map(status => `<option ${record?.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></label><label for="gh-note">Sonuç / sonraki adım<textarea id="gh-note" rows="2" maxlength="800" placeholder="Örn. Yanıt dili uygun; fiyat sorularında şubeye yönlendirme kontrol edilecek.">${escape(typeof record?.note === 'string' ? record.note.slice(0, 800) : '')}</textarea></label><button type="submit" class="gh-button">Notu kaydet</button><div id="gh-record-message" class="gh-status" role="status" aria-live="polite"></div></form>
      </div>`;
  }

  function page() {
    return `<div id="github-lab" class="gh-lab">
      <section class="gh-hero"><div class="gh-hero-copy"><div class="gh-eyebrow">OTOTR · AJAN LABORATUVARI</div><h2>GitHub Deneme<span>Hazır kaynaklardan, işe yarayan pilotlara.</span></h2><p>Beş açık kaynak deposunu keşfedin. OTOTR’ye uygun bir görev seçin, örnek veriyle deneyin ve sonucunu not edin.</p><button type="button" class="gh-button gh-button-light" data-gh-start>İlk denemeyi hazırla <span aria-hidden="true">→</span></button></div><div class="gh-hero-side"><span class="gh-orbit" aria-hidden="true">&lt; / &gt;</span><div><strong>5 kaynak · 10 senaryo</strong><span>Müşteri hizmetleri, pazarlama, finans ve ERP</span></div><div class="gh-hero-state"><span aria-hidden="true"></span>Keşif ve deneme hazırlığı</div></div></section>
      <aside class="gh-recommendation"><div class="gh-recommend-icon" aria-hidden="true">↗</div><div><strong>Nereden başlayalım?</strong><p>Hızlı bir iş denemesi için <b>knowledge-work-plugins / müşteri destek</b>; ERP’ye çalışan bir asistan geliştirmek için <b>claude-quickstarts</b>. Yazılım kalitesi için <b>agent-skills</b> ve <b>wshobson/agents</b>.</p></div></aside>
      <section aria-labelledby="gh-catalog-title"><div class="gh-section-heading"><div><div class="gh-eyebrow">BİRİNCİ ADIM</div><h3 id="gh-catalog-title">Kaynakları karşılaştırın</h3></div><span class="gh-verified">Kaynak kontrolü · 16 Aralık 2026</span></div>
        <div class="gh-filters"><label for="gh-search"><span>Kaynak ara</span><input type="search" id="gh-search" value="${escape(state.query)}" placeholder="Depo, konu veya kullanım alanı…" maxlength="100"></label><label for="gh-area"><span>OTOTR kullanım alanı</span><select id="gh-area"><option value="">Tüm alanlar</option>${Object.entries(areaNames).map(([id, name]) => `<option value="${id}" ${state.area === id ? 'selected' : ''}>${name}</option>`).join('')}</select></label></div>
        <div id="gh-cards">${cards()}</div>
      </section><section id="gh-trial" class="gh-trial" aria-labelledby="gh-trial-title">${trial()}</section>
      <footer class="gh-footer"><strong>Açık kaynak kod, ücretsiz model kullanımı anlamına gelmez.</strong><span>Depoların güncel kurulum, lisans ve araç uyumluluğu koşullarını kendi sayfalarından kontrol edin. API veya abonelik maliyeti doğabilir. Yıldız ve ajan sayıları değiştiği için bu sayfada sabitlenmedi.</span><span>Bu sayfadaki girdiler örnektir. Kaynak bağlantısı açmak kurulum yapmaz; hiçbir müşteri veya ERP verisi otomatik aktarılmaz.</span></footer>
    </div>`;
  }

  function updateTrial() {
    const target = document.getElementById('gh-trial');
    if (target) target.innerHTML = trial();
  }

  function updateCards() {
    const target = document.getElementById('gh-cards');
    if (target) target.innerHTML = cards();
  }

  document.addEventListener('input', event => {
    if (event.target.id === 'gh-search') { state.query = event.target.value; updateCards(); }
    if (['gh-context', 'gh-branch'].includes(event.target.id)) {
      document.getElementById('gh-output').value = '';
      document.getElementById('gh-copy').disabled = true;
      document.getElementById('gh-download').disabled = true;
      document.getElementById('gh-brief-status').textContent = 'Girdi değişti. Görev metnini yeniden oluşturun.';
    }
  });

  document.addEventListener('change', event => {
    if (event.target.id === 'gh-area') { state.area = event.target.value; updateCards(); }
    if (event.target.id === 'gh-repo') { state.repo = event.target.value; state.pilot = ''; updateTrial(); }
    if (event.target.id === 'gh-pilot') { state.pilot = event.target.value; updateTrial(); }
  });

  document.addEventListener('submit', event => {
    if (event.target.id === 'gh-brief-form') {
      event.preventDefault();
      const output = buildBrief(state.repo, state.pilot, document.getElementById('gh-branch').value, document.getElementById('gh-context').value);
      document.getElementById('gh-output').value = output;
      document.getElementById('gh-copy').disabled = false;
      document.getElementById('gh-download').disabled = false;
      document.getElementById('gh-brief-status').textContent = 'Görev metni hazır. Bu işlem ajan çalıştırmadı.';
    }
    if (event.target.id === 'gh-record-form') {
      event.preventDefault();
      try {
        const records = readRecords();
        records[state.repo] = { status: document.getElementById('gh-record-status').value, note: document.getElementById('gh-note').value.slice(0, 800) };
        localStorage.setItem(storageKey, JSON.stringify(records));
        document.getElementById('gh-record-message').textContent = 'Deneme notu bu tarayıcıya kaydedildi.';
        updateCards();
      } catch { document.getElementById('gh-record-message').textContent = 'Tarayıcı kaydı engelledi. Notunuzu başka bir yere kopyalayın.'; }
    }
  });

  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-gh-prepare], [data-gh-start], #gh-copy, #gh-download');
    if (!button || !button.closest('#github-lab')) return;
    if (button.hasAttribute('data-gh-prepare') || button.hasAttribute('data-gh-start')) {
      if (button.dataset.ghPrepare) { state.repo = button.dataset.ghPrepare; state.pilot = ''; updateTrial(); }
      document.getElementById('gh-repo').focus({ preventScroll: true });
      document.getElementById('gh-trial').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
    if (button.id === 'gh-copy') {
      const output = document.getElementById('gh-output');
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(output.value);
        document.getElementById('gh-brief-status').textContent = 'Görev metni kopyalandı.';
      } catch {
        output.focus(); output.select();
        document.getElementById('gh-brief-status').textContent = 'Otomatik kopyalama engellendi. Seçili metni Ctrl+C veya telefonun kopyalama menüsüyle kopyalayın.';
      }
    }
    if (button.id === 'gh-download') {
      const url = URL.createObjectURL(new Blob([document.getElementById('gh-output').value], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url; link.download = `ototr-${state.repo}-${state.pilot}-deneme.txt`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      document.getElementById('gh-brief-status').textContent = 'Görev metni indirmeye hazırlandı.';
    }
  });

  window.OTOTR_GITHUB_LAB = { page, buildBrief };
})();
