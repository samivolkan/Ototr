# TASK2 Ajanı ve Koordinatör

Yetkili ERP kullanıcısı TASK2 → **Ajan ve koordinatör** → **Koordinatöre ilet** ekranından kaynak numarası ve beklenen işlemi kaydeder. Ajan kuralları konuyu ve önceliği değerlendirir, ekip ve sonraki adım önerir. Koordinatör Ajan Ofisi'ndeki **Bekleyen işler** kuyruğundan kaydı açar ve yetkili TASK2 birimine atar.

## Ajanın görev talimatı

1. Kullanıcının talimatını ve yetkili kaynak kaydının kodunu eşleştir. Aynı gönderen birim, konu, kaynak numarası ve koordinatör için tek kayıt tut. Müşteri adı, TCKN, ödeme bilgisi ve benzeri ayrıntıları kuyruk özetine taşıma.
2. Şikâyette ilgili şube, müşteri ilişkileri veya merkez operasyonu öner. Araç güvenliği bildirimi varsa kaydı öncelikli göster. İlk iç kabul, müşteriye verilmiş yanıt olarak yorumlanmaz.
3. Finans işini finans ekibine, franchise işini franchise ekibine öner. Yönetim talimatında ekip kesinleşmemişse koordinatörden iş sahibi ve beklenen teslimi belirlemesini iste.
4. Koordinatöre konu, ekip, sorumlu, aşama, geçen termin, geciken ilk iç kabul ve önerilen adımı göster. Görev kaynağı doğrulanamazsa bağlantı hatası bildir. Kapalı ve doğrulanmış işleri bekleyen listeden çıkar.
5. Görev önerisinin ekip yetkisini genişletmesi, harcama onayı, ödeme, müşteri yanıtı, sözleşme kararı veya dış mesaj gönderimi anlamına gelmez. Bu işlemleri yetkili ekip kendi kaynağında yürütür.

## Koordinatörün görev talimatı

- Kaynağı ve beklenen çıktıyı doğrula. Yetkili alıcı birimi seçerek görevi ata. Alıcı ekip görevi kabul eder ve sorumlusunu belirler.
- Kabul sıkıntısı, teslim gecikmesi veya iade varsa ekiple sonraki adımı ve engeli netleştir. Reddedilen veya iptal edilen işi gerektiğinde yeniden ata. İlk süreler ve atama geçmişi korunur.
- Sonradan bildirilen araç güvenliği riski mevcut kaydın önceliğini yükseltir ve önceki talimatı korur. İş daha önce kapanmışsa koordinatör kuyruğuna yeniden gelir. Sorumlu hesabı pasif veya birim yetkisi kaldırılmışsa aktif bir sorumlu belirlenmesini iste.
- Teslimi kanıtıyla incele. Tamamsa kapat, eksikse düzeltmeye gönder. Ajanın bildirdiği durum ile kaynaktaki gerçek işlem farklıysa kaynak kaydını esas al.

## Pilot süreleri ve yayın

Saat hedefleri pilot varsayımıdır ve takvim saatiyle ölçülür. Güvenlik şikâyeti 1 saat iç kabul ve 24 saat ilk ilerleme, diğer şikâyetler 8 ve 48 saat, kalan konular 24 ve 72 saat. Koordinatörün onay zamanlayıcısı ve müşteriye gerçek yanıt takibi bu sürümde ayrıca ölçülmez.

Önce birimler arası TASK2 migration'ı, ardından ajan intake migration'ı uygulanır. Yetkili veritabanı yöneticisi `app_private.task2_agent_desks` tablosuna doğrulanmış koordinatör birim UUID'sini ekler. Sadece birimin aktif yöneticileri kayıt detayını okur veya ekip görevi açabilir. Ajan Ofisi kuyruğu açıkken 30 saniyede yenilenir. Arka plan yürütücüsü ve dış mesaj gönderimi yoktur.

Bu sürümün giriş noktası manuel talimat formudur. Şikâyet, finans ve franchise sistemlerinin otomatik olay bağlantıları kurulduğunda, her bağlayıcı doğrulanmış kaynak numarasını ve yetkili gönderen kapsamını aynı kayıt kurallarına göre kullanmalıdır.

## İzole demo

`tests/isler/demo-units.mjs` yerel test veritabanında genel merkez, koordinasyon, iki bayi, iki şube, müşteri ilişkileri, finans ve franchise birimlerini oluşturur. Sentetik üyelikler ve yönlü birim izinleri her sunucu başlangıcında yeniden hazırlanır.

Depo kökünden `npm test --prefix tests/isler` komutu dört iş türünü, yetkisiz birime atama engelini, sonradan bildirilen güvenlik riskini ve sorumlu kaybını doğrular. `npm run serve --prefix tests/isler` çalışırken ikinci terminalde `npm run browser:org --prefix tests/isler` ile masaüstü, mobil ve Ajan Ofisi kuyruğundan TASK2 yönlendirmesi denenir.

## Canlı kaynak bağlantısı

Google Yorum Yönetimi'nde Nilüfer için koordinatör veya yönetim kararı bekleyen kayıtlar ve eşlenmiş Saha Satış çalışma alanlarındaki terminli açık takipler alınır. Google yorum işleri için ilk pilot hedefi 8 takvim saatidir. Satışta kaynak termin günü Türkiye saatiyle gün sonuna kadar geçerlidir.

Beş dakikada bir çalışan Supabase Cron, her kaynak için tek kısıtlı koordinatör görevi açar. Koordinatör ekibe yönlendirdiğinde ilk görev geçmişte tutulur ve ekip görevi devralır. Kaynak çözüldüğünde yönlendirme bekleyen kayıt kapanır. Ekip görevi açılmışsa koordinatör kaynak kapanışını görür ve teslimi tamamlar. Görev ve raporlara müşteri adı, telefon, yorum metni ve ticari ayrıntılar kopyalanmaz.

Şikâyet tarafında gerçek web itirazları ve açık müşteri, rapor itirazı ve kalite destek kayıtları alınır. Kaynak SLA varsa esas alınır. Kaynak termin taşımıyorsa ilk değerlendirme hedefi 8 saattir. Kritik destek kaydının varsayılanı 1 saattir.

Finansta vadeli açık ERP işlemleri ve açık finans itiraz işleri alınır. ERP vadesi Türkiye saatiyle gün sonu, finans itirazı ise kendi yanıt veya çözüm terminidir. Bu görevler yalnız tanımlı Finans birimine yönlendirilir.

Franchise tarafında gerçek yeni web başvuruları ile terminli açık 30/60/90 gün takipleri alınır. Başvuru ilk inceleme hedefi 24 saattir. Görev, tanımlı Franchise biriminin aktif yöneticisi bulunduğunda atanabilir. Demo ve test işaretli başvurular dışarıda kalır.
