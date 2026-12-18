# TASK – İK hesap yönetimi bağlantısı

18 Aralık 2026. Gerçek TASK çalışma alanındaki çalışan ekleme ve davet işlemleri mevcut ERP hesap yönetimine bağlandı. Ayrı bir kişi veritabanı veya ikinci kullanıcı oluşturma servisi eklenmedi.

Güncelleme: Varsayılan ekleme artık [e-posta onayı beklemeyen ilk şifreli hızlı giriş](hr-quick-access.md) akışıdır. Listede **Pasifleştir / Yeniden etkinleştir** kısa işlemleri bulunur. Aşağıdaki ilk sürüm test kaydı korunur; yeni akışın güncel kabul kaydı ilgili belgede yer alır.

## Kişi nereden eklenir?

Gerçek [TASK](https://samivolkan.github.io/Ototr/isler/app/) içindeki **Çalışan ekle / Davet et**, ana sayfanın **Çalışan ekle** düğmesi ve organizasyonun çalışan ekleme işlemleri [İK ERP hesap yönetimini](https://samivolkan.github.io/Ototr/gm-ik2/accounts.html) açar. Yetkili kişi ad, giriş e-postası, rol/şube ve ilk şifreyle hesabı hemen açar; davet veya e-posta onayı beklenmez. Yalnız personel kaydı seçeneğinde davet aynı merkezden daha sonra gönderilebilir. Hesap oluşturma ve isteğe bağlı e-posta gönderme sonuçları sunucu tarafından doğrulanır.

TASK ekranı açık kalır; taslak korunur. Merkezde **Görev Takip’e dön** bağlantısı bulunur. Dönüş adresi aynı site içindeki TASK girişine sınırlandırılır. TASK’taki eski rol değiştirme, kişiyi kaldırma ve yeniden davet etme işlemleri de merkezdeki ilgili hesaba yönlenir. İsim, hesap rolü, etkinlik veya yeni kullanıcı TASK’ın yerel verisiyle taklit edilemez. Mevcut profil fotoğrafı işlemleri korunur.

## Tek veri kaynağı ve senkronizasyon

- Hesap otoritesi mevcut `public.app_users` kaydı, mevcut `hr-account-management` servisi ve onun mevcut yetki denetimleridir. Personel/yönetici ilişkileri mevcut [İK personel ekranından](https://samivolkan.github.io/Ototr/gm-ik2/personnel.html) yönetilir.
- TASK kendi yetkili ERP dizinini tekrar okur. Yeni hesap ve etkinlik/rol değişikliği için çalışma alanındaki görev sürümünün değişmesi gerekmez.
- Aynı tarayıcıdaki başarılı İK işlemi, kişisel veri içermeyen bir yenileme sinyali gönderir. Diğer tarayıcılar mevcut 5 saniyelik çalışma alanı ve organizasyon açıkken 10 saniyelik okuma döngülerinden yararlanır. Odağa dönmek de güncelleme başlatır. Bunlar ağ yanıt süresine bağlıdır; çevrimdışında anlık eşleşme iddiası yoktur.
- Hesabı açılmış ancak giriş bağlantısı tamamlanmamış veya pasifleştirilmiş kişi yeni görev sorumlusu seçilemez. Özel proje erişimi otomatik açılmaz. Etkin yeni kullanıcı mevcut yetki kurallarına uygun ortak projede görev alabilir.
- Oturum sahibinin etkin görev yetkisi veya şube kapsamı değişince eski kapsam ekranı ve yerel erişim kasası kapatılır; sayfa yeni yetkili kapsamla yüklenir. Başka şubelerin görevleri taşınan personele açılmaz.
- `?demo=task` örnek veriyle çalışmayı sürdürür. Gerçek hesap eklemek için parametresiz TASK girişi kullanılmalıdır. Genel `gm-ik2/` demo modüllerinin tamamının canlı personel sistemine çevrildiği iddia edilmez; bu değişiklik gerçek hesap/personel sayfalarını bağlar.

## Alt 2 tasarım referansı

[Alt 2](https://samivolkan.github.io/Ototr/isler/alt2/?demo=task#projects), kullanıcının verdiği `?demo=task&v=fa54b29#projects` bağlantısının bu çalışma sırasında gerçekten sunduğu tasarımı korur. `v` parametresi geçmiş commit seçmez. Yayında sunulan `index-VCeMV535.js` dosyası `feffb11e2040503b754164138f8d9a53d82557dd` commit’indeki dosyayla SHA-256 düzeyinde eşleştirildi ve referans oradan alındı. Daha eski `fa54b29` kodu kullanılarak görünüm geriye alınmadı.

ERP menüsüne **Alt 2** eklendi; **Güncel Task** gerçek girişe gitmeye devam eder. Alt 2’nin kendi kopyalanmış stil/görsel dosyaları, kendi demo depolama anahtarları ve manifestleri vardır. Tasarım kodunun kaynak ve arşiv özetleri `isler/alt2/snapshot.json` içinde sabittir. Uyarlamalar bağımsız demo girişi/depolaması/manifesti, canlı API bağlantısını kapatan CSP ve Projeler ekranının açılmasını engelleyen tarih hatasının düzeltmesidir; tasarım ve iş akışı yeniden yazılmadı. Son etkinlikte dakika sayısı ile epoch-milisaniye birbirine karıştırılmıyor; mevcut “Recently active” sıralama etiketi “Son etkinlik” olarak Türkçeleştirildi. Mevcut tarayıcıdaki kişisel demo kayıtları otomatik taşınmaz. Yeni Alt 2 denemeleri asıl demoyu değiştirmez. Gelecek ana uygulama derlemeleri bu dizine yazmaz.

## Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| Çekirdek TASK, kişi otoritesi ve SQL geçmişi | 86 test geçti |
| Alt 2 dosya bütünlüğü/giriş/menü | 3 test geçti |
| Proje etkinlik tarihi regresyonu | 3 test geçti |
| ERP menüsü regresyonu | 2 test geçti |
| Operasyon, yaşam döngüsü ve kontrollü kapanış | 39 test geçti |
| Departman akışları ve demo dizini | 18 test geçti |
| Mevcut İK hesap yönetimi SQL’i | 2 test geçti |
| Atama kabulü ve teslim istemcileri | 5 test geçti |
| İK–TASK uçtan uca | 15 tarayıcı kontrolü geçti |
| Gerçek ERP kabul–teslim–onay akışı | 17 tarayıcı kontrolü geçti |
| Mobil örnek çalışma alanı | 37 kontrol, 19 örnek kullanıcı geçti |
| Mobil erişim, profil, Türkçe ekranlar ve gerçek ERP girişi | 7 kontrol geçti |
| Alt 2 bağımsız demo ve güncel masaüstü proje tarihleri | 7 kontrol geçti |
| Uygulama lint ve üretim derlemesi | Başarılı |

Tarayıcı testleri Chromium masaüstü ve dokunmatik mobil emülasyonda, izole yerel SQL veritabanıyla çalışır. Yeni hesap → davet → atama → ayrı kullanıcı oturumunda kabul, yönetici/rol güncelleme, pasifleştirme, şube değişikliği, mevcut taslak koruması, mükerrer e-posta ve yetkisiz hesap oluşturmanın reddi kontrol edildi. Gerçek İK SQL işlemleri kullanılır; e-posta sağlayıcısı ve kimlik doğrulama taşıması sentetiktir. Gerçek kişilere davet gönderilmedi, canlı iş kaydı veya hesap yetkisi test amacıyla değiştirilmedi. Fiziksel iPhone/Android ve gerçek davet e-postası teslimatı test edilmedi.

Tekrar: `npm --prefix tests/isler test`, `run test:operations`, `run test:workflow`; `run serve:hr` ardından ayrı terminalde `run browser:hr`. Alt 2 için `run browser:alt2`; port `ALT2_TEST_ORIGIN` ile belirtilebilir.

Ek birleşim kontrolünde, TASK dışındaki `google-management-bridge-behavior.test.mjs` dosyasının iki testi başarısız oldu: canlı yanıt taslağını yeniden üretme ve kalıcı onay/hukuk/şikâyet kaydına dönme. Aynı dosya ve bağımlılıkları `origin/main` sürümünden ayrı klasöre alınarak tekrar çalıştırıldığında aynı iki hata çıktı. Bu çalışmanın TASK test sonuçlarına dahil edilmedi; Google yorum köprüsü kodu değiştirilmedi. ERP menüsü, Alt 2 girişi ve Google yorum listesinin bütünlük testleri geçti.

## Canlı SQL düzeltmesi

İK'dan başka şubeye taşınan kişinin eski görev/proje/yardımcı ilişkileri, önceki doğrulamada başka kişilerin yeni normal görev kayıtlarını engelliyordu. Sorun önce izole veritabanında tekrarlandı. Eski ilişkiler aynı haliyle korunarak sonraki kayıtların yapılması sağlandı. Yeni kapsam dışı sorumlu/yardımcı/proje üyeliği ve ham kapanış denemeleri reddedilmeye devam eder.

Kullanıcının bu fonksiyon değişikliğine açık onayıyla `20261218204703_task2_transferred_person_history` Supabase geçişi uygulandı. Değişen fonksiyon: `app_private.task2_workspace_dispatch(text,jsonb)`. Mevcut iş kayıtları, hesap rolleri ve fonksiyon erişim yetkileri değiştirilmedi. Önceki tanım yerel çalışma klasöründe yedeklendi. Satır sonları normalize edilmiş önceki kaynak MD5 özeti `326243e4199ebf06ac3605a5b6e72785`, sonraki özet `043286fceac64e3506ba74e800df0dc6`. Son okumada düzeltme işareti doğrulandı; `security definer=true` ve erişim listesi `{postgres=X/postgres}` değişmedi. Görev/hesap işlemleri sentetik yerel veritabanında test edildi; canlıda gerçek personel taşınarak veya görev yazılarak test yapılmadı.
