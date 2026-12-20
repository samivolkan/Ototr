# OtoTR web önizlemesi

[Site](https://samivolkan.github.io/Ototr/web-arayuz/dist/) · [Yayın yönetimi](https://samivolkan.github.io/Ototr/web-arayuz/dist/yonetim/) · [Teknik SEO denetimi](SEO.md)

## Paneli deneme

**Örnek verilerle dene** seçimi, değişiklikleri yalnızca açık sekmede tutar. Sayfayı yenileyince başlangıç verileri geri gelir. Gerçek müşteri bilgileriyle deneme yapmayın.

**ERP oturumuyla bağlan** düğmesi GitHub önizlemesinde, aynı tarayıcıda açık olan OtoTR ERP test oturumunu kullanır. Bağlantı olmadan deneme modu kullanılabilir. Yönetim servisi her istekte oturumun geçerliliğini, aktif kullanıcıyı, görevi ve şube kapsamını denetler. Merkez yayın yetkilileri kayıt açabilir, güncelleyebilir, yayımlayabilir ve arşivleyebilir. Şube yöneticisi kendi şubesi için taslak hazırlar. Panelden çıkmak ERP oturumunu sonlandırmaz.

1. ERP’de etkinleştirilen şube, panel yenilendiğinde **Şubeler → Eksik → Bilgileri gir** altında görünür. Şube adı, şehir, ilçe ve adres varsa ERP’den alınır. Gerçek takvim kimliği, açık adres, telefonlar, WhatsApp, Google Haritalar bağlantısı, koordinat ve saatleri doğrulayın. Özel gün duyurusu, hizmetler, ödeme seçenekleri, ulaşım, bölgeler, galeri ve sorular isteğe bağlıdır.
2. **Önizle** ile içeriği, adres yolunu ve arama sonucunu kontrol edin. Fotoğraflar için mevcut OtoTR medya adreslerini ve açıklamaları kullanın. Yalnızca paylaşım izni olan görseller kullanın. **Yayımla** ile test sitesinde herkese açık hale gelir. Panelden girilen web içeriği ayrı test tablosunda tutulur. ERP’nin operasyonel şube kayıtları ve ototr.com’daki Kokpit içerikleri değişmez.
3. **Yeni blog yazısı** bölümünde genel merkezi ya da ilgili şubeyi seçin. Şube yazıları için önce şube profilini yayımlayın. Hemen yayın için tarihi boş bırakın. İleri tarih girerseniz yazı Türkiye saatiyle o andan itibaren sayfa yenilendiğinde görünür. Merkez yazıları ana sayfaya, şube yazıları ilgili şube sayfasına girer. Ana sayfadaki üç yer için bir yazıya öne çıkarma önceliği verilir. Tüm açık yazılar blogda aranabilir.
4. **Taslağa al** ve **Arşivle** içeriği yayın servisinden kaldırır. Daha önce yayımlanmış statik kopyayı da güncellemek için yeniden derleyin. Aynı anda iki düzenlemede ikinci kayıt sürüm çakışması uyarısı alır.

## Veri akışı ve SEO

Tarayıcı normal sayfalarda yalnızca yerel statik içerik kullanır. Editörün dinamik `yayin/` önizlemesi CMS servisini kullanır. Yayınlanan yeni içerik, güncellenen şube bilgisi ve arşivlenen yazılar için yeniden derleme ve dağıtım zorunludur. Güncel HTML, kalıcı adresler, şehir sayfaları, yapılandırılmış veri ve site haritası için Node.js 24 ile web-arayuz dizininde şu komutları çalıştırın.

```sh
node web-v2/build.mjs --refresh
node web-v2/check.mjs
```

Değişiklikleri inceleyerek `dist/` ve `web-v2/data/baseline.json` dosyalarını birlikte yayımlayın. Ana dalın kökündeki eski önizlemeyi koruyun. Çevrimdışı derleme için `--refresh` seçeneğini çıkartın. Yayından kaldırılan içerik statik kopyalarda, eski Git geçmişinde ve önbelleklerde kalabileceği için kişisel verileri, özel raporları veya şifreleri asla yayımlamayın.

## Geçiş öncesi

- GitHub Pages test sürümünde tüm sayfalar noindex. Üretim için hazırlanan XML, 37 mevcut adresi ve 6 yeni yazıyı içerir. Eski 12 yazı ve 6 yeni rehber yerel HTML olarak yayınlanır. Test haritasını Search Console’a göndermeyin.
- Randevu ve franchise ön başvuru WhatsApp talebi oluşturur. Güvenli rapor doğrulama ve önceden verilen özel rapor bağlantıları eski sunucuya bağlıdır. Kesin randevu, ERP kaydı ve rapor doğrulama entegrasyonları üretim geçişi için engeldir.
- Ana alanı bu klasörle doğrudan değiştirmeyin. Formları, doğrulama hizmetlerini, mevcut arşivi ve eski adresleri koruyan bir sunucu yönlendirmesiyle birleştirin. Kalıcı adreslerde eğik çizgi ve HTTPS yönlendirmelerini tekleştirin. Üretimde yayın sonrasında otomatik derleme veya sunucu tarafı içerik üretimi bağlayın.
- Yetkili ERP kullanıcılarıyla merkez ve şube kabul testi, İnegöl kaydının eşleştirilmesi, yasal metinler, gerçek şube görselleri ve fiyat onayı tamamlandığında üretim alanındaki indeksleme ayarını açın. Yönetim sayfasını daima arama dışında tutun. Rapor bağlantılarını analitiğe aktarmayın.
- Test ve üretim ortamlarının kimlik doğrulamasını ayırın. Sunucu anahtarlarını tarayıcı dosyalarına veya Git geçmişine eklemeyin. Veritabanı şeması ilk kurulum içindir. Mevcut şemada yeniden çalıştırmayın.


## İki tasarımı karşılaştırma

[Klasik](https://samivolkan.github.io/Ototr/web-arayuz/dist/) ve [Kıyı](https://samivolkan.github.io/Ototr/web-arayuz/dist/kiyi/) aynı içerik ve yayın servisini kullanır. Her sayfanın altındaki Tasarım ve renk menüsü içeriği ve sayfa konumunu korur. Yönetim ekranı da seçilen renkleri kullanır. İkinci önizleme ayrı bir indeksleme hedefi oluşturmaz. İki sürümde de telefon ve WhatsApp, mobil alt şeridin sağındaki iki işlemdir.

Kıyı görünümünde ana görsel yapay zekâ ile üretilmiş temsili bir otomobil sahnesidir. Ana sayfadaki dört manzara rengi ve kırmızı-beyaz Klasik seçeneği sayfayı yenilemeden değişir. Son seçim aynı tarayıcıda ve aynı alan adında ototr-tone ile saklanır. Geçmiş bir önizleme bağlantısı bu seçimin üzerine yazmaz. Çerez Politikası sayfasından tercihi sıfırlayabilirsiniz. [Klasik seçili örnek](https://samivolkan.github.io/Ototr/web-arayuz/dist/kiyi/?renk=klasik) kayıtlı seçimi bulunmayan ziyaretçilerde Klasik görünümü açar. Hareket azaltma tercihi etkin cihazlarda geçişler kapatılır.
