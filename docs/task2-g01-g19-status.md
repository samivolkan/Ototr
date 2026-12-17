# G01–G19: yerel uygulama ve kabul kaydı

> Bu belge ilk yerel pilotun tarihsel kabul kaydıdır. 17 Aralık mobil ERP entegrasyonu için [güncel kayıt](task2-mobile-erp-integration.md) geçerlidir. Deneysel G04 SQL dosyası `supabase/local-demo/` altındadır; otomatik üretim geçişi değildir.

Kapsam: `local/task2-p0-p1-p2-20261216` dalındaki TASK2 çalışma kopyası. Başlangıç commit'i `fa54b29`; önceden bulunan değişiklikler korunmuştur. Yüklenen uygulama komutu ve kullanıcının G01→P0→P1→P2 sırası esas alınmıştır. Başka Windows klasöründeki ayrıntılı tasarım planına erişildiği iddia edilmez.

**Durum anlamı:** Aşağıdaki “yerelde tamamlandı”, örnek veriyle çalışan arayüzü ve belirtilen yerel testleri ifade eder. Gerçek ERP entegrasyonlarının üretimde devreye alındığını, işletme kurallarının onaylandığını veya gerçek kullanıcı/cihaz testlerini ifade etmez. Yeni SQL geçişi yalnız izole PGlite veritabanında çalıştırılmıştır; uzak veritabanına uygulanmamıştır.

| Kod | Aşama | Yerel durum | Uygulama ve kabul kanıtı |
|---|---|---|---|
| G01 | P0 | Tamamlandı | Çalışan, şube, departman, koordinatör, genel yönetim ve sistem yöneticisi ana sayfaları. Açık rol eşlemeleri; ad/unvandan yetki üretilmez. Kapsam önce görev erişiminden süzülür. `operations-p0.test.mjs`, `operations-browser.mjs`. |
| G02 | P0 | Tamamlandı | Komutla oluşturma isteğe bağlı menüde; görev arama, rol, durum, proje, kapsam ve oluşturulma dönemi tek araç çubuğunda. Ayrıntılı görünüm seçenekleri menüde. Klavye ve mobil kontroller. |
| G03 | P0 | Tamamlandı | Ortak kabul/çalışma/teslim/onay/düzeltme/kapanış modeli; role ve aşamaya göre ana işlem. Liste ve toplu işlem onay yolunu atlayamaz. Eski modül kısayolları güncel merkeze yönlenir. Eski kapanışlara onay kanıtı uydurulmaz. `lifecycle-p0.test.mjs`, mevcut iş akışı testleri. |
| G04 | P0 | Tamamlandı | Finans/İK/hukuk için bağımsız aktif yönetici, güncel kaynakla bağlı teslim, aynı görevde düzeltme ve geçmiş kanıtlar. SQL RPC'de gerçek oturum, kapsam, sürüm, kilit ve sunucunun hesapladığı kaynak özeti. Ham çalışma alanı yazımıyla onay sahteciliği engellenir. `execution-server.test.mjs`. Yeni protokol canlıya dağıtılmamıştır. |
| G05 | P0 | Tamamlandı | Ortak bağlantı/kayıt çubuğu; yerel kayıt, yükleniyor, son başarılı eşitleme, veri hatası ve çevrimdışı ayrımı. Görev yok mesajları seçili kapsamı söyler. Servis hatası başarı sayılmaz. |
| G06 | P0 | Tamamlandı | Ana sayfa/liste/organizasyon ortak kapsam ve oluşturulma dönemi. Ortak İstanbul son tarih hesabı; tamamlanan/toplam adı “Tamamlanma oranı”. Organizasyonda atanmamış işler dahil ortak toplam ayrıca etiketli. `operations-p0.test.mjs`. |
| G07 | P0 | Tamamlandı | Eksik/pasif sorumlu, birim ve bağımsız yönetici, eski kanıt ve akış eşleme engelleri koordinasyon kuyruğunda. Kişi sessizce seçilmez. Özel görevin başlığı erişim olmadan gösterilmez. |
| G08 | P0 | Tamamlandı | Kabul, teslim, onay, düzeltme için ayrı süre. Uygulama açıkken 30 saniyelik otomatik tarama ve açılışta geçmiş taraması. Görev/aşama/dönem kimliğiyle tekilleşen koordinasyon olayı. Ek süre/devir eski olayı silmez. Uygulama içi gönderim ve hata kayıtları görünür. Örnek süre politikası şirket kuralı diye sunulmaz. |
| G09 | P1 | Tamamlandı | Bugün, geciken, kabul bekleyen, teslim edilen, tümü sekmeleri. Kullanıcıya özel görünüm saklama. Liste ve yenileme kabulü. `pilot.test.mjs`, `pilot-browser.mjs`. |
| G10 | P1 | Tamamlandı | Atama listesinin içinde görünür açık işler, planlı dakika, eksik tahmin ve tarihli müsaitlik beyanı. Kapasite bilinmiyorsa açıkça bilinmiyor. Görev sayısı kapasiteye çevrilmez. |
| G11 | P1 | Tamamlandı | Beklenen kişi, neden ve görev bağımlılığı birlikte. Erişim ve döngü denetimi. Bekleme kaydı süreyi kendiliğinden durdurmaz. |
| G12 | P1 | Tamamlandı | Şube açılış/kapanış/günlük ve pazartesi başlayan haftalık kontrol şablonları. Şube–şablon–dönem tekilliği, bağımsız yönetici ve şubeye bağlı aktif sorumlu. Aynı form tekrarında seçimler korunur. |
| G13 | P1 | Tamamlandı | Bildirim kuyruğu/gönderildi/başarısız, açıkça görüldü ve görevi kabul etti farklı zaman kanıtları. Bildirimi okundu işaretlemek görevi kabul etmez. Demo gönderimi yalnız uygulama içi kayıt anlamındadır. |
| G14 | P1 | Tamamlandı | Görev kodu, kaynak, şube/birim, kişi ve etiketten arama. Görev erişimi önce uygulanır; yorum/dosya sonuçları da görev ve kısıtlı dosya yetkisiyle süzülür. |
| G15 | P1 | Tamamlandı | Kısa mobil iş kartları ve sabit ana işlem; gerçek baytlardan parçalı, SHA-256 denetimli, AES-GCM şifreli yerel yükleme. Kesinti taslağı ve devam; 4 MB dosyada indirilen baytların eşitliği doğrulandı. Kaydı bitmeyen dosya eklenmiş görünmez. Kısıtlı dosya devri UI ve SQL yetki testinde doğrulandı. Gerçek depolama servisine yükleme bu örnek pakette etkin değildir. |
| G16 | P1 | Tamamlandı | Göreve onaylı prosedür/İkinci Beyin kartı bağlama. Yeni öneri ayrı insan yönetici incelemesinde; kendi önerisini onaylayamaz. Sürüm ve karar gerekçesi korunur. Harici İkinci Beyin servisine yayın yapılmaz. |
| G17 | P2 | Tamamlandı | Dönem ve tanımları görünen gecikme nedeni, aşama aşımı, onay bekleme, düzeltme ve zamanında teslim raporu. Ölçülemeyen/son tarihsiz kayıt ayrı; veri yokken %0 üretilmez. `management.test.mjs`, `management-browser.mjs`. |
| G18 | P2 | Tamamlandı | Süre ve atama önerilerinin sürümü, gerekçeli değişiklik geçmişi, örnek görevde kayıt yapmadan deneme. Mevcut görev kendi politika sürümünde; kontrollü işin onayı kaldırılamaz. Otomatik toplu yeniden atama yok. |
| G19 | P2 | Tamamlandı | Şifreli kalıcı taslak, sekme oturumuna bağlı anahtar, bağlantı sonrası üç yönlü alan karşılaştırma ve açık çakışma seçimi. Onay/kapanış çevrimdışı gönderilmez. Başka kullanıcının bağımsız alanı korunur. Oturum anahtarı silinince eski taslak kilitli; temizleme seçeneği var. |

## Temel yerel işletme varsayımları

- Örnek varsayılan süreler: kabul 24, teslim 48, onay 24, düzeltme 24 **takvim saati**; Europe/Istanbul. Mesai, hafta sonu ve resmî tatil takvimi şirket politikası olarak tanımlanmadı. Yeni kurallar sürümle değiştirilebilir.
- Küçük operasyon işi yalnız açık örnek politika ile, sonuç/kanıt notundan sonra doğrudan kapanabilir. Finans/İK/hukukta bağımsız onay zorunlu.
- Kapanış; müşteriye mesaj, ödeme, muhasebe fişi, yetki açılması veya dış yayın yapıldığı anlamına gelmez.
- “Görüldü” uygulamada açıkça görüntüleme kaydıdır; harici e-posta teslim/okuma kanıtı değildir.
- Müsaitlik beyanı puantaj veya toplam gerçek kapasite değildir; gizli işler yük sayacına sızdırılmaz.
- Eski `demoSla` hızlı kapanış kısayolları yeni protokolü atlayamaz. Önceki örnek kapanışlar doğrulanmış bağımsız onay olarak sunulmaz; yeni iş güncel merkezden başlatılır.
- Dosya sınırı yerel pilotta 10 MB. İçerik şifreli tarayıcı deposundadır; farklı bilgisayarlar arasında paylaşılmaz. Sekme oturumu kapatılınca anahtar kaybolabilir; bu paylaşılan cihaz korumasının bilinçli sonucudur.

## Canlıdan ayrı kalan işler

Canlı kullanıcı, müşteri, finans/hukuk kaydı veya yetki değişmedi. Push, uzak geçiş ve canlı dağıtım yapılmadı. Canlı sürümle yeni yerel sürüm arasında fark vardır. Üretimde hazır sayılmadan önce ayrıca:

1. Yeni SQL geçişi ve uç noktaları kontrollü sürümleme sürecinde incelemek, uygulamak ve mevcut ERP istemcisiyle etkinleştirmek.
2. Gerçek İK/birim/şube yönetici eşlemelerini ve bağımsız onay sorumlularını doğrulamak.
3. İşletmenin süre, mesai/tatil, kanıt, saklama ve dış işlem kurallarını onaylamak.
4. Gerçek ajan, bildirim, dosya depolama ve İkinci Beyin servisleriyle yetkili pilot yapmak; uygulama kapalıyken de çalışacak sunucu zamanlayıcısını kurmak.
5. Fiziksel Windows bilgisayar, gerçek mobil cihaz, gerçek oturum sona ermesi ve ağ koşullarında pilot kabulü yapmak. Chromium/PowerShell testleri bu gerçek cihaz testlerinin yerine sayılmadı.

Bu maddeler yerel uygulama kabulünden ayrı üretime geçiş işleridir; yapılmış gibi raporlanmaz.
