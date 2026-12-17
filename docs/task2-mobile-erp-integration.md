# OTOTR mobil ↔ masaüstü ERP entegrasyonu

17 Aralık 2026. Mevcut TASK2 uygulamasının mobil sunumu aynı ERP oturumu ve sunucu kayıtlarıyla çalışır. Ayrı bir mobil görev veritabanı yoktur.

## Kullanım

- ERP menüsündeki **Güncel Task** ve `/isler/` artık `/isler/app/#home` gerçek girişine gider. Giriş yapılmışsa mevcut oturum kullanılır; diğer durumda ERP giriş formu açılır.
- Telefon adresi: <https://samivolkan.github.io/Ototr/isler/app/>. Mobil görünüm ekran genişliğine göre açılır. Büyük ekranda denemek için `?mobil=1` kullanılabilir.
- `?demo=task` açıkça örnek çalışma alanıdır; bu modun tarayıcı kayıtları başka cihazlara eşitlenmez.
- Gerçek oturumda başlangıç kapsamı **İlişkili işlerim**: sorumlusu, oluşturanı, onaylayıcısı, katılımcısı veya gözlemcisi olunan işler. Daha önce kaydedilmiş kapsam tercihi korunur. Yetkili ekip görünümü ayrıca seçilebilir; sunucu erişim kapsamı genişletilmez.

## Ortak akış

1. Masaüstü veya mobil formdan görev oluşturulur. Çift basmada tek kayıt oluşur; başarı mesajı sunucu kaydı doğrulanınca gösterilir. Yeni görev kabul bekleyerek başlar.
2. Atama hem mobil kartın sorumlu düzenleme düğmesinden hem masaüstünden sunucuda kaydedilir. Yeni sorumlunun kişisel listesine gelir; önceki sorumlunun ilişkisi kalmamışsa kişisel listesinden çıkar.
3. Atanmış çalışan güncel görevi kabul eder ve başlatır. Kabul, çalışma durumu ve teslim ayrı kayıtlardır.
4. Çalışan belge bağlantısı veya kayıt numarasıyla teslim eder. En az beş karakterlik referans gerekir. Referansın gerçek içeriği bağımsız insan incelemesinden geçer; metin girilmesi tek başına kanıtın doğruluğunu onaylamaz.
5. Sorumludan farklı yetkili yönetici gerekçeyle onaylar veya düzeltme ister. Düzeltilen iş aynı görevde yeniden teslim edilir. Yetki sunucuda tekrar kontrol edilir; kendi teslimini onaylamak reddedilir.
6. İncelenen güncel teslim yönetici kapanışıyla kapanır. Liste, toplu işlem veya durum seçicisi bu adımı atlayıp kapalı durumunu yazamaz. Genel çalışma alanı API’si de yeni bir kapalı durumunu doğrudan yazmayı sunucuda reddeder; mevcut kapalı geçmişin arşiv ve normal düzenlemeleri korunur.

Onaylayıcı seçilmemiş teslimler kapsam içindeki yetkili **Onay merkezi** kuyruğuna gelir. Bağımsız aktif yönetici yoksa kartta İK yetki eşlemesi uyarısı görünür; çalışan kendisine onay veremez. Kişi seçimi iş yönlendirmesidir; mevcut sunucunun yönetici yetki politikasını değiştirmez.

Aktif, görünür sekme sunucuyu beş saniyede bir kontrol eder; odak ve bağlantı geri geldiğinde de yeniler. Mobil ve masaüstü kartları aynı kabul/teslim/onay bileşenini kullanır. Güncel kaynak sürümü veya teslim sürümü değişmişse eski düğme ve onay taslağı uygulanamaz. Görev açılınca bağımsız teslim kaydı da okunur; düzeltme ve inceleme ayrıntısı bu doğrulanan kayıttan gelir.

## Hata ve erişim davranışı

- Çevrimdışıyken kabul, teslim, onay ve kapanış gönderilmez. Açık kartta yazılan teslim/onay metni bağlantı geri geldiğinde korunur.
- Sunucu işlemi kaydettiği halde yanıt kaybolursa güncel kayıt yeniden okunur; doğrulanamayan yanıt başarı sayılmaz, tekrar teslim üretilmez.
- Kabul ve teslim kayıtları, istemcide görüntülenen görev ve çalışma alanı sürümüne bağlanır. Diğer cihazın değişikliği eski onayı geçersiz kılar. Başlık yazılırken gelen eşitleme taslağı silmez veya kendiliğinden kaydetmez. İki kişi aynı başlığı değiştirirse güncel başlıkla karşılaştırma gösterilir; sessiz üzerine yazma yapılmaz. DOM yenilemesinin tetiklediği odak kaybı, kullanıcının kaydetme isteği sayılmaz.
- İzleyici salt okunur kalır. Diğer şubenin görevi ve sayısı gösterilmez. Pasif hesap çalışma alanına giremez. İK kaynaklı ad, rol ve durum güncellemeleri mevcut dizin eşitlemesini kullanır.
- Oturumu olmayan kullanıcı klavye kısayoluyla örnek görev deposuna geçemez.
- Canlı oturum için dosya baytlarının cihazlar arası yüklenmesi eklenmedi. Gerçek teslim ekranında belge bağlantısı / kayıt referansı kullanılır. Demo dosya yüklemesi yerel ve şifrelidir; paylaşılan sunucu depolaması gibi sunulmaz.

## Sunucu uyumu

Entegrasyon mevcut `get_task2_assignment_receipt`, `accept_task2_assignment`, `task2_delivery_action` ve çalışma alanı API'sini kullanır. Canlı iş kayıtları ve kullanıcı rolleri değiştirilmedi. `20261217025016_task2_workspace_controlled_closure` geçişiyle yalnız mevcut `task2_validate_assignments` doğrulama fonksiyonuna ham kapanış engeli eklendi. Önceki fonksiyon tanımı yedeklendi; yetkiler ve security-invoker özelliği korundu. Yeni tablo veya ikinci bir teslim protokolü oluşturulmadı. Uzak sunucudaki üç çekirdek fonksiyonun satır sonları normalize edilmiş kaynak özetleri, yerel testte yüklenen mevcut geçişlerle aynı:

| Fonksiyon | MD5 — yalnız kaynak eşitliği kontrolü |
|---|---|
| `task2_assignment_receipt` | `0956e8d5683d858c43f4898ba5b11d8b` |
| `task2_assignment_revision` | `279d9ffed3827391420b8cb89da61d8d` |
| `task2_delivery_action` | `882fff24a7d74c84b9f5f339ea331de1` |

Canlı yeni kapanış engelinin normalize edilmiş kaynak özeti `272d5b9d5eda3cf4526971b848f96b50`; geçiş kaydı ve fonksiyon yetkileri dağıtım sonrasında salt okunur sorguyla doğrulandı. İş kayıtlarında canlı deneme yapılmadı.

Yönetilen ajan akışı işaretli bir görev sıradan teslim düğmesiyle ilerletilemez; kendi iş akışı merkezine yönlendirilir.

Önceki G04 deneysel protokolü `supabase/local-demo/task2_execution_guards.sql` altındadır. Üretim geçiş dizisine dahil edilmez; bu mobil akış `task2_execution_action` gerektirmez. Önceki pilot süre/ajan/İkinci Beyin/çevrimdışı iş kurallarının tamamı sunucuda devreye alınmış sayılmaz.

## Kabul testleri

Canlı hesap parolaları kullanılmadan, yalıtılmış PostgreSQL/PGlite ve gerçek sunucu fonksiyonlarıyla test edildi. Sahte API başarısı yerine SQL kaydı ve bağımsız tarayıcı oturumları denetlendi. Sentetik hesaplar gerçek kullanıcılara giriş yapıldığı anlamına gelmez.

| Kontrol | Sonuç |
|---|---|
| Temel, erişim, eşitleme ve düzenleme testleri | 76/76 |
| Operasyon, kontrollü kapanış ve ERP görünüm testleri | 39/39 |
| Mevcut ajan/örnek dizin testleri | 18/18 |
| Kabul/teslim istemci sürüm testleri | 5/5 |
| Gerçek ERP protokolüyle mobil ↔ masaüstü | 17 senaryo grubu, 0 çalışma zamanı hatası |
| 18 rol/şube hesabı | Giriş → kendi adına oluşturma → kabul → teslim → kendine onay engeli → yeniden yükleme |
| Mobil demo geriye uyumluluk | 37 grup, 19 örnek kullanıcı; 320/360/390/430/768 piksel ve yatay ekran |
| Mobil giriş/erişim/Türkçe/profil/komut | 7 grup |
| Masaüstü Türkçe taraması | 21 rota ve 9 çalışan görünümü |
| Genel masaüstü/kurulum/kalıcı kayıt regresyonu | Oluşturma, atama, kabul, eşzamanlı alan birleştirme, arşiv/geri alma/kalıcı silme, yeniden yükleme başarılı |

Senaryo listesi ve sentetik rol sonuçları: [test sonuçları](task2-mobile-erp-test-results.json).

Tekrar çalıştırma: `npm --prefix tests/isler test`, `run test:operations`, `run test:workflow`; istemci testleri için `node --test tests/task2-assignment-client.test.mjs tests/task2-delivery-client.test.mjs`. Gerçek akış için ayrı terminalde `npm --prefix tests/isler run serve:erp`, ardından `npm --prefix tests/isler run browser:mobile:erp`. Tüm roller için ikinci test sunucusu `node tests/isler/local-server.mjs --erp-flow --all-users --port=43988`, ardından `npm --prefix tests/isler run browser:mobile:users`. Tarayıcı testleri `/usr/bin/chromium` kullanır ve canlı uç noktaya yazmayı reddeder.

Fiziksel iPhone/Android ve Safari testi yapılmadı. Mobil kontroller dokunmatik Chromium görünümündedir. Gerçek kullanıcı hesaplarıyla işletme pilotu bu otomatik kabulden ayrıdır.
