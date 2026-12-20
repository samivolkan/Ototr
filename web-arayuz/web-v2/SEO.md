# OtoTR teknik SEO ve yerel arama denetimi

**20 Aralık 2026, 17.15–17.20 TSİ** · İncelenen üretim alanı [ototr.com](https://ototr.com/). Bu belge mevcut sitenin ölçümüdür. Yeni tasarım için aşağıdaki maddeler geçiş ve kabul ölçütleridir.

## Yönetim özeti

**Önce mevcut 37 adresi koruyun.** Hiçbirinde doğrudan erişimi durduran bir bulguya rastlanmadı. Bir ana sayfa ve açılır pencerelerle geçiş yapılırsa mevcut yazı, şehir, şube ve kurumsal adreslere gelen ziyaretçiler kaybedilebilir. Her URL için çalışan eşdeğer içerik veya eski sisteme kesintisiz yönlendirme hazırlayın.

**Şubeyi bulunur ve aranabilir yapın.** Mevcut ana sayfanın ilk HTML yanıtında üç şubeye doğrudan bağlantı yok. Her şube iki bağlantı uzakta. Yeni ana sayfada aktif şubeler kendi adresleriyle yer almalı. Her şube sayfasında doğru şubeyi arayan, WhatsApp’ı açan, yol tarifi veren ve randevuya götüren bağlantılar görünür kalmalı.

**Fiyat ve yorum kaynağını tekilleştirin.** Nilüfer’in web sayfasında 169 yorum ve 5,0 puan görülürken aynı telefon ve adresle eşleşen kamuya açık işletme kaydında 177 yorum ve 4,9 puan görüldü. Ayrıca sık sorulan sorular ve paket tanıtımlarıyla işlem ekranı arasında kapsam farkları var. Bu metinler ortak, sürümlü bir kayıttan üretilmeli.

## Ölçüm sonuçları

| Kontrol | Gözlem | Geçiş ölçütü |
|---|---:|---|
| [XML site haritası](https://ototr.com/sitemap.xml) | 37 farklı adres, geçerli XML | Üretimde mevcut adreslerin tamamını karşıla |
| Doğrudan GET yanıtı | 37/37 HTTP 200, yönlendirmesiz | Adres korunuyorsa 200, kalıcı taşınmışsa tek adımlı yönlendirme |
| Canonical | 37/37 adresin tamamı kendini gösteriyor | Sorgu ve kampanya parametreleri dışarıda kalmalı |
| Sayfa dili, tek H1, robots | 37/37 Türkçe, tek ana başlık ve index/follow | Taslak ve yönetim sayfaları ayrı tutulmalı |
| Başlık ve açıklama | 37 farklı başlık ve 37 farklı meta açıklama | Her açık sayfanın içeriği ile eşleşmeli |
| JSON-LD | 37 sayfada ayrıştırılabilir veri, 36 BreadcrumbList, 12 BlogPosting, 3 AutomotiveBusiness | Söz dizimi kontrolüne ek olarak görünen bilgiyle eşleştir |
| Open Graph görseli | 26/37 mevcut | Paylaşılan her sayfa için uygun doğrulanmış kapak sağla |
| Görsel etiketi | 57 img, 57 alt özniteliği, 9 boyut eksikliği | Genişlik ve yükseklik ver, dekoratif alt metnini boş bırak |
| Ana sayfadan erişim | 12 URL bir, 19 iki, 3 üç, 2 dört bağlantı uzakta | Şube ve hukuk bağlantılarına ilk HTML’den tek adımda eriş |
| Örnek görsel dosyaları | 25/25 HTTP 200 | Görsel değişiminde aynı kontrolü yinele |

Kapsam, [robots.txt](https://ototr.com/robots.txt), haritadaki bütün URL’ler, bazı adres varyantları ve şube, blog, paket ve ana sayfa görselleridir. Ölçüm GET ile sunucudan gelen HTML, HTTP başlıkları ve bağlantı grafiği üzerinden yapıldı. Haritadaki 37 URL’nin hepsine ana sayfadan bağlantılar üzerinden ulaşılabildi. Bağlantı derinliği hesabında JavaScript’in sonradan eklediği öğeler ve harita dışındaki URL’ler yok. HTML’de alt özniteliğinin bulunması betimleme kalitesini kanıtlamaz. JSON-LD ayrıştırması, Google’ın zengin sonuç uygunluğunu doğrulamaz.

[HTTP ana adresi](http://ototr.com/), [www sürümü](https://www.ototr.com/) ve [paketler son eğik çizgili sürümü](https://ototr.com/paketler/) tek yönlendirme ile beklenen HTTPS adresine ulaştı. [Şube parametreli randevu](https://ototr.com/randevu?branch=2) GET 200 ve [randevu](https://ototr.com/randevu) canonical verdi. Genel tarayıcı grubu müşteri sayfalarını engellemiyor. Eğitim botları için ayrı kurallar var. Yeni robots dosyası oluştururken bunlar korunmalı.

## Öncelikli bulgular ve düzeltmeler

### 1. Şube bilgilerinin tek kaynaktan yayınlanması

| Şube | Randevu kimliği | Telefon | Pzt–Cum | Cumartesi | Pazar |
|---|---:|---|---|---|---|
| [Bursa Nilüfer](https://ototr.com/bursa/nilufer/oto-ekspertiz) | 2 | 0535 568 42 60 | 08.30–18.30 | 09.00–17.00 | 09.00–17.00 |
| [Bursa İnegöl](https://ototr.com/bursa/inegol/oto-ekspertiz) | 4 | 0554 223 15 16 | 08.30–18.30 | 09.00–16.00 | 10.00–16.00 |
| [Kocaeli Gebze](https://ototr.com/kocaeli/gebze/oto-ekspertiz) | 5 | 0530 446 33 06 | 08.30–18.30 | 08.30–17.30 | Kapalı |

Kaynaklar şube sayfaları ve [şube listesi](https://ototr.com/subeler). Telefonlar üç sayfanın HTML ve JSON-LD alanlarında eşleşti. [Genel merkez](https://ototr.com/iletisim) 0552 741 51 43. Bu numarayı şube telefonu olarak kullanmayın.

- Nilüfer’de [eşleşen işletme profili](https://www.google.com/maps/search/?api=1&query=OtoTR+Bursa+Nilufer&query_place_id=ChIJs4ef6RMEEQYRTfkOwwx-74s) ile web sayfasında adres, telefon ve saatler eşleşiyor. Puan ve yorum sayıları farklı. Güncel ve kullanımına izin verilen bir veri bağlantısı yoksa kalıcı sayı göstermek yerine profil bağlantısını verin. Farklı gözlem zamanları olabileceğinden değişimin nedenini varsaymayın.
- [Nilüfer’e özel alan adı](https://www.otoekspertiznilufer.com/) ve [www’siz adres](https://otoekspertiznilufer.com/) bu kontrol ağında aracı sunucudan bağlantı hatasıyla 503 verdi. Erişim farklı ağdan ve sunucu kayıtlarından doğrulanmadan genel kesinti ya da fiyat uyuşmazlığı sonucu çıkarmayın. Bağımsız alan adını ana şube adresiyle birleştirme kararı öncesinde mevcut arama trafiğini ve bağlantılarını kontrol edin.
- Gebze’de şube fotoğrafı yerine dosya adına göre [konsept şube görseli](https://ototr.com/assets/images/ototr-konsept-subesi.jpeg) kullanılıyor. Gerçek dış cephe ve iç alan fotoğraflarını şubeden alın. Temsili görseli açıkça etiketleyin.
- Ad, il, ilçe, açık adres, harita, koordinat, telefon, WhatsApp, saatler, tatil istisnaları, randevu kimliği ve yayın durumu aynı ERP kaydından gelsin. İçerik yetkilisi onaylamadan taslak şube, ana listeye ve site haritasına eklenmesin. Şube adı değişince kalıcı kimliği koruyun.
- Yayın sonrası ana sayfa, şehir listesi, şube detayı, mobil alt çubuk ve yapılandırılmış veriyi tek işlemde güncelleyin. Bu beş noktada iletişim verisi eşleşmedikçe yeni sürümü açmayın.

### 2. Paket ve güvence metinleri

- [SSS](https://ototr.com/sss) fiyatların şubeye göre değişebileceğini söylüyor. [Nilüfer](https://ototr.com/bursa/nilufer/oto-ekspertiz) ve diğer şubeler merkezi fiyatlandırma bildiriyor. Geçici ortak yanıt önerisi “Güncel KDV dahil ücreti ve kontrol kapsamını [paket karşılaştırmasında](https://ototr.com/paketler#karsilastir) görebilirsiniz. Randevu öncesi seçtiğiniz paketi kontrol edin.”
- [Paketler](https://ototr.com/paketler) sayfasında Uzman tanıtımı OBD taramasını ilave hizmet gibi anlatıyor. Dolu Dolu tanıtımı benzer şekilde kilometre, fiziksel airbag ve conta kontrollerini sayıyor. Aynı sayfadaki matris ve [randevu](https://ototr.com/randevu) OBD’yi Temel, diğer üçünü Uzman seviyesinden itibaren gösteriyor. Teknik birim hangi pakette hangi kontrolün yer aldığını teyit edip kartları, matrisi ve rezervasyonu aynı hizmet tablosundan üretmeli.
- Fiyatlar ana sayfa, paketler ve üç şube sayfasında eşleşti. Temel 6.500 TL, Uzman 9.500 TL liste ve 7.500 TL indirimli, Dolu Dolu 12.500 TL, OtoTR 360 Güvence 17.500 TL. İndirim tarihini ve sürümünü merkez yönetsin. [Güvence şartlarını](https://ototr.com/geri-alim-garantisi) paketle birlikte gösterin. Sadece süre ve kilometreyi yazarak koşulsuz taahhüt izlenimi vermeyin.

### 3. Blog, şube ve iç bağlantılar

[Blog](https://ototr.com/blog) beş kategoride 12 yazı listeliyor. İncelenen 12 yazının tümünde randevuya, 10’unda paketlere bağlantı var. Üç yazı doğrudan Nilüfer şubesine gidiyor. İnegöl ve Gebze’ye doğrudan giden yazı yok. Üç şubenin ilk HTML yanıtlarında da bloga bağlantı yok.

- Merkez yazısı bir kez yayınlanmalı. Şube, kendisiyle ilgili merkez yazısını aynı kalıcı URL’ye bağlantı vererek öne çıkarabilmeli. Şubeye özgü içerikte yerel yazar, sorumlu şube, yayın tarihi ve ilgili randevu bağlantısı görünmeli. İlçe adını değiştirerek aynı yazının kopyalarını oluşturmayın.
- [Ekspertiz hazırlık rehberinin](https://ototr.com/blog/ikinci-el-arac-alirken-ekspertiz-oncesi-yapilmasi-gerekenler) ilk HTML yanıtında aşağıdaki üç bağlantı yok. Mevcut metni genişletmek için önerilen yerleşim aşağıdadır.

| Mevcut bölüm | Eklenebilecek cümle |
|---|---|
| Bakım, servis ve hasar kayıtları | Hasar kaydında görünmeyen bir onarımı anlamak için [Tramer kaydı ile boya bulguları arasındaki farkı](https://ototr.com/blog/tramer-temiz-ama-boyali-cikti) inceleyin. |
| Şüpheli sesler ve uyarılar | Uyarı ışığını not ederken [OBD taramasında arıza kodlarının nasıl yorumlandığına](https://ototr.com/blog/obd-ariza-taramasi-nedir) bakın. |
| Raporu bir bütün olarak okumak | Boya tablosunu incelerken [aynı aracın parçalarındaki mikron değerlerini karşılaştırın](https://ototr.com/blog/boya-kalinligi-kac-mikron). |

- [Tramer yazısında](https://ototr.com/blog/tramer-temiz-ama-boyali-cikti) site haritasındaki tarih 13 Eylül, BlogPosting güncellemesi 14 Eylül 2026 TSİ. Güncelleme yayın tarihinden dört saniye önce görünüyor. Saat dilimlerini aynı temelde karşılaştırın. Yalnızca anlamlı içerik güncellemelerinde lastmod üretin. [Blog ana sayfasının](https://ototr.com/blog) lastmod değeri 29 Eylül olmasına karşın Aralık yazısını listeliyor. Kategori ve liste sayfaları için de anlamlı değişiklik olayını hesaba katın.
- 19 sayfada FAQPage mevcut. SSS’leri müşterinin sorusuna yanıt vermek için sürdürün. Google, SSS zengin sonuçlarını 7 Mayıs 2026’dan itibaren kaldırdığını [resmî değişiklik kaydında](https://developers.google.com/search/updates) bildiriyor.

### 4. Nilüfer rakipleri ve mobil erişim

| İncelenen resmî sayfa | Gözlenen özellik | OtoTR için karşılığı |
|---|---|---|
| [Otorapor Küçük Sanayi](https://otorapor.com/otorapor-bursa-nilufer-kucuk-sanayi-oto-ekspertiz) | Telefon, WhatsApp, randevu, yol, ödeme seçenekleri ve ek hizmetler | Yalnızca şubenin teyit ettiği ödeme ve hizmet bilgilerini ekleyin. |
| [Pilot Garage Nilüfer](https://pilotgarage.com/tr/bayiler/bursa-nilufer) | Randevu, arama ve yol tarifi birlikte | İlk ekranda ilgili şubeye üç doğrudan işlem sunun. |
| [Ümran Nilüfer](https://umranoto.com/bayilerimiz/bursa/nilufer-oto-ekspertiz) | İki telefon, gün bazlı saatler ve harita | Acil iletişim numarası ve özel gün saatlerini tek şube kaydında yönetin. |
| [OtoTR Nilüfer](https://ototr.com/bursa/nilufer/oto-ekspertiz) | Arama, WhatsApp, harita, randevu, paket süresi ve fiyatlar birlikte | Mevcut özelliği koruyun ve genel siteden seçilen şubeyle çalıştırın. |

Rakip kıyası kamuya açık sayfa gözlemleridir. Otorapor doğrudan GET denemesinde 403 verdi. Kıyas için arama hizmetindeki resmî sayfa kaydı kullanıldı. Marka sıralaması, arama hacmi, yerel harita konumu ve trafik payı hesaplanmadı.

Mobil kabul testi için şube seçimini değiştirin. Arama, WhatsApp, harita ve randevu hedeflerinin dördü de aynı şubeye geçmeli. Konum iznini reddedince ilçe araması çalışmalı. Kişisel bilgiler analiz olaylarına eklenmemeli.

### 5. Görseller ve performans

12 blog kapağının toplam dosya aktarımı 796.906 bayt, İnegöl’e yüklenen yedi fotoğrafın toplamı 501.396 bayt. Bu değerler her dosyanın ayrı indirilmesinden geliyor. Bir ziyaretçinin ilk yükte indirdiği toplamı göstermez. Ana görseli doğru piksel genişliğinde sunun. Ekran dışındaki kapakları gecikmeli yükleyin. Nilüfer’de bir, İnegöl’de yedi, Gebze’de bir img etiketi için eksik boyutları tamamlayın.

Google’ın [Core Web Vitals rehberine](https://developers.google.com/search/docs/appearance/core-web-vitals) göre mobil saha hedefleri 75. yüzdelikte LCP en fazla 2,5 sn, INP en fazla 200 ms ve CLS en fazla 0,1. Bu çalışmada saha verisi veya Lighthouse puanı ölçülmedi.

## Geçiş kontrolü

1. GitHub test adresinin sayfalarını noindex tutun. Bu kuralı okuması gereken arama botunu robots.txt ile engellemeyin. Test adresini üretim site haritasına eklemeyin. Yönetim alanı ve müşteriye ait raporlar ayrıca oturum ve yetki kontrolü gerektirir.
2. Aşağıdaki 37 adresi yeni yapıyla eşleştirin. Testte eşdeğeri olmayan bir adresi mevcut üretim uygulamasında koruyun. Yalnızca adresi kalıcı olarak değişen içerik için 301 veya 308 kullanın. İlgisiz sayfaları ana sayfaya yönlendirmeyin.
3. Merkez ve şube hesaplarıyla ayrı ayrı şube, yazı ve taslak deneyin. Bir şube başka şubenin taslağını okuyamamalı veya değiştirememeli. Yeni kayıt sonrası ana sayfa bağlantısı, ilgili listeler, başlık, canonical, JSON-LD ve site haritasını yeniden doğrulayın.
4. Gerçek alan adında yayın sırasında yalnızca herkese açık ve onaylı sayfalardan noindex kaldırın. Üretim alan adı ve site haritasını kontrol edin. Search Console’dan haritayı gönderin, ana sayfa, bir il, üç şube ve bir blog yazısı için URL Denetimi çalıştırın.
5. Türkiye, mobil ve web araması filtreleriyle son tamamlanan 28 günü önceki 28 günle karşılaştırın. Arama gösterimi, tıklama, CTR ve ortalama konumu ayrı izleyin. Arama, WhatsApp, harita, randevu başlatma, doğrulanmış rezervasyon ve gerçekleşen ekspertiz ayrı olaylar olmalı.

**Kapsam sınırı** · Search Console, Analytics ve işletme yönetim hesaplarında işlem yapılmadı. Harita gönderimi, indeks sayısı, gerçek dönüşüm, sıralama ve organik trafik artışı doğrulanmadı. Güncel rapor tüketiciye açık üretim sayfalarına aittir. Bu denetim müşteri veya başvuru kaydı oluşturmadı.

## Geçiş envanteri

Aşağıdaki tüm kaynaklar 20 Aralık 2026 tarihinde doğrudan HTTP 200 yanıtı verdi. Derinlik ana sayfadan gereken en az HTML bağlantısı sayısıdır. OG sütunu og:image alanının varlığını gösterir.

| Canlı yol | Derinlik | OG | Haritadaki son güncelleme |
|---|---:|---|---|
| [/](https://ototr.com/) | 0 | Var | 2026-10-04 |
| [/paketler](https://ototr.com/paketler) | 1 | Var | 2026-09-29 |
| [/sss](https://ototr.com/sss) | 1 | Yok | 2026-10-04 |
| [/subeler](https://ototr.com/subeler) | 1 | Yok | 2026-09-29 |
| [/randevu](https://ototr.com/randevu) | 1 | Yok | 2026-10-04 |
| [/kurumsal](https://ototr.com/kurumsal) | 1 | Var | 2026-09-29 |
| [/franchise](https://ototr.com/franchise) | 2 | Yok | 2026-09-29 |
| [/iletisim](https://ototr.com/iletisim) | 1 | Yok | 2026-09-29 |
| [/blog](https://ototr.com/blog) | 1 | Var | 2026-09-29 |
| [/aydinlatma-metni](https://ototr.com/aydinlatma-metni) | 4 | Yok | Belirtilmemiş |
| [/gizlilik-politikasi](https://ototr.com/gizlilik-politikasi) | 4 | Yok | Belirtilmemiş |
| [/cerez-politikasi](https://ototr.com/cerez-politikasi) | 3 | Yok | Belirtilmemiş |
| [/rapor-sorgula](https://ototr.com/rapor-sorgula) | 1 | Yok | 2026-09-30 |
| [/geri-alim-garantisi](https://ototr.com/geri-alim-garantisi) | 1 | Var | 2026-09-29 |
| [/blog/kategori/rapor-ve-olcum](https://ototr.com/blog/kategori/rapor-ve-olcum) | 2 | Var | 2026-09-11 |
| [/blog/kategori/model-rehberleri](https://ototr.com/blog/kategori/model-rehberleri) | 2 | Var | 2026-09-11 |
| [/blog/kategori/karar-ve-pazarlik](https://ototr.com/blog/kategori/karar-ve-pazarlik) | 2 | Var | 2026-09-11 |
| [/blog/kategori/elektrikli-ve-hibrit](https://ototr.com/blog/kategori/elektrikli-ve-hibrit) | 2 | Var | 2026-09-11 |
| [/blog/kategori/sektor-ve-mevzuat](https://ototr.com/blog/kategori/sektor-ve-mevzuat) | 2 | Var | 2026-09-11 |
| [/blog/pazarlik-payi-nasil-hesaplanir](https://ototr.com/blog/pazarlik-payi-nasil-hesaplanir) | 2 | Var | 2026-09-12 |
| [/blog/tramer-temiz-ama-boyali-cikti](https://ototr.com/blog/tramer-temiz-ama-boyali-cikti) | 2 | Var | 2026-09-13 |
| [/blog/fiat-egea-ekspertiz-kontrol-listesi](https://ototr.com/blog/fiat-egea-ekspertiz-kontrol-listesi) | 2 | Var | 2026-12-14 |
| [/blog/saticinin-ekspertizcisine-gitmek](https://ototr.com/blog/saticinin-ekspertizcisine-gitmek) | 2 | Var | 2026-09-22 |
| [/blog/oto-ekspertiz-acmak-yatirim-kalemleri](https://ototr.com/blog/oto-ekspertiz-acmak-yatirim-kalemleri) | 2 | Var | 2026-09-24 |
| [/blog/ikinci-el-elektrikli-arac-batarya-sagligi](https://ototr.com/blog/ikinci-el-elektrikli-arac-batarya-sagligi) | 2 | Var | 2026-12-14 |
| [/blog/boya-kalinligi-kac-mikron](https://ototr.com/blog/boya-kalinligi-kac-mikron) | 2 | Var | 2026-12-14 |
| [/blog/oto-ekspertiz-franchise-modelinde-seffaflik](https://ototr.com/blog/oto-ekspertiz-franchise-modelinde-seffaflik) | 2 | Var | 2026-11-05 |
| [/blog/ikinci-el-arac-alirken-ekspertiz-oncesi-yapilmasi-gerekenler](https://ototr.com/blog/ikinci-el-arac-alirken-ekspertiz-oncesi-yapilmasi-gerekenler) | 2 | Var | 2026-12-14 |
| [/blog/ototr-franchise-vizyonu-dogru-is-ortaklariyla-buyumek](https://ototr.com/blog/ototr-franchise-vizyonu-dogru-is-ortaklariyla-buyumek) | 1 | Var | 2026-12-14 |
| [/blog/obd-ariza-taramasi-nedir](https://ototr.com/blog/obd-ariza-taramasi-nedir) | 1 | Var | 2026-12-14 |
| [/blog/oto-ekspertizde-musteri-memnuniyeti](https://ototr.com/blog/oto-ekspertizde-musteri-memnuniyeti) | 1 | Var | 2026-12-14 |
| [/yazar/esat-dereligil](https://ototr.com/yazar/esat-dereligil) | 2 | Var | 2026-09-12 |
| [/bursa/oto-ekspertiz](https://ototr.com/bursa/oto-ekspertiz) | 3 | Yok | 2026-09-29 |
| [/kocaeli/oto-ekspertiz](https://ototr.com/kocaeli/oto-ekspertiz) | 3 | Yok | 2026-09-29 |
| [/bursa/nilufer/oto-ekspertiz](https://ototr.com/bursa/nilufer/oto-ekspertiz) | 2 | Var | 2026-09-29 |
| [/bursa/inegol/oto-ekspertiz](https://ototr.com/bursa/inegol/oto-ekspertiz) | 2 | Var | 2026-09-29 |
| [/kocaeli/gebze/oto-ekspertiz](https://ototr.com/kocaeli/gebze/oto-ekspertiz) | 2 | Var | 2026-09-29 |

## Teknik dayanaklar

- [Google site haritası ve lastmod](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [Taranabilir bağlantılar](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) ve [canonical seçimi](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
- [Yerel işletme verileri](https://developers.google.com/search/docs/appearance/structured-data/local-business) ve [işletme profili görünürlüğü](https://support.google.com/business/answer/7091)
- [Test sayfalarını indeks dışında tutma](https://developers.google.com/search/docs/crawling-indexing/block-indexing) ve [ölçekli içerik politikaları](https://developers.google.com/search/docs/essentials/spam-policies)

