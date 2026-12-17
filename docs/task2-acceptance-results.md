# TASK2 yerel kabul sonuçları

Çalışma: G01–G08 (P0) → G09–G16 (P1) → G17–G19 (P2). Örnek veriler kullanılmıştır. Uzak veritabanına sorgu/değişiklik, push veya dağıtım yapılmamıştır.

## Otomatik kontroller

- `npm test` (`tests/isler`): 76 test başarılı.
- `npm run test:workflow`: 18 test başarılı; hukuk, franchise, İK, finans, satış, şikâyet ve pazarlama akışları.
- `npm run test:operations`: 31 test başarılı; rol/kapsam, İstanbul zamanı, kanıtlı kapanış, gerçek PostgreSQL oturumu altında özel RPC, eski sorumlunun dosya yetkisi, süre uzatma/devir, bildirim, kişisel görünüm, şablon tekilliği, bağımlılık, bilgi onayı, rapor, kural sürümü ve taslak çakışması.
- Toplam: **125 otomatik test**. Bir test sayısı tek başına bütün ERP'nin canlı kabulü değildir.
- `npm run lint`, `npm run build`, `git diff --check` başarılı. Derleyicide mevcut büyük paket uyarısı vardır; üretim optimizasyonu ayrı değerlendirilebilir.

## Tarayıcı kabulü

Yerel Chromium, yapay hesaplar ve ayrı yerel veritabanı kullanıldı. Canlı hesaplara test görevi yazılmadı.

- 19 örnek kişi ve 18 yapay ERP hesabını kapsayan kullanıcı/rol matrisi: **82 senaryo başarılı, sıfır tarayıcı çalışma hatası**. Oluşturma, atama, tamamlama, başka şube izolasyonu, gözlemci, eşzamanlı kayıt, reddedilen/kayıp yanıt ve açık oturumda İK rol/pasiflik değişimi doğrulandı.
- Düzenleme ve çakışma: **8 senaryo başarılı**; başka kişinin bağımsız alanı, aynı alan çakışması, eski/silinmiş kayıt, kayıp yanıt, yerel kota hatası.
- Yeni G01–G19 ekran/akış kabulü: **27 senaryo başarılı**; rol görünümü, ilk karede doğru sayaç, filtre, kanıt, şablon, bekleme, bilgi onayı, gerçek 4 MB yükleme/indirme, şifreli taslak, kural, rapor, iki kullanıcılı çakışma ve oturum kilidi.
- Saat dilimi ve zamanlayıcı: **4 kabul kontrolü başarılı**; UTC, New York ve Tokyo'da İstanbul gününün aynı olması; arka planda aşım olayının oluşması ve tekrar taramada tekilliğin korunması.
- Mevcut modüller: görev/arşiv akışı, masaüstü/mobil birim atama-kabul-devir-teslim-düzeltme-onay, kişi kartları/Gebze/eski demo isim geçişi, fotoğraf kırpma ve komutla 10 görev oluşturma kontrolleri başarılı.
- İş akışı ve mevcut ERP RPC sözleşmesi: yerel veritabanında ajan kuyruğu ve birim görev ekranı başarılı.
- Dil taraması: **21 ekran, 9 kişi görünümü**, görev pencereleri, dinamik yer tutucu/erişilebilirlik alanları; CSS ve betikler bozulmadan Türkçe doğrulandı.
- Çalıştırıcı paketi: dış servislere bağlantı kapalıyken görev oluşturma → kabul → kanıt → kapanış/yenileme, mobil ilk kart ve sıfır dış istek/çalışma hatası doğrulandı.

Senaryo grupları farklı kabul kapsamlarıdır; dil ekranı sayısı ile test sayısı toplanıp tek bir yapay toplam üretilmez.

## Bilinçli sınırlar

- Windows çalıştırıcısı PowerShell 7 üzerinde Linux'ta ve Chromium ile denendi; fiziksel Windows ve telefon testi yapılmış sayılmadı.
- Canlı İK eşlemeleri, şirketin tatil/mesai kuralları, gerçek ajanlar, dış bildirim, dosya depolama ve harici İkinci Beyin servisi bu örnek kabulün parçası değildir.
- Yeni SQL geçişi yalnız yerel izole test veritabanına uygulandı. Üretim uç noktalarının ve istemci etkinleştirmesinin ayrıca kontrollü yayını gerekir.
- G01–G19 ayrıntısı `G01-G19-Durum.md` dosyasındadır.

## Değişiklik özeti

- `operations-context`, `operations-state`, `operations-controller`, `task-lifecycle`: rol/kapsam, süre, yetki, kanıt, kuyruk ve ortak ekranlar.
- `operations-pilot`, `operations-management`: kişisel işler, müsaitlik, şablon, bekleme, bilgi kartları, rapor ve kural yönetimi.
- `local-vault`, `local-uploads`: şifreli taslak, gerçek parçalı dosya, erişim ve bütünlük kontrolü.
- Mevcut ana sayfa, görev, organizasyon, arama, form/yan panel, bağlantı köprüsü ve Türkçe çeviri bileşenleri birlikte güncellendi. Mevcut kişi fotoğrafları, iş akışları ve eski kayıt kimlikleri korundu.
- Yeni özel SQL işleyiş geçişi; yeni ve mevcut yerel testler; Windows çalıştırıcısı/paketleyicisi ve bu kabul belgeleri.
- `Ekranlar` klasöründe ana sayfa, departman, koordinasyon, şablonlar, raporlar, kurallar, organizasyon, görev listesi ve mobil ana sayfanın dokuz görüntüsü.
