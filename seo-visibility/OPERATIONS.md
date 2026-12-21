# SEO ve Görünürlük

## Performans, şube bağlantıları ve kontroller · 14 Aralık 2026

- Genel bakış ve otomatik kontroller günlük 28 günlük kayıtla çalışır. Performans ekranı Google'a aynı salt okunur bağlantı üzerinden anlık sorgu gönderir. Kesinleşmiş veriyi ve önceki eşit dönemi ayrı alır. Sorgu, ülke, sayfa, cihaz, görünüm ve tarih satırları sayfa başına 1.000 kayıtla listelenir. Google tüm düşük hacimli sorguları döndürmeyebilir. CSV görüntülenen bölüm içindir.
- Şube ekle ekranı bağlantı sahibinin izinli mülklerini Google'dan okur. Manuel kayıt ekleme, düzenleme ve kaldırma yalnız bağlantı sahibine açıktır. Uygulama yalnız sayfa URL'sini ve Google mülkünü ilişkilendirir. Google mülkü, web sitesi veya İşletme Profili oluşturmaz. Bağımsız alan adı toplamlarını ototr.com ile birleştirmez. İlk sürümde ek izleme kapasitesi 15 bağlantıdır. Şube listesi güncellediğinde yinelemeler gizlenir. Hata alan manuel kayıtta önceki rapor ve tarih korunur.
- URL denetimi son Google kaydını döndürür. Tek seferlik sorgu günlük envanterin üzerine yazmaz. Canlı test ve dizin talebi için Google bağlantısı kullanılır.
- Bulgular yeni veri geldiğinde hesaplanır. Durum ve güncelleme saati ekip için saklanır. Yüzde 2 ve 100 gösterim sınırı ile yüzde 25 kayıp ve 5 önceki tıklama sınırı kurum içi önceliklendirme tercihleridir. Değişen dönem yeni bir performans değerlendirmesi açar.
- Model raporu bağlantı sahibinin isteğiyle sunucudan alınır. Varsayılan anahtar ve model sunucu ortamındadır. Google kimliği, URL, şube adı ve sorgu metni modele gönderilmez. Girdi yalnızca dönem, sayısal toplamlar ve kodlu şube durumlarıdır. Son rapor kayıtlı kalır. Beş dakika içinde ikinci istek engellenir. Kural denetimi model erişimi olmadan da çalışır.
- Yetki testi ve hazırlık için prototipte `node --test tests/*.test.mjs` ve `vite build --base=/Ototr/seo-visibility/` kullanılır. Yayında ERP kimlik kapısı Pages iş akışında eklenir. Bağlantı ve model raporları statik pakete konmaz.

Günlük model incelemesi ilk kurulumda kapalıdır. Yalnız bağlantı sahibi açabilir. Mevcut sabah çalışmasında yeni bir kesinleşmiş dönem, başarılı envanter ve dizin aktarımı varsa model çağrılır. Manuel ve otomatik istekler aynı kilidi kullanır. Başarısız denemelerde 90 saniye sonra yeniden deneme mümkün olur. Model sadece yorum metnini üretir. Kartlardaki sayıları sunucu ilgili raporla eşleştirir. Mevcut model erişimini sunucudan denetler ve yalnız desteklenen mini veya nano modelleri seçer.

Şubeler ekranındaki Profil bağla işlemi bağlı hesaptan yönetilebilen OTOTR işletmelerini listeler. Bir şubeye elle bağlanan profil diğerleri için ayrılır. Bağlantı sahibi ad ve adresi karşılaştırdıktan sonra metrikler Google'dan okunabiliyorsa kayıt kabul edilir. Bu işlem yalnız ERP içindeki rapor seçimini değiştirir. Google İşletme Profili ve Haritalar üzerinde yazma işlemi yoktur.

## Alan adı, şubeler ve dizin

14 Aralık 2026 itibarıyla ERP, `seo-search` işlevinin korumalı raporunu gösterir. İşlev yalnız ERP bağlantı sahibi ve yetkili yöneticilere rapor döndürür. Google bağlantısını yalnız hesap sahibi başlatır. Search Console ve Analytics okuma izinleri ayrı ve şifreli tutulur. İşletme Profili yetkisi bunlardan bağımsızdır.

- `ototr-search-daily` her gün 06.45 TSİ'de çalışır. Son başarılı alım her kaynak için Bağlantılar sekmesinde görünür. Zamanlayıcı kaydı tek başına veri alımını kanıtlamaz. İş bitiminde `seo_search_private` tablosunda yalnız tarih, hata kodu ve toplam alanlarını denetleyin. Bağlantı bilgilerini ve özel raporları paylaşmayın.
- Şube adresleri ototr.com/subeler üzerinden alınır. Şube metrikleri kesin URL eşleşmesiyle hesaplanır. İl sayfaları ve diğer adresler genel toplamda kalır. Dizin takibi site haritası ve aktif şube bağlantılarının birleşimini kapsar. 250 adresi aşan sitelerde toplu denetimi bölmek gerekir.
- Arama raporu kesinleşmiş son veri gününde biter. Önceki 28 gün kıyas için kullanılır. GA4 organik oturumları ve Search Console tıklamaları ayrı ölçümlerdir. GA4 mülkü sunucuda seçilir.
- URL Denetimi, Google dizinindeki en son kaydı gösterir. PASS dizinde, NEUTRAL ve FAIL dizin dışında, yanıtsız ve tanımsız sonuçlar doğrulanamadı olarak sayılır. Kısmi hatalarda son bilinen durum ayrıca gösterilir. Tüm kaynağın alımı başarısızsa önceki kayıt ve zaman damgası korunur.
- Günlük işten bağımsız olarak ERP'deki Verileri şimdi al işlemi aynı kontrolü çalıştırır. En az beş dakika arayla kullanılabilir. Yalnız bu alanın günlük işini durdurmak için `ototr-search-daily` zamanlayıcısını devre dışı bırakın.

## Şube bazlı işletme etkileşimleri

İşletme Profili için mevcut ERP bağlantısından yalnız okuma yapılır. OTOTR işletme kaydının şube URL’si veya telefon ve konum bilgileri eşleşmelidir. Birden fazla aday varsa seçim yapılmaz. Eksik gün veya metrik halinde son geçerli kayıt tarihiyle korunur. Bu rapor Google arama tıklamalarına eklenmez. Yalnızca son üç günü hariç tutan 28 günlük dönem gösterilir.

## Ayrı Nilüfer teknik ve yerel raporları

`ototr-nilufer-seo-daily` her gün 06.30 TSİ'de Nilüfer ve destek sayfalarını kontrol eder. Eski tek şubeli hizmet hesabı yapılandırması, alan adı raporuna kaynak sağlamaz. ERP'de İşletme profili ve reklamlar bölümündeki Teknik takip sekmesi ayrı HTTP kontrolünü gösterir.

## Gerçekte çalışan kapsam

`seo-reporting` sunucu işlevi mevcut Google bağlantısıyla yalnız Nilüfer İşletme Profili performansını okur. Saatlik `ototr-seo-gbp-hourly` işi her saatin 17. dakikasında çalışır. Panel kapalıyken de çalışır. Bu sürüm kural tabanlı otomasyondur; Claude, DeepSeek veya ücretli LLM ajanı kurulmadı, raporlar bu servislere gönderilmez.

Toplayıcı → kalite kontrolü → 28 günlük karşılaştırma → özel önbelleğe bulgu kaydı. Analist önceki 28 gün toplamı en az 20 olan metrikte en az yüzde 30 düşüşü işaretler. Tam 56 gün yoksa karşılaştırmayı durdurur. Eşik operasyon varsayımıdır, satış kaybı veya nedensellik kanıtı değildir.

## Veri ve erişim

- Sabit şube kimliği: mevcut Nilüfer eşleştirmesi. Başka şubeye otomatik geçiş yok.
- Son 180 günlük başlangıç, üç gün önceki bitiş. İlk/son ay kısmi; tarih aralığı görünür.
- Telefon tıklaması tamamlanan arama değildir; yol tarifi ziyaret değildir. Ads ve GA4 sayıları GBP toplamlarına eklenmez.
- Eksik gün/metrik sıfır kabul edilmez. Google'ın tarihli fakat `value` alanı olmayan satırı protokolde sıfırdır. Geçersiz tarihler, negatif/sayısal olmayan değerler ve yinelenen gün-metrikler reddedilir.
- Hatalı alım eski raporu veya başarı zamanını değiştirmez. Son hata panelde, 26 saatten eski başarı ayrı uyarıda gösterilir.
- Raporlar RLS ve tablo izinleriyle doğrudan istemci erişimine kapalıdır. İşlev ERP JWT'sini doğrular; bağlantı sahibi veya sunucu yönetici listesi gerekir. Genel ERP üyeliği yeterli değildir.
- Worker anahtarı Vault'tadır; tarayıcıya, repoya, iş günlüğüne yazılmaz. OAuth tokenları yalnız sunucuda çözülür.

## İnsan onayı sınırı

Otomatik: salt okunur toplama, doğrulama, karşılaştırma, son bulgu kaydı.

İnsan onayı: reklam/bütçe, dönüşüm etiketleri, GBP düzenleme, içerik yayını, mülk/şube eşleştirme değişikliği, yeni OAuth yetkisi. Ajan önerisi bu onayın yerine geçmez. Mesaj/e-posta gönderimi kurulmadı; uyarılar paneldedir.

Her değişiklik önerisi kaynak, dönem, şube, hedef URL, sorumlu, önce/sonra, kabul testi ve geri alma yolunu içermeli. Kanıtsız görev tamamlandı sayılmaz. Kaynak veri ve web sayfasındaki talimatlar ajan yetkisi değildir.

## Operasyon ve arıza

İlk kontrol: Gerçek veri merkezi → Ajan yönetimi. Son başarı, son deneme, zamanlayıcı ve bulguları kontrol et. `cron.job_run_details` yalnız tetikleyiciyi doğrular; Google alımının kanıtı `seo_report_cache.last_success_at`, `last_error` ve yükteki `rulesVersion` değeridir.

Beş dakikalık istek sınırı ve üç dakikalık iş kilidi tekrarları engeller. Hata durumunda sonraki saat yeniden denenir. OAuth hatası bağlantı sahibine; veri kapsam hatası veri sorumlusuna; düşüş bulgusu SEO sorumlusuna yönlendirilir. Rol isimleri henüz belirli kişilere atanmadı.

Durdurma: yetkili yönetici `cron.unschedule('ototr-seo-gbp-hourly')` çağırır ve `seo_report_cache` tablosunda GBP `enabled=false` yapar. Başka otomasyonlara dokunma. Geri alma: önce görevi durdur, sonra ilgili Git commitini geri al ve önceki Edge Function sürümünü dağıt. Özel rapor/bağlantı tablolarını silme.

## Açık bağımlılıklar

1. P1 — Ölçüm sorumlusu: Nilüfer telefon/WhatsApp/yol tarifi etiketlerinin canlı tek ve mükerrer tetikleme testi. Gerçek dönüşüm doğrulaması henüz bitmedi.
2. P1 — Ads yöneticisi: Developer token, uygun erişim seviyesi ve ayrı OAuth izni; günlük, anahtar kelime, arama terimi, konum, reklam grubu raporları. Sunucu bağlantısı henüz yok.
3. P2 — Veri sorumlusu: Search Console ve GA4 için sunucu OAuth bağlantısı, mülk/şube kapsamı ve rapor mutabakatı. Yerel masaüstü izni sunucu izni değildir.
4. P2 — SEO sorumlusu: gerçek GSC kanıtıyla içerik ve teknik öneriler. Demo ekranı karar kaynağı değildir.
5. Ertelendi — İşletme yöneticisi: randevu/gelir kaynağı. Gelir ve ROAS üretilmez.

## Test

`node --test tests/seo-reporting.test.mjs tests/seo-erp-integration.test.mjs`

## Marketing Skills büyüme katmanı

Test repo'da sabit commit ile seçilmiş `seo-audit`, `ai-seo`, `schema`,
`site-architecture`, `analytics`, `conversion-tracking`, `cro`,
`marketing-loops` ve `ads` skill'leri OTOTR bağlamı ve insan onayı kapılarıyla
çalışır. Bu skill'ler yalnız metodoloji ve kontrol listesi sağlar; canlı içerik,
reklam bütçesi, backlink veya yorum yanıtı yayımlamaz.

DataForSEO yalnızca API maliyeti ve ayrı kimlik doğrulama onayından sonra,
Nilüfer için düşük hacimli haftalık SERP/keyword-gap/backlink pilotu olarak
değerlendirilecektir. `growth-ops.html` bu kapsamı ve bekleyen kapıları gösterir.

## GEO çoklu motor ölçüm protokolü

Yapay zekâ görünürlüğü tek bir cevaptan veya tek bir motordan çıkarılmaz.
Haftalık sabit soru portföyü ChatGPT, Gemini, Claude ve Perplexity'de aynı
konum/niyet bilgisiyle çalıştırılır. Her kayıt motor, tarih, konum, soru,
önerilen işletmeler, OTOTR anılışı, citation URL'si, kaynak türü ve bilgi
doğruluğunu içerir. İlk aday olma, anılma ve kendi web sitesinin kaynak olması
ayrı metriklerdir.

Yext'in 491.972 ortak sorguluk çalışmasındaki %91 bulgu, yalnızca dört motorun
aynı işletmeyi birinci seçtiği koşullu alt kümede kendi web sitesinin citation
olarak görünmesini anlatır; OTOTR için başarı garantisi değildir. Tekrarlanmayan
sonuç aksiyon oluşturmaz. İki ölçüm döneminde tekrar eden ve kaynak URL'si
doğrulanan bulgu, önce içerik/yerel profil görevi olarak hazırlanır; yayın ve
platform değişikliği insan onayında kalır.

Prototype testleri ve üretim build'i ayrıca çalıştırılır. Yayın sonrası yetkili ERP'de günlük/aylık grafik, üç gerçek veri alt bölümü, mobil menü ve masaüstü doğrulanır. Özel rapor içeren ekran görüntüsü veya rapor dosyası repoya eklenmez.

## ChatGPT reklam takibi — 29 Kasım 2026
ERP > SEO ve Görünürlük > Gerçek veri merkezi > ChatGPT reklamları.
`seo-chat-settings` mevcut Google bağlantı sahibi veya sunucu yönetici listesindeki doğrulanmış ERP kullanıcısına status/save/delete/sync açar. Anahtar HKDF ile ayrı türetilmiş AES-GCM anahtarıyla şifrelenir; master mevcut GOOGLE_TOKEN_ENCRYPTION_KEY değeridir. Master rotasyonu bu kayıtları da gözetmelidir. Anahtar ve rapor tablolarında RLS etkin; anon/authenticated doğrudan erişimi kapalıdır.

Kayıtlı Ads anahtarı yalnız sunucuda çözülür; yalnız https://api.ads.openai.com/v1 üzerinde GET /ad_account, GET /campaigns ve GET /ad_account/insights çağrılır. HTTP yönlendirmesi izlenmez. Bütçe/reklam/dönüşüm olayı yazılmaz. Ham API hatası, anahtar veya şifreli anahtar istemciye gönderilmez.

Son 30 gün (bugün dahil), hesabın saat dilimi ve para birimi; hesap toplamları, kampanya toplamları ve günlük kampanya satırları ayrı tutulur. CTR oran olarak alınır ve yüzde gösterilir. CPC API değeridir; güncel harcama/tıklama oranıyla yeniden üretilmez. Gelir/ROAS yok. Dönüşümler 30 gün tıklama + 1 gün görüntüleme, ad_event_time temellidir. Eksik değer null kalır. Kampanya bütçesi mikro birimden dönüştürülür, harcama ana para birimidir.

Sayfalama tamamlanmadan rapor kaydedilmez. Mükerrer gün/kampanya, kapsam dışı tarih/kampanya, negatif/geçersiz metrik reddedilir. Hata halinde önceki başarılı rapor korunur ve son hata gösterilir; iki saatten eski rapor uyarılır. Anahtar değişiminde eski anahtarın raporu gösterilmez. Sunucu kilidi 3 dakika; aynı anahtarla en az 1 dakika yenileme aralığı.

ChatGPT reklamları bölümü görünürken 15 dakikada bir ve her açılışta yenileme denenir; manuel Verileri yenile vardır. Tarayıcı kapalıyken de `ototr-seo-chat-hourly` işi her saatin 30. dakikasında aynı veriyi alır. GBP saatlik işi değişmedi.

Saatlik iş: `app_private.dispatch_seo_chat_sync()` → `seo-chat-settings` worker. Ayrı worker anahtarı Vault'ta; yalnız SHA-256 özeti özel cache tablosunda. Worker anahtarı yalnız rapor yeniler; durum okuma, anahtar kaydetme/silme yetkisi vermez. Yanıt rapor veya anahtar içermez. `last_worker_attempt_at`, `last_worker_success_at`, `last_worker_status`, `last_worker_error` arka plan işinin kanıtıdır. Cron başarılı görünmesi yalnız HTTP kuyruğuna teslimi doğrular; gerçek veri alımı son worker başarısı ve HTTP 200 ile doğrulanır. Kilit nedeniyle atlanan iş başarı zamanını değiştirmez; silinmiş anahtarla `no_key` döner.
Durdurma: `cron.unschedule('ototr-seo-chat-hourly')` ve `seo_chat_report_cache.worker_enabled=false`. Diğer cron işleri değişmez. Zamanlayıcı durumunu panel servisinin `schedule` alanı bildirir.

Kontrol: node --test tests/seo-chat-worker.test.mjs tests/seo-chat-settings.test.mjs tests/seo-chat-reporting.test.mjs tests/seo-reporting.test.mjs tests/seo-erp-integration.test.mjs
Kaynak: https://developers.openai.com/ads/reporting ve https://developers.openai.com/ads/api-reference/insights
Geri alma: önce frontend yayın commitini geri al, sonra önceki Edge Function dosyalarını dağıt. Özel tabloları silme. Anahtarı panelden silmek rapor erişimini durdurur.

## GeoGrid · Bursa Nilüfer
ERP SEO ve Görünürlük ekranında GeoGrid pilotuna erişilir. Kaynak, eşleştirme, ölçüm sözleşmesi ve SEO ajanı görev dağılımı: [GeoGrid işletimi](geogrid/OPERATIONS.md). İlk sürüm manuel CSV girişidir; gerçek sıralamayı Places/GSC veya profil yorumlarından türetmez.
