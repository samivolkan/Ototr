# Görev oluşturma ve kullanıcı kabul kontrolleri

16 Aralık 2026. Kapsam: normal görev formu, satır içi oluşturma, komutla toplu oluşturma, sorumluya yansıma, kalıcılık, tamamlama, yetki ve eşzamanlı kayıt. Mevcut TASK2 arayüzü ve ERP oturumu korunur.

## Giderilen sorunlar

- Normal form sunucu onayından önce kapanıp başarı gösterebiliyordu. Kayıt onaylanana kadar bekler; hata halinde alanlar ve görev kimliği korunur. Çift tıklama ikinci kayıt üretmez. Yanıt kaybolursa sabit kimliklerle sunucudan sonuç doğrulanır.
- İki kullanıcı aynı sürümden görev oluşturduğunda kayıt çakışabiliyordu. Farklı kayıtlar ve alanlar üç yönlü birleştirilir; aynı alanın çelişen değişikliği açık hata üretir. Görev numarasını sunucu verir.
- Özel projeye üye olmayan sorumlu kendi görevini göremiyordu. Oluşturan, sorumlu, katılımcı, yardımcı, gözlemci ve bağımsız onaylayıcı ilgili görevi görebilir. Diğer özel görevler gizlidir; gözlemci ve onaylayıcıya genel düzenleme yetkisi verilmez. Filtrelenmiş kayıt gönderimi gizli işleri silemez veya üzerlerine yazamaz.
- FINANCE ve RECEPTION_STAFF hesapları bazı uçlarda izleyici sayılıyordu. Görev, analiz, teslim ve devir uçlarında çalışan yetkisi tutarlı hale getirildi. Sunucudaki rol ve aktiflik bilgisi esas alınır. İK rol değişikliği görev sürümü değişmeden açık oturuma yansır; hesabın erişimi kaldırılırsa eski görev ekranı açık kalmaz.
- Pasif veya giriş hesabı bağlanmamış personel yeni görev/devir hedefi olamaz. Önceki kayıtlar korunur. Giriş hesabı bekleyen personel, dizinde `invited` durumuyla ayrılır. İzleyiciye yürütülecek görev atanamaz; gözlemci olarak eklenebilir.
- Kişisel filtre ve görünüm ayarları kullanıcılar arasında taşınıyordu. Tercihler özel şemada, kapsam ve hesap anahtarıyla ayrıldı; ortak görev sürümünü değiştirmez.
- Kalıcı silmeden sonra filtrelenen geçmiş, yöneticinin sonraki görev kaydını engelliyordu. Tüm roller için görünüm dışında kalan kayıtlar sunucuda korunur. Değiştirilemez geçmiş silinmez veya yeniden yazılmaz. Hata önce başarısız regresyon testiyle yeniden üretildi, sonra düzeltildi.
- Satış ve pazarlama demo çalışanlarına görev oluşturabilecekleri örnek projeler eklendi. İş başlığındaki sıradan “proje”, “sorumlu” ve “öncelik” kelimelerinin komut alanı sanılıp başlığı kesmesi düzeltildi. Durum bilgisi eksik eski proje kayıtlarının arayüzü çökertmesi giderildi.

## Test kapsamı

| Kontrol | Sonuç ve sınır |
| --- | --- |
| Otomatik testler | 68 veritabanı, HTTP, komut, yetki ve birleştirme testi + 17 iş akışı/kadro testi: 85 başarılı. |
| Demo kişi matrisi | 19 kişi: izleyicide oluşturma engeli; diğer 18 kişide oluşturma, Görevlerim ve yenileme. Özel projeden 18 kişiye ayrı görev atama ve her sorumluda tamamlama. |
| ERP rol matrisi | Gerçek kadronun rol/kapsam dağılımını temsil eden, sahte kimlikli 18 ayrı tarayıcı oturumu. Her birinde oluşturma → sunucu kaydı → Görevlerim → yenileme → tamamlama. |
| Hata ve yetki senaryoları | Eşzamanlı oluşturma, farklı görev numaraları, sunucu reddi ve tekrar deneme, kayıp yanıt, özel görev izolasyonu, gözlemci, başka şube, rol değişikliği ve pasif oturum. Matris toplamı 82 başarılı senaryo, sıfır tarayıcı çalışma hatası. |
| Önceki arayüz uyumluluğu | Eski demo, 320/360/390/430 piksel mobil görünüm, ERP oturumu, PWA, ayarlar, arşiv/geri yükleme/kalıcı silme ve silme sonrası yeniden kayıt başarılı. Profil/komut, rehber, altı modül akışı ve Türkçe arayüz tarayıcı kontrolleri de geçti. |
| Canlı veritabanı okuma kontrolü | Giriş hesabı bağlı 17 aktif kullanıcının kimlik/kapsam/rol ve atanmış görev görünürlüğü, işlem kapsamındaki kimlik bağlamıyla RPC üzerinden doğrulandı. Bu işlem gerçek parola ile tarayıcı oturumu testi değildir. |
| Canlı şema kontrolü | Dört geçiş uygulandı. Ham çalışma alanı dağıtıcısının doğrudan erişimi kapalı; kişisel tercihler tablosunda RLS açık. Güvenlik, performans ve sağlık kontrolleri tamamlandı; kritik bulgu yok. |

Demo kişi geçişleri tek tarayıcının örnek verisinde çalışır. `?demo=task` verileri cihazlar arasında paylaşılmaz. Ortak sunucu kaydı ve ayrı kullanıcı oturumları ERP girişli `/isler/app/` yolunda çalışır.

Gerçek çalışanlara test görevi, bildirim veya fotoğraf yazılmadı; personel ve giriş hesapları değiştirilmedi. Canlı OpenAI çağrısı yapılmadı. Model yanıtı, açıklama soruları ve hizmet kesintisi davranışları izole yanıtlarla test edildi. Bu rapor görev akışını kapsar; ERP'nin diğer tüm modülleri için genel kabul belgesi değildir.

## Tekrarlama

`isler/gr8r`: `npm run lint` ve `npm run build`.

`tests/isler`: `npm test` ve `npm run test:workflow`. Bağımlılıklar `npm ci` ile kurulur.

Bu otomatik testler, lint ve derleme `.github/workflows/task-module-tests.yml` ile ilgili değişikliklerde GitHub Actions üzerinde de çalıştırılır. Tarayıcı matrisi aşağıdaki ayrı yerel kabul kontrolüdür.

- Bir terminalde `npm run serve`, diğerinde `npm run browser`. Profil, komut, rehber ve akış testleri de bu izole sunucuyu kullanır. Paylaşılan fixture verisini değiştiren tarayıcı paketleri aynı sunucuda sırayla çalıştırılmalıdır.
- Ayrı terminalde `npm run serve:users`, diğerinde `npm run browser:users`. Bu sunucu 43825 portunda, ayrı bellek veritabanıyla çalışır.
- Tarayıcı testleri Chromium için `CHROMIUM_PATH` veya `/usr/bin/chromium` kullanır. Gerçek ERP adresi veya gerçek kullanıcı parolası kabul etmezler.

Sunucu geçişleri: `20261216014248_task2_roles_and_assignment_integrity.sql`, `20261216014305_task2_private_visibility_and_preferences.sql`, `20261216014713_task2_pending_account_assignment_guard.sql`, `20261216020019_task2_preserve_filtered_history_on_write.sql`. Dosya sürümleri canlı geçiş geçmişiyle eşleştirilmiştir. `task-command-plan` Edge Function v2, JWT doğrulaması açık olarak yayımlandı.
