# OtoTR | Raportör ve ajan operasyon kontrolü
## Depo entegrasyonu

[Karar masası](../../ajan-ofisi/reporter.html) içindeki **Operasyon kontrolü** mevcut iki okumanın zamanlarını gösterir. Ek istek göndermez. Atanmış karar sahibi kısa özet görür. Ayrıntılı gösterim, zaten erişilebilen verileri kullanır ve yeni yetki vermez. Mevcut Raportör API yanıtında başarı ve hata zamanı yoksa bu alanlar doğrulanmamış kalır. Bitiş için 12 dakikalık eşik öneridir. Yorum ajanındaki 15 dk başarı ve 24 saat Google kontrolü ayrı hesaplanır. Okuma başarısızsa veya 90 sn boyunca yenilenmezse ilgili göstergeler geçersizleşir.

[Bağımsız örnek](OtoTR_Kontrol.html) yalnız kurgu kayıtlarla çalışır. Örnek atamalar, kararlar ve rol değişimleri ERP'ye gönderilmez. Aşağıdaki ayrıntılı iş kuralları ve SQL, ileride uygulanabilecek tasarımdır. SQL dosyası migration dizininin dışındadır. Mevcut yetki ve işlem kuralları değiştirilmedi.


**26 Aralık 2026 · Tasarım ve yerel doğrulama**  
Karar verilecek sayı için kaynağın zamanı ve kapsadığı dönem bilinmeli. Son yapılan işlem, en son başarılı işlem ve verinin yaşı aynı anda farklı sonuçlar verebilir. Bu paket hiçbir canlı sisteme bağlanmaz.

## Prototipi deneme

1. OtoTR_Kontrol.html dosyasını tarayıcıda aç. İnternet veya ERP oturumu gerekmez. Kaynaklar ve deponun ajan-ofisi/assets/ototr-official-logo.png görseli gömülüdür.
2. Koordinatör görünümünde **Açık hata** ve **Gecikme** kartlarına sırayla bas. Raportör her iki listede yer alır. Filtreyi temizle ve Yorum ajanını aç. 10.29 başarısının yanında 26 saat 10 dakikalık Google verisini gör.
3. **İş emirleri → Görevi ata → İncelemeyi kaydet → CEO kararına sun** yolunu izle. CEO görünümünde ikinci karar görünür. Örnek bir gerekçe girerek kararı kapat. Karar kaydı teknik arızayı kendiliğinden çözmez.
4. **Okuma hatası** örneği son doğru ekranı korur ve işlemleri kapatır. Temel senaryoya dönüşte aynı kayıtlar kalır. Planlı duraklama, toparlanma ve sıfırlama yeni örnek seti açar. Yeniden yükleme tüm yerel değişiklikleri siler.

Tüm saatler, olaylar, kişi yerine kullanılan ekipler, göstergeler ve şube sonuçları örnektir. Gerçek geçmiş, gerçek yetki ve üretim sağlığı ölçülmedi. Ekrandaki rol seçici iki görünümü denemek içindir. SQL taslağı kurulum dosyası değildir.

## Kaynak incelemesi

[24 Aralık performans değişikliği](https://github.com/samivolkan/Ototr/commit/28af9cabe88df4da65b792bc6735097e523a3894) tek SQL dosyasını değiştiriyor. office_reporter('read') ayarlarda satır kilidi almıyor. Diğer işlemlerde kilit korunuyor. Önceki max(end_time) yerine bitişi dolu kayıtlar içinde runid azalan sırada ilk kayıt alınıyor. Sıralama bitiş saatine göre yapılmıyor. Sonuç filtresi yok. Çalışmakta olan satır dışarıda kalıyor. Bu iyileştirmeyi ve eski tüketicilerin last_run anlamını koru.

26 Aralık incelemesinde varsayılan main dalından okunan [reporter-ui.mjs](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/reporter-ui.mjs) ile sabitlenen sürümün dosya özeti aynıydı. Git blob 6959509a1c9bd1b0cad3884ce8435dde5a7daac3. Aşağıdaki bağlantılar incelenen sürüme sabitlendi.

| Kod | Bulgular ve etkisi |
|---|---|
| [Arayüz, satır 10–11 ve 45–46](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/reporter-ui.mjs#L10-L11) | checked_at RPC kontrol anı. Görünür sekmede 30 sn aralıklı sessiz okuma var. Ayrıntı, düzenleme ve açık notlar okumayı erteleyebiliyor. Başarısız sessiz yenilemede önceki sonuç korunuyor. Son okuma zamanına ayrı uyarı eklenmeli. |
| [Arayüz, satır 20–36](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/reporter-ui.mjs#L20-L36) | Özet iş sırası, CEO kararları ve takip işlerini sayıyor. İlk altı öncelikli kayıt gösteriliyor. Ayarlar scheduler.active ve last_run kullanıyor. Pasif veya eksik durum aynı metne düşebiliyor. CEO ve koordinatör panelleri aynı sayfada. |
| [API](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/reporter-api.mjs) | office_reporter ve ayrı office_reporter_live_review çağrıları var. Mevcut yanıt kontrolü source, reports ve actions alanlarını kapsıyor. Sağlık şeması ayrıca doğrulanmalı. |
| [Dönem üretimi, satır 74–112](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/supabase/migrations/20261129155141_reporter_coordinator.sql#L74-L112) | Beş dakikalık reporter_tick uygun takvimi denetler. Aynı dönem zaten varsa yeniden üretmez. Etkin bölüm yoksa yeni rapor çıkmayabilir. Bir kontrolün başarılı olması günlük, haftalık ve aylık raporların teslim edildiğini göstermez. |
| [Yorum operasyon ekranı](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/review-operations.mjs#L36-L43) ve [çalışan izleme](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/office-worker.mjs) | İlkinde gecikme hata kontrolünden önce döner. İkincisinde ilk başarı bekleme hatayı gölgeleyebilir. Her bulgu bağımsız saklanmalı. |
| [Yorum otomasyonu](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/supabase/functions/_shared/review-automation.ts#L121-L124) ve [24 Aralık canlı rapor kuralı](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/supabase/migrations/20261224000200_coordinator_reviews_live_comment_reports.sql#L22-L59) | last_google_success_at ve last_success_at ayrı güncellenir. Canlı raporda 24 saat ve fresh kontrolü var. coverage complete iken fresh false olabilir. captured veya satır updated_at değeri tek başına Google okumasını doğrulamaz. |
| [Sunum ve karar](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/supabase/migrations/20261129175727_reporter_live_review_agent.sql#L93-L101) ve [delege inceleme](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/supabase/migrations/20261129191528_reporter_delegated_coordinator_review.sql) | İncelenen sunum kontrolünde hold için kapsam değerlendirilir. Güncellik ayrıca işlem anında yeniden hesaplanmalı. Karar sahibi ve özel inceleme kanıtı korunmalı. |

## Ölçüm ve işlem sözleşmesi

| Alan | Kanıt ve önerilen kural |
|---|---|
| Son deneme | En yeni started_at, eşitlikte kaynak sırası. running, succeeded, failed, never veya unknown. Geçmişin eksik çekildiği durum unknown. |
| Son bitiş | Tamamlananların en yeni finished_at değeri. Devam eden çalışmada önceki tamamlanmış sonuç kalır. Eski last_run alanı ayrıca korunur. |
| Son başarı | Yalnız succeeded ve geçerli bitiş. Ekran okuması, HTTP kabulü ya da deneme başlangıcı başarıyı ileri taşımaz. |
| Hata | failed bitişi ve izin listesinden teknik kod. Son başarısız sonuca yeni çalışma başlarsa hata açık kalır. Yeni başarıdan sonra geçmişte görünür. Eksik veya çelişkili sıra doğrulanana kadar sağlıklı sayılmaz. |
| Gecikme | Deneme yoksa ilk vade + tolerans. Bitmişse son başlangıç + aralık + tolerans. Aktifse çalışma süresi sınırı. Ayrıca son başarı yaşını denetle. Birden çok neden saklanır. Eşik aşılınca uyar, eşitlikte uyarma. |
| Kaynak | Zorunlu kaynakların en eski doğrulanmış veri zamanı. Eksik veya ileri saat varsa bilinmiyor. Ayrı TTL gereken kaynakları ayrı izle. Birleştirirken her kaynak kendi sınırını geçmeli. Son müşteri hareketi ve son kaynak kontrolü farklı zamanlardır. |
| Teslim | Europe/Istanbul yerel takviminde önceki kapalı dönem, bitiş hariç. Etkin takvim ve bölüm eşleşmesi gerekir. En eski eksik teslim görünür kalır. live otomatik dönem değildir. |
| Karar | Veri eski, belirsiz, zorunlu kapsam eksik veya beklenen çıktı yoksa etkilenen metrik bekletilir. İlgisiz raporlar çalışır. flag yalnız açıklayıcı veri için korunur. Sunum ve karar sırasında sunucu yeniden doğrular. Veri okunamazsa sıfır veya yeni başarı üretilmez. |

### Eşikler ve adaptörler

* RAP-01 için depodaki kontrol aralığı 5 dk. Örnekte 2 dk tolerans, 8 dk azami çalışma, 12 dk başarı yaşı ve 60 dk girdi süresi önerildi. Gerçek teslim saatleri reporter_settings.config üzerinden hesaplanır. Deneyde son teslim saati 00.25, varsayılan günlük plan 00.15 ve önerilen tolerans 10 dk.
* Nilüfer yorum örneği 15 dk ajan başarısı ve 24 saat Google kaynağı sınırını kullanır. Kaynak yaşı için canlı rapor kuralı izlendi. Dönemsel reporter_review_metrics içindeki keskin sınır farklıdır. 24 saat eşitliğini üretimde birleştirmeden önce iş kuralını onaylat. google_review_automation_runs üzerinden geçmiş hatayı, google_review_automation üzerinden çalışma ve kaynak zamanını al.
* TASK2 için [12 dk okuma sınırı](https://github.com/samivolkan/Ototr/blob/fce4744f93c881213da012db3bcf4cd1d780529d/ajan-ofisi/task2-worker-summary.mjs) izlenir. office_task2_worker_snapshots kapsamı korunur. İzin verilen okuma tamamlandıysa özetin zamanı kullanılabilir. Alt sistemlerin ayrıca güncel olduğu çıkarılmaz.
* SEO için seo_report_cache.last_attempt_at ve last_success_at gözlemdir. last_error metnini dışarı verme. Hata bitişi ya da veri dönemi kanıtlanamıyorsa boş bırak. Örnek SEO, satış, saha ve iş emri kayıtları ile eşikleri temsili olup canlı ajan envanteri sayılmaz.

### Görev ve rol politikası

Koordinatör için ilk sıra eksik dönem, karar verisini etkileyen eski kaynak ve uzayan kritik işlerden oluşur. Aynı ajan ve aynı sorun için tek açık takip kullan. Önerilen ilk değerlendirme süresi karar engelinde 15 dk, diğer hatalarda 30 dk. Birim, ajan, kaynak, hata türü ve dönemle tekilleştir. Sorumlu, vade, son gözlem, çözüme ilişkin kanıt, aktör ve sürüm sakla. Yeni deneme açık vakayı kapatmaz. Başarı, güncel veri ve gerekiyorsa rapor doğrulanınca teknik toparlanma işaretlenir. Manuel görevin kanıtlı kapanışı ayrıca gerekir. Prototip atama ve karar adımlarını canlandırır. Kalıcı görev ve SLA kaydı entegrasyon işidir.

CEO'ya güvenilir veri oranı, birim etkisi, bekletilen kalem ve açık karar sorusu gösterilir. Sağlık durumu ve karar iş akışı ayrı hesaplanır. Ekip atama CEO ekranına taşınmaz. Açık hata tek başına CEO kararı oluşturmaz. Koordinatör incelemesinden sonra soru varsa decision_pending, soru yoksa mevcut management_presented akışı korunur. Yetkili owner_id dışında karar alınmaz. Delege inceleme insan onayı sağlamaz. Örnek ekranda karar verilmesi arızanın giderildiği anlamına gelmez.

### Teknik sınır ve devreye alma önerisi

Yerel SQL örneği monitor, attempt, dependency ve delivery üzerinden hesaplama yapar. İzin verilmiş bir adaptörün sağlayacağı normalize edilmiş veriyi bekler. Örnek kaynak sorguları yorum satırındadır. Gerçek cron ve Supabase şemalarına erişilmedi. Zorunlu kaynak satırlarını önceden kaydet. Zorunlu teslim varsa expects_delivery değerini aç. Haftalık ve aylık sınırları geçmeden dönem anahtarlarını kalıcılaştır. Eksik geçmişe never atama. Akış imlecinin yanında henüz bitmeyen runid listesini ayrıca uzlaştır. Yeniden kullanılan iş adı için jobid değişimini kaydet. Yoğun okumada son durum özetini veya indeksli sınırlı sorguyu kullan. Planı gerçekçi boyutta yerel EXPLAIN ile ayrıca ölç.

Önerilen salt okunur RPC ayrı yetki filtresiyle sunulur. Oturumdan etkin kullanıcı, merkez yetkisi, izinli kapsam ve karar sahipliği çözülür. Koordinatör için sınırlı teknik alanlar, CEO için yalnız gerekli özet döner. SQL içindeki details nesnesi laboratuvar içindir. Tarayıcıya doğrudan aktarılmaz. Sunucuda ham hata metni, müşteri içeriği ve kimlik bilgileri ayıklanır. Mevcut RPC gövdesi ve takvimi değişmeden kalır. Yeni alan gelmezse “Doğrulanamadı” gösterilir. Son geçerli okuma 90 saniyeyi geçerse ekranda uyarı ve işlem kilidi önerilir. Taslak kaybolmadan manuel yenileme sağlanır.

Önce kapalı özellik anahtarı ve sentetik veri, sonra ayrıca yetkilendirilmiş test ortamında karşılaştırma önerilir. Kaynak eşlemesi, gerçek erişim politikası, geçmiş tamlığı, dış servis gecikmesi ve performans ayrıca doğrulanmalıdır. Geri dönüş için deney anahtarını kapat, mevcut Raportör akışına dön. Bu paket uzak değişiklik yapmadığı için mevcut sistemde geri alma gerekmez.

## Testleri tekrarlama

Node 24 ve PGlite 0.6.4 kullanıldı. health testi ek paket istemez. SQL testi yalnız bellekte veritabanı açar ve işlem sonunda geri alır. ui_test.py için Python Playwright ve Chromium gerekir. Kurulu bir tarayıcı kullanıldığında CHROMIUM ortam değişkenine yürütülebilir dosyanın yolunu ver.

```sh
node --test health.test.mjs
npm install --no-save @electric-sql/pglite@0.6.4
node --test health.test.mjs sql.lab.mjs
python -m pip install playwright
python -m playwright install chromium
python ui_test.py
```

Test_Sonuclari.txt yerel sonuçları ve sabit GitHub sürümünden çalıştırılan mevcut testlerin özetini içerir. Depo kaynak dosyaları arşivde çoğaltılmadı. Mevcut üç test grubunu depo kökünde yeniden çalıştırma komutu aşağıdadır.

```sh
node --test tests/reporter-model.test.mjs tests/reporter-live.test.mjs tests/reporter-handoff.test.mjs
```
