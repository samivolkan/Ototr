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

Bu bir yerel servis kütüphanesidir. Mevcut HTTP sunucusuna uç nokta, arayüz, gerçek ajan adaptörü veya eski kayıt göçü eklenmemiştir. Kaynak kod planları, demo işleri ve mevcut farklı görev modelleri bu deftere otomatik alınmaz. Böylece eski kayıtlar iş görevi gibi gösterilmez. Mevcut FIN/FRA ve SEO yetkileri değiştirilmemiştir.

`aktor` güvenilir yerel çağıran tarafından sağlanır; bu bir oturum/kimlik doğrulama sistemi değildir. HTTP'ye bağlanmadan önce sunucu kimliğini aktöre eşleyen yetki katmanı gerekir. Kanıt URL'si açılmaz ve içeriğinin doğruluğu otomatik ispatlanmaz. Ham kaynak saklanmasa da bulgu/kanıt/karar metinleri kişisel veri içerebilir: veri minimizasyonu ve işletim sistemi erişim izinleri çağıranın sorumluluğundadır. Dosya şifreleme, merkezi yedekleme, otomatik arşivleme ve dağıtık veri tabanı bu teslimde yoktur.

Ajv kaynakları: [JSON Schema](https://ajv.js.org/json-schema.html), [tarih biçimleri](https://ajv.js.org/guide/formats.html).
