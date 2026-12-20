# OtoTR — içerik geçişi ve organik büyüme / 20.12.2026

## Sürüm kapsamı ve doğrulamaları
- Kaynak canlı sitenin sitemap envanterindeki 37 URL'nin tümü yerel statik karşılıklarıyla korunmuştur. 12 eski makale tam gövde, kaynakça bağlantıları, özgün tablo ve görselleriyle, 6 yeni rehberle birlikte 18 yazı olarak derlenir. 5 kategori, yazar, kurumsal metinler, KVKK, gizlilik, çerez, güvence, SSS, paket kapsamı, şehir ve üç şube sayfası yereldir.
- 30 kaynak raster görseli yerel varlıklar olarak kopyalandı. Aktarılan HTML'de eski alan adına yönlenen içerik bağlantıları ve uzak görsel kaynakları kaldırıldı. Gerçek kaynakça, Whatsapp, harita ve sosyal bağlantılar korunur. E-posta alan adı, production canonical, sitemap ve yapılandırılmış veride alan adı kasten korunur. CMS'nin OtoTR'ye ait Supabase public content uç noktası kalır, eski içerikler onun yanıtına bağlı değildir; eski domain görselleri yerel eşlemeden çözülür.
- 3 şube ile 2 il, özel açıklama ve başlıklar; NAP, çalışma saati, konum, şube araması ve WhatsApp. Yerel işletme/BlogPosting/Organization/BreadcrumbList şemaları. Makalelerde kalıcı URL, özgün başlık, açıklama, görsel ve tarih, yazar bilgisi. 43 indexlenebilir kanonik aday URL. Rehberler, kategori ve yazar sayfaları dahili bağlantılı.
- Önizleme sahibi ile sınırlı ve her sayfa noindex. Canlı site veya Google Search Console değişmedi. 
- Testler: node web-v2/build.mjs; node web-v2/check.mjs; node web-v2/check-migration.mjs; node web-v2/check-theme.mjs. 89 HTML, 4578 referans, 174 JSON-LD, 18 yazı, 37 eski adres, 43 sitemap, 9 tema görünümü. 
- Kaynak metinlerinin hukuki/ticari beyanları aktarıldı; gerçek politika, garanti, paket kapsamı, fiyat, adres ve güncel şube faaliyeti sahibi tarafından doğrulanmalı. Yeni randevu ve franchise ön başvuru ekranları WhatsApp talebi oluşturur (takvimde kesinleşen rezervasyon veya ERP kaydı değildir). Gelen özel QR/rapor URL'leri ve güvenli rapor doğrulama eski PHP sunucusuna bağlıdır; özel müşteri raporları bu statik projeye aktarılmamıştır. Kesin takvim, form kayıtları ve rapor doğrulama entegrasyonu üretim geçişi öncesi zorunlu, ototr.com eski sunucusu kapatılmamalıdır. 
- Eski PHP uçları: appointment-availability.php, form-handler.php (reCAPTCHA, sunucu kontrolleri); POST /rapor-sorgula#sonuc. Özgün servis kaynak kodu, veritabanı, korumalı rapor dosyaları ve anahtarlar olmadan bu işlemler taşınmış sayılamaz. Test sırasında canlı kayıt oluşturulmadı.

## Yayına geçiş kontrol listesi (henüz uygulanmadı)
1. Paket/garanti/KVKK ve üç şubenin NAP verisini güncel ERP/GBP kayıtları ile doğrula.
2. PHP servisleri ve özel rapor URL'leri için güvenli backend'i yeni hostingde tut veya güvenli ters proxy/ayrı köken üzerinden bağla. Randevu müsaitlik, çakışma, onay, hatalar, spam koruması, form kaydı ve rapor/QR gerçek verisiyle yetkili test.
3. Mevcut site/veritabanı/yüklemeleri yedekle, geri dönüş planı, TLS ve DNS hazırlığı. URL'lerin bire bir çalıştığını doğrula; gerekiyorsa tek adımlı 301 eski URL → tam eşleşen yeni URL; zincir, toplu anasayfa yönlendirmesi, soft 404 yok. Canonical/sitemap yönlendirme sonundaki gerçek URL ile eşleşmeli.
4. Üretim build: node web-v2/build.mjs --production; staging ortamında doğrula; sitemap.xml, robots.txt, self-canonical, indeksleme, mobil erişim, 404, HTTP durum testleri. Önizleme alternatifi /kiyi/ indeks dışı tutulmalı, tercih tek kanonik sayfa üzerinden çalışmalı.
5. Google Search Console: domain mülkiyeti, 43 URL sitemap, URL denetimi; indeksleme ve crawling raporları, 404, yönlendirme ve canonical hataları. Aynı domain kullanıldığı için adres değişikliği aracı gerekli değil. GA4 ve UTM/telefon/harita/randevu dönüşüm ölçümleri gizlilik/izinle kurulmalı.
6. GBP Nilüfer/İnegöl/Gebze: doğrulama, gerçek işletme adı ve doğru adres/telefon/saat, kategori, hizmetler, şubeye özel URL, güncel gerçek foto, doğal ve teşviksiz müşteri yorumu/yanıtı. Sürekli takip.
7. İçerik: Bursa Nilüfer oto ekspertiz, Bursa oto ekspertiz, İnegöl oto ekspertiz, Gebze oto ekspertiz ve Kocaeli oto ekspertiz kümeleri. Birincil arama niyeti için tek ana URL, yazılarla gerçek hizmet detaylarına bağla. Teknik içerikleri uzman kontrolüyle güncelle; kopya şehir sayfaları, anahtar kelime yığını, sahte yorum/rating ve garanti edilen sıralama yok. 
8. Core Web Vitals (gerçek kullanıcı LCP/INP/CLS), Lighthouse, mobil erişilebilirlik, iç bağlantı grafiği, dış bağlantı ve bozuk bağlantı izlemesi. Aylık GSC tıklama/gösterim, sorgu ve yerel GBP etkileşimleri; organik rakip karşılaştırması. Bu erişimler olmadan gerçek sıra ve yükseliş ölçülemez.

Google resmi rehberleri:
- https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes
- https://support.google.com/business/answer/7091?hl=tr
