# Ajan Ofisi — tek kat operasyon yerleşimi

29 Kasım 2026. Mevcut `index.html` üzerinde uygulanmıştır; ayrı bir prototip değildir.

## Birimler ve mevcut karşılıkları

| Sıra | İstasyon | Mevcut kimlik / kaynak |
| --- | --- | --- |
| Merkez | İK | HR; gm-ik ayrıntı ekranı |
| Merkez | Finans | FIN; Franchise–Finans teknik devir kayıtları |
| Merkez | Franchise Yönetimi | FRA; mevcut Franchise uzmanları ve dosyaları |
| Merkez | KPI ve Performans | PERF görünümü; kpi-performance.html üzerinden kaynaklı dönemsel KPI / hedef karşılaştırmaları; rapor üretmez |
| Koordinasyon | Raportör | GUARD görsel düğümü, mevcut RAP-01 kayıtları ve reporter.html korunur |
| Koordinasyon | Koordinatör | COO / COO-01; mevcut karar masası ve doğrulanmış devirler |
| Koordinasyon | Görev Ajanı | TASK görünümü; mevcut TASK2 özet API’si ve isler panosu |
| Günlük icra | Yorum Yönetimi | REV; mevcut canlı yorum inceleme ve onay paneli |
| Günlük icra | Ekspertiz Operasyonu | OPS; mevcut salt okunur ERP operasyon projeksiyonu |
| Günlük icra | Saha Satış | SALE; mevcut yetkili kullanıcı özet API’si |
| Günlük icra | Müşteri Şikayetleri | COM; mevcut gm-sikayet ekranı |
| Günlük icra | SEO, Web ve Ads | SEO; mevcut yerel görev deposu, SEO ölçümleri ve web yönetimi |

PERF ve TASK görünüm gruplarıdır. Yeni erişim rolü, ayrı uzman kadrosu veya arka plan ajanı oluşturmaz. Yerleşim yetki ve raporlama hiyerarşisini değiştirmez.

## Değişen dosyalar

- `index.html`: yeni yerleşim modülü ve stil bağlantıları.
- `office-stations-model.mjs`: 12 istasyon, mevcut kimlikler, bağlantılar, veri doğrulaması.
- `office-stations.mjs`: istasyon seçimi, sabit yan panel, görevler, ilerleme ve bağlantı durumu.
- `office-stations.css`: antrasit/kırmızı tema, masaüstü ve mobil düzen, klavye odağı.
- `office-operation-source.mjs`: mevcut ERP `ototr-operation-read` / `ototr-operation-snapshot` sözleşmesini kullanan salt okunur istemci.
- `office-handoff-model.mjs`, `office-handoffs.mjs`: yeni koordinatlar; yalnız doğrulanmış devirler; değişmeyen kayıtta DOM yenilemesi yok.
- `office-review-panel.mjs`: yeni istasyondan aynı canlı yorum panelini açma ve Koordinatöre dönüş.
- `assets/office-command-floor.png`: yerleşime özel görsel; logo ve tüm etiketler ayrı gerçek UI öğeleri.
- `office-reporter.mjs`, `reporter-model.mjs`, `reporter-ui.mjs`: mevcut dönemsel KPI verisini paylaşma ve kapsamlı hedef hesabını ortak kullanma.
- `tests/office-stations.test.mjs`: kimlik / bağlantı, gerçek sıfır, ERP yüzdesi, kaynak sınırları.

## Veri kuralları ve sınırlar

Genel rapor yüzdesi yalnız `erpProgress.pct` alanından alınır. Sayı olmayan, eksik veya 0–100 dışında kalan değer gösterilmez. Dört görevin ortalaması alınmaz. Gerçek 0, `%0` görünür.

Görev yüzdeleri mevcut `taskProgress` ile uygulanabilir zorunlu maddelerden hesaplanır. Kaporta ve Motor Mekanik paraleldir. Sunum ve Rapor Teslimi sondadır. Sunum/teslim olay kaydı yoksa veri yok gösterilir; baskıdan veya genel yüzde 100 olmasından teslim sonucu çıkarılmaz.

ERP operasyon verisi, kullanıcının açtığı mevcut ERP kaynak sekmesinden okunur. Kaynak penceresi, origin, istek kimliği, yanıt sırası ve 90 saniyelik tazelik denetlenir. Kaynak kapanırsa eski araç ve yüzdeler temizlenir. Testlerde gerçek ERP kaydı değiştirilmemiştir.

İK / şikayet tekil iş listeleri, Ads, kapsamı doğrulanamayan ağ / bölge hedefleri ofis panelinde hesaplanmaz. Dönemsel KPI ve şube hedefleri mevcut Raportör kaynağından gösterilir. Saha hedef kayıt sayısı başarı yüzdesi sayılmaz. TASK2 özet API’si kişi adlarını sunmaz. SEO yerel kayıtları açıkça yerel olarak işaretlenir. Yeni bağlantı veya ticari karar uydurulmaz.

## Kontroller

- 92 mevcut ve yeni model / koordinatör / yetki / navigasyon kontrolü geçti.
- Ekspertiz testleri ayrıca geçti: zorunlu madde hesabı, mevcut ERP yüzdesi, boş/kapanan kaynak, baskı/sunum sınırları.
- 1672, 1024 ve 390 piksel: 12 istasyon seçimi, sabit panel genişliği, mobil alt panel, yatay taşma yok, modal açılmıyor.
- İzole tarayıcı fixture: ERP protokolü, iki plaka, gerçek sıfır, yüzde 25→40 güncellemesi, 3/20 kaporta detayı, kaynak kapanınca temizleme.
- 1600 ve 390 piksel: mevcut yorum düzenleme, sürümlü kayıt, açık onay, taslak korunması ve iş devri okları regresyonu geçti. Tüm gönderimler taklit API’ye yapıldı; gerçek Google yayını yok.

## Görsel üretimi

Yerleşim görseli built-in ImageGen ile kullanıcının referansından üretildi. Özet üretim talimatı: aynı düz antrasit zeminde 4 arka masa, 3 orta istasyon ve 5 ön istasyon; ortada dairesel Koordinatör konsolu; yalnız ekspertiz liftinde mor ışık; yazısız/etiketsiz arka plan; merdiven ve yükseltilmiş platform yok. Resmi `ototr-official-logo.png` uygulamada duvar ve üst menüde ayrıca kullanılır. Kaynak görsel korunur.

## 29 Kasım 2026 — Gerçek 3D ofis (v2026.11.29.2)

- `office-command-3d.mjs` ve `office-command-3d.css`: yerel Three.js ile döndürülebilen tek katlı, 12 istasyonlu ofis. Resmi logo, dairesel Koordinatör konsolu, iki lift; mobil kısa adların tam karşılıkları erişilebilir istasyon dizininde korunur.
- `index.html`: yeni 3D varsayılan, resimli ofis yedek görünüm. WebGL açılamaz/kaybolursa otomatik resimli görünüm. Görünür sürüm etiketi eklenmiştir.
- Oklar yalnız mevcut `office-handoffs-updated` kaynağındaki doğrulanmış, güncel tekil devirlerden gelir. Kaynaktan hedefe hareket eder. Ok veya etiketi aynı mevcut iş panelini açar; tamamlanan/eski kayıtlar mevcut kaynak kurallarıyla kaldırılır. HTML referansının örnek trafiği veya yorumları aktarılmamıştır.
- Kontroller: 100 model/yetki/navigasyon testi başarılı. İzole Chromium ile 1672/1024/390 genişliklerinde 12 istasyon ve sabit panel; 1600/390 genişliklerinde iki doğrulanmış devir, doğru detay/yorum paneli, kayıt tamamlanınca ok temizleme; kamera döndürme, sıfırlama, yakınlaşma, görünüm değiştirme, WebGL kaybında yedek görünüm başarılı. Gerçek sistemde test yazması yapılmadı.
- Eksik veri bağlantıları önceki teslimdeki gibi açıkça belirtilir. 3D sahne temsili geometridir; çalışanların fiziksel hareketlerini veya otomatik iş tamamlamayı iddia etmez.

## KPI ve Performans ile görev ayrımı

- KPI ve Performans (PERF): kaynaklı hedef/gerçekleşen/sapma ve kapsam kontrolü; iyileştirme önerisi. Salt okunur görünüm; yeni uzman veya yetki değildir. Ekranı `kpi-performance.html` ve ofis KPI panelidir.
- Raportör (RAP-01): birim bulgularını günlük/haftalık/aylık raporda birleştirme, eksik kanıtı belirtme, düzeltme sürümleri ve yönetim sunumu geçmişi. Ekranı `reporter.html` olarak kalır. KPI ölçümünü yeniden sahiplenmez veya hedefi değiştirmez.
- Koordinatör: analiz doğrulama, iç takip önceliği, düzeltme ve rapor sunum hazırlığı. Sami: işletme hedefi, bütçe, politika ve risk kabulü.
- Raportör yapılandırmasındaki mevcut hedef kayıtları ortak veri kaynağı olarak korunur; bu arayüz ayrımı yeni hedef yazma/onay yetkisi vermez. Eksik veya bayat veri karşılaştırma dışıdır.
