# Profil fotoğrafı ve komutla görev oluşturma

Ana Sayfa’da **Komutla görev oluştur**, **Yeni görev** düğmesinin hemen solundadır. Görevler ekranındaki eski sürekli açık komut alanı kaldırılmıştır; Oluştur menüsünden de aynı pencere açılır.

Talimat → eksik bilgileri tamamlama → düzenlenebilir önizleme → açık kayıt onayı. Görevler analiz aşamasında kaydedilmez. Tarih, sorumlu ve proje tahmin edilerek atanmaz. Aynı başlık, proje, sorumlu ve tarihle kayıtlı işler tekrar oluşturulmaz. Tek komutta en fazla 50 görev ve 12.000 karakter kabul edilir.

Demoda Türkçe tarih ve talimat kuralları kullanılır. Canlı ERP’de `task-command-plan` Edge Function, oturumu ve görev oluşturma yetkisini doğrulayarak OpenAI Responses API üzerinden yapılandırılmış öneri üretir. `OPENAI_API_KEY` yalnız sunucudadır; model `TASK_COMMAND_MODEL`, ardından `OPENAI_MODEL`, ardından `gpt-5-mini` ile seçilir. Yapay zekâ kullanılamıyorsa arayüz bunu belirtir ve temel çözümlemeyle onaylı önizlemeyi açar. Ek açıklama gerektiren bir plan, açıklama yeniden analiz edilmeden kaydedilemez. Model çıktısı doğrudan görev oluşturamaz. Veritabanı bütçesi kullanıcı başına 10 dakikada 12 analize izin verir.

Canlı kayıt, mevcut sürümlü ve atomik TASK2 çalışma alanı kaydını kullanır. Sunucu yanıtı kaybolursa sabit görev kimlikleri okunarak kayıt sonucu doğrulanır. Çalışan hesaplarında görev numarası üretimi artık proje sayacını değiştirmez. Ortak kayıtta oturumun `me` ve kişi rol görünümleri korunur; ERP yetkileri sunucudaki aktif hesap ve rol kayıtlarından gelmeye devam eder. Çalışanlara proje düzenleme yetkisi verilmez.

Çalışan kartındaki kamera veya Ayarlar → Profil üzerinden fotoğraf eklenir, yakınlaştırılır, konumlandırılır, değiştirilir veya kaldırılır. JPG/PNG/WebP, en fazla 5 MB ve 25 megapiksel; tarayıcı 384 × 384 JPEG üretir, metadata ve orijinal dosya saklanmaz. Fotoğraf kişi kartı, organizasyon, rehber, görev satırları ve ortak avatar bileşenlerinde görünür.

Demo fotoğrafları ayrı IndexedDB kayıtlarıdır ve bu tarayıcıda kalır. Demo yöneticisi kadrodaki aktif profilleri, çalışan yalnız kendi profilini düzenler. Canlıda her aktif hesap yalnız kendi fotoğrafını değiştirebilir. Aynı şube çalışanları ve yetkili merkez İK/CEO/genel müdür fotoğrafları kendi personel kapsamlarında okuyabilir. Küçük görsel özel şemada, RLS açık ve doğrudan erişimi kapalı tabloda saklanır; görev JSON’una veya CSV’ye girmez. Sürüm kontrolü başka sekmedeki değişikliğin ezilmesini engeller.

Gerekli sunucu değişiklikleri:

- `20261216003931_task2_profile_photos_and_command_budget.sql`
- `20261216003944_task2_workspace_client_identity.sql`
- `20261216014248_task2_roles_and_assignment_integrity.sql`
- `20261216014305_task2_private_visibility_and_preferences.sql`
- `20261216014713_task2_pending_account_assignment_guard.sql`
- `20261216020019_task2_preserve_filtered_history_on_write.sql`
- `supabase/functions/task-command-plan` (JWT doğrulaması açık)

Kişi bazlı kayıt, özel görev erişimi, eşzamanlı işlemler ve kullanıcı kabul kontrolleri [Görev oluşturma ve kullanıcı testleri](task-user-acceptance.md) belgesindedir.

Kontrol komutları: `isler/gr8r` altında `npm run lint` ve `npm run build`; `tests/isler` altında `npm test`, `npm run test:workflow`, `npm run browser:profile-command`, `npm run browser:directory`, `npm run browser:workflow`. Tarayıcı kontrolleri `node local-server.mjs` ile açılan ayrı PGlite veritabanını kullanır; gerçek ERP çalışanlarına test görevi veya test fotoğrafı yazmaz. Model soru/yanıt akışı izole yanıtlara karşı denenir; gerçek kullanıcı oturumuyla OpenAI çağrısı bu testin kapsamı dışındadır.
