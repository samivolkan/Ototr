# E-posta beklemeden çalışan ekleme ve çıkarma

TASK içindeki **Çalışan ekle / Davet et**, mevcut İK hesap merkezindeki hızlı ekleme formunu açar. Doğrudan [hesap merkezinden](https://samivolkan.github.io/Ototr/gm-ik2/accounts.html) de **Hızlı çalışan ekle** seçilebilir.

1. Ad soyad, giriş e-postası, ERP rolü ve gerekiyorsa şube seçilir.
2. **Giriş hesabını şimdi aç** varsayılan olarak açıktır. 16 karakterlik ilk şifre otomatik üretilir; yönetici isterse değiştirir.
3. **Çalışanı ekle ve aç** seçilir. Davet veya doğrulama e-postası gönderilmez. Giriş hesabı yönetici işlemiyle doğrulanır ve aynı işlemde İK personeline bağlanır.
4. Başarılı sonuçta giriş bilgileri bir kez kopyalanabilir. Bu ekran kapanınca şifre alanları temizlenir. Çalışan, e-posta ve ilk şifreyle ERP/TASK’a giriş yapar.

Kişinin kaynağı yine `public.app_users` ve mevcut İK merkezidir. Görev ve organizasyon aynı kimliği okur; ayrı çalışan kopyası oluşturulmaz. Görev atanabilmesi için normal proje/şube yetkileri geçerlidir. **Giriş hesabını şimdi aç** kapatılırsa önceki yalnız-personel-kaydı ve daha sonra isteğe bağlı davet akışı korunur.

Çalışanı çıkarmak için satırdaki **Pasifleştir** seçilir. Açılan kısa işlem penceresinde pasifleştirme tamamlanır; kişinin ERP/TASK erişimi kapanır. Eski görevler, teslimler ve atama geçmişi silinmez. **Yeniden etkinleştir**, aynı kişi ve mevcut giriş hesabını kullanır. Mobilde satırlar işlem düğmelerinin görünür olduğu kartlara dönüşür.

## Sunucu uygulaması

- `20261218213159_hr_quick_accounts` geçişi canlıya uygulandı. Yeni `hr_quick_account_operation` RPC’si yalnız `service_role` tarafından çağrılabilir. Merkez yöneticisi her çağrıda yeniden doğrulanır. CEO ve kişinin kendi hesabını pasifleştirme gibi mevcut sınırlar korunur. Genel müdürün doğrudan İK/üst yönetim şifresi oluşturmasına izin verilmez.
- Canlı RPC gövdesinin özeti `e1b8ca81665889712cda21a40b0df274` olarak yerel test edilen SQL ile eşleştirildi. Yetkisiz canlı HTTP isteği `401` ile reddedildi; kontrol sırasında hesap veya iş kaydı oluşturulmadı.
- Yeni özel tablo yalnız hesap açılış isteklerini, parolasız personel bilgilerini ve işlem durumunu tutar. Kimlik sağlayıcısında giriş açılmadan çalışan dizinine etkin kişi eklenmez. İşlem tamamlandığında tek İK kaydı ve `quick_create` denetim kaydı oluşur.
- `hr-account-management` servisi sürüm **4** olarak yayımlandı; JWT doğrulaması açık kaldı. Yeni yol Supabase Admin `createUser` çağrısında `email_confirm:true` kullanır. Yönetici yetkisi ve kayıt uygunluğu bu çağrıdan önce kontrol edilir. Genel kullanıcı kayıt/doğrulama ayarları değiştirilmedi.
- Var olan bir Auth hesabı e-posta eşleşmesiyle ele geçirilmez. Yalnız bu hesap açılış isteğine ait sunucu işaretleriyle oluşturulmuş ve doğrulanmış hesap tamamlanabilir. Çift tıklama, zaman aşımı ve kaybolan cevaplar aynı kimlikle uzlaştırılır. Tamamlanmış istek tekrar oynatıldığında mevcut şifre değiştirilmez ve pasif kişi yeniden açılmaz.
- Yalnız personel kaydı açma yolu da hızlı hesap rezervasyonunu kontrol eder; iki işlem aynı e-postayla eşzamanlı olarak ayrı kişiler oluşturamaz. Mevcut hesap yönetimi SQL fonksiyonu değiştirilmedi; normalize kaynak özeti `0c78af669d5fcd6b61e3fe4e587a16ef` olarak korundu.
- Şifre yalnız form belleğinde, giriş oluşturma isteğinde ve kimlik sağlayıcısının normal şifre altyapısında işlenir. İK işlem geçmişine, görev verisine, URL’ye veya tarayıcı deposuna yazılmaz. Cevap kaybolmuşsa arayüz bilinmeyen bir şifreyi yeni verilmiş gibi göstermez; gerekirse mevcut **Şifre belirle** işlemi kullanılır.

## Kontroller

**106 otomatik test geçti:** TASK çekirdeği ve yeni hesap işlemleri 104; mevcut İK hesap/organizasyon SQL testleri 2. Yeni testler arasında 9 hesap açılışı/SQL/şifre üretimi ve 3 gerçek edge giriş noktası yetki/yönlendirme kontrolü bulunur.

**25 tarayıcı kontrolü geçti:** hızlı giriş/çıkarma için 10; mevcut İK–TASK eşleşmesi için 15. Hesap oluşturma, ayrı mobil oturumda ilk şifreyle giriş, görev alma/kabul, pasifleştirme sonrası erişim kapanması, yeniden açılış, kayıp HTTP cevabı, mükerrer kayıt ve yetkisiz giriş denemeleri kontrol edildi. 390 px ve 320 px mobil genişlikte form ve işlem düğmeleri kontrol edildi; taşma giderildi. Alt 2 ve ana TASK tasarım dosyaları değiştirilmedi.

Testler izole SQL veritabanı ve sentetik Auth sağlayıcısıyla çalışır. Canlı çalışan oluşturularak/pasifleştirilerek test yapılmadı; gerçek e-posta gönderilmedi. Fiziksel telefon ve gerçek son kullanıcı şifresiyle canlı giriş testi yapılmadı. Canlıda servis sürümü, yetki sınırları ve yayımlanan arayüz dosyaları ayrıca kontrol edilir.

Tekrar çalıştırma: `npm --prefix tests/isler test`; `run serve:hr` ardından `HR_TEST_ORIGIN=http://127.0.0.1:44110 npm --prefix tests/isler run browser:hr:quick`. İK regresyonu için yeni, temiz bir test sunucusunda `run browser:hr` kullanılır.
