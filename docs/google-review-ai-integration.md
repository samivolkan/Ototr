# Google Yorum AI entegrasyonu

## Amaç

ERP içindeki **Google Yorumlar** modülünde, yorum ve puana göre insan üslubunda yanıt taslağı üretir. Taslaklar hiçbir zaman doğrudan Google'a gönderilmez; önce genel merkez onay kuyruğuna alınır.

## Güvenlik modeli

- `OPENAI_API_KEY` yalnızca Supabase Edge Function sırrıdır; HTML, JavaScript veya Git deposuna yazılmaz.
- Kullanıcının isimle kişiselleştirme talebi doğrultusunda Google yorumunda herkese açık görünen ve ad soyada benzeyen isim, şube/konum, yıldız puanı ve yorum metni OpenAI'ye iletilir. Yeni alternatif istenirken önceki taslak da karşılaştırma için gönderilir. ERP müşteri kayıtları, telefon, plaka veya gizli anahtarlar bağlam olarak eklenmez; herkese açık yorum kendi içinde bu tür bilgiler içerebilir. Modelden özel bilgileri yanıtta tekrarlamaması istenir.
- OpenAI Structured Outputs ile yanıt, risk rotası ve insan onayı zorunluluğu şemaya bağlanır.
- Girdi ve çıktı moderasyonu etkinleştirilmiştir.
- Hukuk/dava/iade/güvenlik/kişisel veri/ciddi teknik hata iddiası otomatik yayınlanamaz.
- Google OAuth yenileme hatalarında yanıt kaybolmamalı; yayın servisi `pending -> publishing -> published|failed` durum makinesi ve idempotency anahtarı kullanmalıdır.

## Kurulum

1. Supabase projesinde `OPENAI_API_KEY` sırrını tanımlayın.
2. Varsayılan ekonomik model `gpt-6-luna` ve reasoning effort `low` kullanılır. Yalnız yorum servisini değiştirmek için `GOOGLE_REVIEW_OPENAI_MODEL` kullanın; eski `OPENAI_MODEL` ayarı da desteklenir. Kapatılan `gpt-5-mini` ve `gpt-5-mini-2025-08-07` ayarları otomatik olarak `gpt-6-luna` ile karşılanır.
3. `supabase/functions/google-review-ai` fonksiyonunu JWT doğrulaması açık olarak dağıtın.
4. ERP kullanıcı oturumu açıkken Google Yorumlar ekranında **Yanıt Taslağı Oluştur** düğmesini kullanın.

16.12.2026 tarihinde doğrulanan Standard liste fiyatı, milyon token başına `gpt-6-luna` için girdi 0,10 USD, önbellek girdisi 0,01 USD ve çıktı 0,50 USD'dir. Kullanım kaydı sağlayıcının bildirdiği gerçek token sayılarını kullanır; `OPENAI_PRICING_JSON` içindeki tam model eşleşen fiyat varsa önceliklidir. Farklı veya bilinmeyen model adına fiyat tahmin edilmez. Ayrı önbellek yazım tokenı bildirilirse mevcut muhasebe şeması bu ücreti kapsamadığı için toplam maliyet `null` kalır; eksik toplam kesin maliyet gibi gösterilmez. Kaynak: https://developers.openai.com/api/docs/pricing

Model arızasından kalan taslaklar sınırsız otomatik ücretli denemeye açılmaz. Yetkili bakım sırasında mevcut operasyon kuyruğunda tek denemelik `auth_recheck` takibi kullanılabilir; mevcut veritabanı tetikleyicisi bu yoldan hazırlanan taslakları insan onayında tutar. Mevcut Google yanıtı veya bekletme doğrulaması başarısız olursa taslak yayınlanmaz.

## Google Business Profile canlı yayın fazı

Canlı yayın için her şubenin `accountId`, `locationId` ve sunucu tarafında şifreli OAuth refresh token eşleşmesi gerekir. Web istemcisi Google tokenı görmemelidir. Yayın uç noktası yalnızca onaylı taslağı kabul etmeli, Google `reviewId` ile idempotent çalışmalı ve gönderim sonrası Google'dan tekrar okuyarak doğrulamalıdır.

## Kabul kriterleri

- Aynı yorum için yeniden üretim farklı ama marka standardına uygun bir taslak verebilir.
- 1-2 yıldız ve hukuki iddialar insan onayı zorunlu döner.
- API kapalıysa güvenli yerel taslak görünür ve bunun API taslağı olmadığı açıkça belirtilir.
- Onay kuyruğuna alma Google'a gönderim yapmaz.
- Anahtar veya OAuth tokenı tarayıcı kaynaklarında bulunmaz.

## Otomatik yenileme ve yayın

- Test edilen değişiklikler `main` dalına gönderildiğinde GitHub Pages dağıtımı otomatik başlar. Dağıtımın başarılı olduğu ve canlı dosyaların gönderilen sürümle eşleştiği kontrol edilmelidir.
- Google Yorumlar ekranı açıldığında yorumlar kendiliğinden alınır. Ekran açık, görünür ve çevrimiçiyken Google yorumları beş dakikada, ortak görev/onay listesi bir dakikada yenilenir.
- Başka ekrandayken, sekme gizliyken veya yanıt/görev düzenleyicisi açıkken arka plan yenilemesi bekler. Düzenlenen metin ve şube/filtre seçimi korunur.
- Yorum ve görev yenilemesi tamamlandıktan sonra cevapsız ve kayıtlı taslağı olmayan yorumların AI yanıtları otomatik hazırlanır. Sayfa kapalıyken çalışan bir sunucu zamanlayıcısı değildir.
- Başarısız yenilemede son başarılı veri tutulur ve hata gösterilir; aynı anda ikinci senkronizasyon başlatılmaz.

## Senkronizasyon performansı

- `sync_reviews`, tek ERP yetki kontrolü ve tek Google erişim anahtarı yenilemesiyle şube yorumlarını okur. Anahtar yalnız sunucuda kullanılır.
- Hesap/konum keşfinin ve yorumların tüm sayfaları okunur. Bağımsız şubeler sınırlı paralellikle işlenir; aynı şubenin sonraki sayfası önceki sayfa anahtarını bekler.
- Şube eşleşmesi sunucuda kesin mağaza koduyla yapılır. Başarısız şube son başarılı verisini korur; başka şubedeki hata başarılı sonuçları gizlemez.
- Google'ın bildirdiği toplam yorum sayısı ile alınabilen yorum sayısı farklıysa arayüz bu farkı belirtir. Cevap bekleyen sayı yalnız alınan yorumlara dayanır; eksik yorum uydurulmaz.
- Her senkronizasyon Google'dan yeniden okur; performans için eski yorum sonucu önbelleğe alınmaz.

## Hazır yanıt kartları

- Yorum solda, kayıtlı AI yanıtı ve işlemler sağdadır. Yanıtlanmış yorumlarda mevcut Google yanıtı gösterilir ve otomatik değiştirilmez.
- Ekran görünürken en fazla iki taslak aynı anda hazırlanır. `prepare_draft` her yorum kimliği için veritabanında tek hazırlık rezervasyonu oluşturur; başka oturum mevcut kaydı alır, ikinci AI çağrısı açılmaz.
- Başarılı hazırlık `approval_pending` olarak kalıcı kaydedilir. Başarısızlık `draft_failed` durumudur ve yalnız açık yeniden deneme ile tekrar AI çağrılır. Yarım kalan hazırlıklar sürüm/deneme kimliği kontrolüyle kurtarılır.
- Sunucu Google'dan doğru yorumu ve şubeyi doğrular; hazırlık sırasında yorum veya mevcut yanıt değişirse taslak onaya geçirilmez.
- Kartta düzenleme ve kaydetme, yeniden üretme, açık onay kutusu ve **Onayla ve gönder** bulunur. Onay yalnız görülen kayıt kimliği, sürüm ve metne bağlıdır; metin veya sürüm değişince sıfırlanır.
- Otomatik hazırlık hiçbir zaman yayın onayı vermez. Taslaklar, görevler ve Google'ın mevcut yanıtları korunur.

## Yorum Merkezi görünümü

- `assets/google-review-center.css` yalnız `#page-google-reviews` alanını biçimlendirir. Sıcak açık/koyu yüzeyler, serif başlıklar, kompakt şube ve puan özetleri kullanılır; ERP kabuğu ve kırmızı yayın düğmesi korunur.
- Masaüstünde yorum solda, yanıt sağda; dar ekranda aynı kartın altında gösterilir. Şube ve filtre seçimleri `aria-pressed` ile bildirilir.
- Google'ın bilinen çeviri eki kapalı bir “Google çevirisini göster” bölümünde sunulur. Özgün yorum ve çeviri güvenli biçimde kaçırılır; kayıttaki yorum veya AI'ya iletilen metin değiştirilmez.
- Referans prototipin örnek hedefleri, tahminleri, puan geçmişi ve rol anahtarı canlı veri ya da yetki özelliği olarak kullanılmaz. Mevcut gerçek veri ve insan onayı akışı devam eder.

## Kişiselleştirilmiş yanıt kalitesi

- Tam ad gibi görünen Google profil ismi doğal bir hitapta kullanılabilir. İsim tahmini kimlik doğrulaması değildir; takma ad, işletme adı, sayı içeren kullanıcı adı veya belirsiz isimde kişisel hitap yapılmaz. Cinsiyete dayalı Bey/Hanım tahmini yapılmaz.
- Yanıt uzunluğu yorumun ayrıntısına göre ayarlanır. Normal yorumda daha kapsamlı ve somut, çok kısa yorumda daha öz, yalnız yıldızda deneyim uydurmayan bir yanıt hazırlanır. Gövde en fazla 1200 karakterdir; doğru şube imzasını sunucu ekler.
- Yerel SEO yaklaşımı doğal şehir/ilçe ve oto ekspertiz bağlamıdır. Anahtar kelime yığını, satış promosyonu, doğrulanmamış hizmet/ücret/çalışma saati ve arama sıralaması garantisi kullanılmaz.
- Kart ve düzenleyicideki **Yeni yanıt hazırla** önceki taslağı karşılaştırma verisi olarak iletir. Model farklı açılış, cümle yapısı ve kapanış üretir. Aynı metin veya yalnız hitabı değiştiren eşdeğer yanıt yeni taslak olarak kabul edilmez.
- Yeni üretim başarısız olursa mevcut metin korunur. Başarılı yeni taslak için eski onay sıfırlanır; kaydetme ve yayın yine ayrı işlemlerdir. Karttaki yeni taslak kaydedilir, Google'a gönderilmez.
- Başvuru için kaynaklar: [OpenAI prompt engineering](https://developers.openai.com/api/docs/guides/prompt-engineering), [Google yorum yanıtları rehberi](https://support.google.com/business/answer/3474122?hl=tr).

## Google yayın doğrulaması

- Canlı bir yanıtta Google, onaylanan Türkçe metne `\n\n(Translated by Google)\n` ve İngilizce çevirisini ekledi. Eski tam metin karşılaştırması bu yanıtı yanlışlıkla belirsiz yayın ve ardından çakışma olarak işaretledi.
- Doğrulama önce birebir eşleşme arar; yalnız bu gözlemlenen işaretin ayırdığı çeviri eki için onaylanan asıl metni birebir karşılaştırır. Harf, noktalama ve içerik farkları yok sayılmaz. Bu biçim gözlemlenen API davranışıdır; Google'ın belgelenmiş çeviri ayrıştırma sözleşmesi değildir.
- Daha önce insan tarafından onaylanmış başarısız kayıtlar `verify_reply` ile yeniden okunabilir. Bu işlem Google'a PUT yapmaz; onay kaydı olmayan bir taslağı yayımlanmış saymaz.
- Google'ın `reviewReplyState` alanındaki `PENDING` ve `REJECTED` durumları başarılı yayın sayılmaz. Belirsiz sonuçları kurtarma işlemi aynı yanıtı otomatik yeniden göndermez.
- Tekil Google sorgusu yanıtı boş döndürürse aynı hesap/konumun güncel yorum listesi tüm sayfalarıyla kontrol edilir. Yalnız aynı yorum kimliği ve konum adı eşleşen kayıt doğrulamaya alınır; eksik, çelişkili veya yarım veri yeni gönderime izin vermez. Doğrulamanın kaynağı ve zamanı kayıt üzerinde tutulur.
- Son bilinen durum `PENDING` iken tekil sorgu metni döndürüp durum alanını atlıyorsa güncel liste de okunur. Böylece listede `APPROVED` olarak doğrulanmış bir yanıt eski bekleme durumunda kalmaz. İki kaynak da durum bildirmiyorsa onay varsayılmaz; açık `PENDING` veya `REJECTED` korunur.
- Resmî API kaynakları: [ReviewReply ve moderasyon durumları](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews#ReviewReply), [updateReply yanıtı](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews/updateReply).

## Gönderim sonrası takip ve Google bağlantısı

- Google'ın teslim aldığını doğruladığı yanıtlar “Yanıt gönderildi, kontrol ediliyor” durumunda gösterilir. Teslim alındığı henüz doğrulanamayan ağ sonuçları ayrıca “Gönderim sonucu kontrol ediliyor” olarak belirtilir.
- Google Yorumlar sayfası açık, görünür ve çevrimiçiyken bekleyen onaylı kayıtlar dakikada en fazla bir kontrol olacak şekilde sırayla doğrulanır. Bu işlem yalnız `verify_reply` çağırır; yeniden yanıt göndermez veya insan onayı üretmez.
- Açık düzenleyici, modal, kilitli oturum ve gizli sekmede otomatik kontrol bekler. Ağ hatalarında kontrol aralığı en fazla beş dakikaya çıkar. Sayfa kapalıyken sunucuda çalışan bir zamanlayıcı değildir; yeniden açıldığında kalıcı kayıtlardan devam eder.
- Doğrulanmış yayınlar ve Google'ın reddettiği veya gerçek içerik çakışması olan kayıtlar otomatik kontrol kuyruğundan çıkar. Kullanıcı mevcut elle doğrulama seçeneğini kullanabilir.
- Google'a göre yanıt incelemesi genellikle 10 dakikayı bulur, bazı durumlarda 30 güne uzayabilir. ERP'nin kontrol sıklığı, Google'ın inceleme süresi için garanti değildir. [Google İşletme Profili Yardımı](https://support.google.com/business/answer/3474050?hl=tr)
- Google'ın sağladığı geçerli `reviewReplyUrl` ile karttaki “Google’da yorumu aç” bağlantısı ilgili yoruma gider. Bağlantı verilmemişse düğme açıkça “Google’da şubeyi aç” olarak şube profiline gider; yorum kimliğinden hayali bir bağlantı üretilmez.
- Canlı API'nin döndürdüğü `business.google.com/.../.../reviews/...` bağlantıları desteklenir. Yalnız izin verilen Google HTTPS adresleri kabul edilir; farklı alan adı, kullanıcı bilgisi, yönlendirme parametresi ve hatalı yol engellenir. Tanı kaydı URL değerini veya müşteri metnini içermez.

## Dashboard ve aylık hedefler

İnegöl geçici olarak aktif görünümden ve ekranın senkronizasyon kapsamından çıkarıldı; eski veriler silinmedi. Nilüfer ve Gebze aktif. Başlık alanı kaldırıldı, bağlantı durumu üst satıra taşındı ve KPI kartları kompakt pastel renklere dönüştürüldü. Diğer ERP sayfalarının stili değişmez.

Dashboard gerçek yorum tarihlerini Europe/Istanbul takviminde aylık toplar, yinelenen kimlikleri ve gelecekteki/geçersiz tarihleri dışlar. Tam ve güncel listelerde doğrusal ay sonu tahmini sunar. Eski aylardaki yorum sayıları mevcut Google listesinden hesaplanır; silinen yorumların tarihsel anlık görüntüsü değildir. Hedef geçmişi yalnız kaydedilen aylardan oluşur; varsayılan/demo hedef atanmaz.

`google_review_targets` tablosu RLS ile kapalıdır, anon/authenticated doğrudan erişimi kaldırılmıştır. `targets_list` ve `target_save`, mevcut ERP bağlantı sahibi/izinli yönetici kontrolünden sonra service-role ile çalışır. Hedefler ay ve şubeye göre saklanır, sürüm kontrolü eşzamanlı kaydın üzerine yazmayı engeller. Google erişim anahtarı veya müşteri verisi bu tabloya yazılmaz. RLS-no-policy danışman notu kasıtlı kapalı erişim modelidir.
