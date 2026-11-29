# Standart ajan çıktısı ve görev kaydı — Faz 1

Uzman ajan → Yönetici → GM Koordinatör → Sami hiyerarşisine yönelik yerel kayıt katmanı. Sami nihai karar makamıdır. Bu paket ERP'ye yazmaz, ajan oluşturmaz, model çağırmaz, mesaj göndermez ve iş yürütmez. `executionQueue()` yalnızca yürütmeye uygun kayıtları döndürür; bunları çalıştırmaz.

## Claude önerisinden alınanlar ve netleştirmeler

Standart çıktı, kanıtlı görev kapanışı, tekilleştirme, kişisel iş yükü sınırı, karar dosyası ve gün sonu özeti uygulanmıştır. JSON Schema biçimi doğrular; kayıtlar arası kurallar ve durum geçişleri servis tarafından korunur.

- Aynı hash kontrolü ajan + kapsam/şube + kaynak kimliği içinde yapılır. `kapsam_id` zorunludur. Ham JSON nesnesinin anahtarları sıralanarak SHA-256 hesaplanır; ham girdi saklanmaz. Dizi sırası anlamlıdır.
- Aynı hash analiz çağrısını atlar. Yeni koşu ve çıktı kaydı tutulur; `onceki_cikti_id` ilk analize bağlanır. Bayatlık her koşuda yeniden hesaplanır.
- `kanit_ref`, ilgili kaynağın `url_veya_yol` değeriyle eşleşmelidir. 24 saati aşan kaynağa bağlı bulgu `bayat: true` olur. Tam 24 saat bayat sayılmaz. Gelecek kaynak zamanı reddedilir.
- BAGLI_DEGIL ve VERI_YOK çıktıları bulgu/aksiyon içermez; not `bağlantı eksik` olur. Görev oluşturma isteği boş sonuç verir. Kaynakta sorun yoksa görev açılamaz.
- Önerilen aksiyon kendiliğinden göreve dönüşmez: sorumlu kişi, yönetici, ölçüt, kanıt türü ve gerekiyorsa karar dosyası tamamlanmalıdır. Sistem bunları uydurmaz.
- Tekilleştirme ilk çıktı + Türkçe harf/boşluk normalizasyonlu başlık üzerindedir; iptal edilmiş görevler de ikinci kez açılmaz. Önbellek çıktısı ilk çıktıya yönlendirilir.
- Açık iş yüküne acik, devam, kanit_bekliyor ve duzeltmeye_gonderildi dahildir; karar bekleyen işler de sayılır. Varsayılan 7, `taskLimit` ile değişir.
- Tırmanma başlangıcı **bitiş tarihidir**: 24 saat sonra sorumlu, 72 saat sonra yönetici, 168 saat sonra karar dosyası. Atlanan günler doğrudan uygun seviyeye çıkar. Tekrarlı çağrı ikinci karar açmaz. Bildirim gönderilmez; olay kaydı yazılır.
- Karar gerekli iş yürütme kuyruğuna girmez. Sami yanıtı kayıt altına alınır; otomatik izin veya ERP işlemi doğurmaz. Bu fazda kararı yürütmeye dönüştüren bir onay mekanizması yoktur.
- Son kaynak bayatsa, bağlantı kesilmişse, analiz başarısızsa veya kaynak değişmişse eski görev yürütme kuyruğundan çıkar. Güncel, aynı verili başarılı koşu uygunluğu yeniden sağlayabilir.
- Ölçüt en az 15 karakter ve bir rakam içerir. Bu yalnızca biçim kontrolüdür; ölçütün anlamlı ve kanıtın doğru olduğunu atanmış yönetici değerlendirir.

## Dosyalar

- `schemas/common.schema.json`: ortak türler.
- `schemas/agent-output.schema.json`: standart ajan çıktısı.
- `schemas/task.schema.json`: görev, kanıt, tırmanma ve karar bağı.
- `schemas/decision.schema.json`: Sami karar dosyası.
- `schemas/run.schema.json`: zaman, hash, çıktı kimliği, süre ve sonuç.
- `runtime/records/validate.cjs`: ortak `validate(ad, veri)` → `{gecerli, hatalar}`; Ajv strict, tür dönüştürme ve sessiz alan silme kapalı.
- `runtime/records/store.cjs`: atomik JSON saklama ve kayıtlar arası bütünlük.
- `runtime/records/service.cjs`: koşu, görev, kanıt, durum, karar ve özet işlemleri.
- `runtime/records/cli.cjs`: elle çağrılan doğrulama/özet/tırmanma komutları.
- `runtime/records/records.test.cjs`: geçici dosyalarda testler; ürün demo verisi eklenmez.

## Kullanım

`ajan-ofisi/` içinde Node.js 22+ ve `npm ci --ignore-scripts` gerekir.

```text
npm run test:records
npm test
npm run records -- dogrula task /tam/yol/gorev.json
npm run records -- ozet
npm run records -- ozet-kaydet
npm run records -- tirmanma
```

Son iki komut yalnızca yerel kayıt dosyasına yazar; zamanlayıcı eklenmemiştir. `ozet` salt okunurdur. İsteğe bağlı son argüman veri klasörüdür.

Programatik giriş: `require('./runtime/records/service.cjs')` içindeki `RecordService` ve `validate`.

- Kurucu: `{directory, clock, taskLimit:7, dailyMinutes:45}`.
- `run({agent_id,kapsam_id,kaynak,girdi,baglanti_durumu}, analyze)`: durum `bagli`, `bagli_degil` veya `veri_yok`; analyze yalnızca `{durum,bulgular,onerilen_aksiyon}` döndürür. Bağlantısız koşuda açıkça `girdi:null` verilir. Her kabul edilmiş koşu kaydedilir; biçimsiz çağrı analize kabul edilmeden reddedilir.
- `createTask(alanlar, kararTaslagi)`: görev şemasının iş alanları verilir; kimlik, durum, zaman, revizyon ve kanıt alanlarını servis üretir. Karar taslağı konu/secenekler/oneri/risk/son_tarih/tahmini_dk içerir.
- `transition(id,durum,{aktor,revizyon,gerekce})`: güncel revizyon zorunlu. Başlatma/teslim sorumluya; doğrulama/düzeltme/iptal atanmış yöneticiye aittir. İptal/düzeltme gerekçelidir.
- `addEvidence(id,{tip,ref,aktor,revizyon})`: sorumlu, devam veya kanıt bekleme aşamasında ekler. Düzeltmeye gönderilen kanıt olay geçmişine alınır; tekrar teslimde yeni kanıt gerekir.
- `escalate()`, `executionQueue()`, `dailySummary()`, `saveDailySummary()`.
- `answerDecision(id,{aktor:'SAMI',yanit,harcanan_dk})`: yanıt ve gerçek inceleme süresini kaydeder; görevi serbest bırakmaz.

Gün sonu İstanbul tarihine göre üretilir. `tamamlanan` bugün kanıtla doğrulananları, `geciken` bitiş zamanı geçmiş açık işleri, `yarina_kalan` yarın sonuna kadar vadesi bulunan tüm açık işleri (gecikenler dahil), `samiye_gidecek` bekleyen kararları içerir. Kategoriler birbirini dışlamaz.

Kalan dakika = max(0, günlük bütçe − bugün harcanan − tüm bekleyen kararlar için ayrılan). Varsayılan 45 dakika yapılandırılabilir; tahminler gerçek çalışma süresi değildir. Yeni katmanın sayacı yalnızca kendi karar kayıtlarını kapsar; mevcut ekranın eski kuyruğuyla birleşmez.

## Saklama ve sınırlar

Varsayılan dosya `runtime/data/standard-records/records.json`; mevcut gitignore kapsamında. Görev + karar + koşu tek dosyada atomik değiştirilir. Süreçler arası kilit, geçici dosya, fsync ve rename kullanılır. Hatalı işlem eski kaydı değiştirmez. Bozuk dosya otomatik sıfırlanmaz. 32 MB sınırında arşivleme gerekir. Süreç çökmesinden kalan kilit otomatik silinmez; sahibi olan süreç durduktan sonra operatör incelemesi gerekir.

Yerel servis, mevcut HTTP sunucusundaki /api/records uç noktalarına ve records.html kayıt masasına bağlıdır. Eski kayıtlar otomatik taşınmaz. Kaynak kod planları, demo işleri ve mevcut farklı görev modelleri bu deftere otomatik alınmaz. Böylece eski kayıtlar iş görevi gibi gösterilmez. Mevcut FIN/FRA ve SEO yetkileri değiştirilmemiştir.

`aktor`, HTTP istek gövdesinden alınmaz; sunucudaki 8 saatlik yerel oturumdan belirlenir. Yerel operatör rol seçebilir: bu kurumsal kimlik doğrulama değildir ve sunucu yalnız 127.0.0.1 üzerinde dinler. Host, Origin, JSON içerik türü ve oturum tokeni denetlenir. Ağ üzerinden çok kullanıcılı açılmadan önce gerçek kimlik doğrulama gerekir. Kanıt URL'si açılmaz ve içeriğinin doğruluğu otomatik ispatlanmaz. Ham kaynak saklanmasa da bulgu/kanıt/karar metinleri kişisel veri içerebilir: veri minimizasyonu ve işletim sistemi erişim izinleri çağıranın sorumluluğundadır. Dosya şifreleme, merkezi yedekleme, otomatik arşivleme ve dağıtık veri tabanı bu teslimde yoktur.

Ajv kaynakları: [JSON Schema](https://ajv.js.org/json-schema.html), [tarih biçimleri](https://ajv.js.org/guide/formats.html).


## Ekran ve mevcut ajan entegrasyonu — 29 Kasım 2026

- `records.html`: 19 mevcut uzman + OPS-01, bağlı kaynak durumu, çıktı dosyası doğrulama, görev ataması, kanıt, yönetici doğrulaması, Sami kararları ve günlük özet.
- Ajan Ofisi, Yönetim Masası, GM Koordinatör, Operasyon, SEO, Yorum ve Franchise ekranlarından kayıt masasına bağlantı vardır. Uzman ayrıntısı ilgili ajan filtresini açar. Eski demo ve eski kuyruklar ayrı kalır; kayıt masası kendi sayacını gösterir.
- Operasyon ekranındaki **Standart çıktı aktar** yalnız taze ERP gözlemini kabul eder. Araç/plaka/personel adı aktarılmaz; araç sayısı, aşama sayısı, sorumlusu eksik ve bekleme nedeni bulunan aşama sayısı taşınır. Şube kodu operatörden alınır. Boş gerçek listede SORUN_YOK; demo kaydında aktarım reddi uygulanır.
- SEO ekranındaki **Standart kayıt masasına aktar** son teslimi seçilen mevcut SEO uzmanına bağlar. Kaynak yerel insan teslimidir; harici kaynak doğrulanmış gibi gösterilmez, güven 0 olarak kaydedilir. Mevcut görev kabulü standart görev doğrulaması sayılmaz.
- Diğer mevcut ajanlar aynı `{cikti,girdi}` paketiyle kayıt masasına çıktı iletebilir. Gerçek çıktı üreten bağlantısı olmayan ajanlar Bağlantı eksik görünür. Yeni ajan veya arka plan çalıştırıcısı eklenmez.
- Yerel ekranlarda aktarım doğrudan yerel HTTP kaydına gider. GitHub Pages üzerinde gizli yerel dosyalara erişim olmadığı için paket indirilir ve yerel masada doğrulanarak alınır. Pages ekranı bağlı olmadığı durumda bunu açıkça bildirir; sahte başarı göstermez.
- `girdi_hash` içeri alınan gerçek `girdi` JSON'undan tekrar hesaplanır. Sahte hash, bilinmeyen ajan, yanlış sorumlu, izinsiz rol ve eski görev revizyonu reddedilir. Yönetici kaynak ajanın mevcut yöneticisinden sunucuda atanır.
- Yerel rol değişimi ve görev güncellemesi yarışmasını önlemek için işlem sırasında rol seçimi kilitlenir. Güncel kayıtlar işlemden sonra tekrar okunur.

Çalıştırma: `npm ci --ignore-scripts`, `npm start`, ardından `http://127.0.0.1:8874/records.html`. Windows başlatıcısı da kayıt masasını açar. İşletim sistemi yeniden başlatıldığında yerel sunucuyu yeniden başlatmak gerekir; yeni başlangıç otomasyonu eklenmez.

Testler: `npm run test:records`; tarayıcı için `OTOTR_PLAYWRIGHT` kurulu Playwright paket yoluna, `OTOTR_TEST_OUTPUT` ekran görüntüsü klasörüne işaret eder ve `npm run test:records:browser` çalıştırılır. Tarayıcı testleri geçici dizin kullanır, tüm dış ağ isteklerini engeller, sıfır dış ağ isteğini doğrular ve test kayıtlarını siler.
