# OTOTR Görev Takip — mobil web sürümü

17 Aralık 2026 · İlk mobil arayüz kabul kaydı. Güncel gerçek ERP entegrasyonu ve yayın kontrolleri için [mobil ERP entegrasyon kaydına](task2-mobile-erp-integration.md) bakın. Aşağıdaki demo testleri, gerçek ERP teslim protokolünden ayrı işaretlenmiştir.

## Tamamlanan arayüz

- Var olan TASK2 uygulamasına duyarlı mobil sunum eklendi. Ayrı görev deposu, ayrı kullanıcı yetkileri veya ikinci bir iş akışı motoru oluşturulmadı.
- Paylaşılan HTML'deki OtoTR logosu, kırmızı şerit ve şube fotoğrafı kullanıldı. Koyu başlık, açık içerik kartları, kırmızı işlem düğmeleri ve beş düğmeli sabit alt gezinme uygulandı.
- Ana sayfa: gerçek yetki kapsamından günün özeti, kapanma oranı ve sıradaki üç iş. Veri yoksa oran yerine “—” gösterilir.
- Görevler: arama, kapsam seçimi, birleşik filtreler, daraltılabilen durum grupları, liste/tablo görünümü, mevcut takvim ve Gantt ekranlarına erişim. Yeni görev düğmesi kaydırırken sabit kalır.
- Yeni görev: Genel → Atama → Detay. Sorumlu, bağımsız onaylayıcı, katılımcılar, gözlemciler ve kontrol listesi mevcut kayıt servisine bağlandı. Dosya baytlarını saklama demo ortamında yereldir; gerçek ERP teslimi belge bağlantısı / kayıt referansı kullanır. Finans/İK/hukuk projelerinde bağımsız yetkili onaylayıcı seçilmeden son adıma geçilmez.
- Görev ayrıntısı: sorumlu/tarih/öncelik, kontrol listesi, sonuç ve kanıt, katılımcı ve gözlemci düzenleme, dosyalar, sohbet ve işlem geçmişi. Kabul/teslim/onay işlemleri görev durumuna ve mevcut kullanıcının yetkisine göre sunulur.
- Ajan akışları kendi iş akışı merkezine yönlendirilir; sıradan görevin kapanış düğmesiyle atlanmaz.
- Projeler: arama, durum sekmeleri, tamamlanma, proje işleri, zaman çizelgesi ve mevcut İK kişi kartları.
- Raporlar: oluşturulma dönemi filtresi, ortak kapsam, zamanında teslim/düzeltme paydaları, onayda bekleme, bilinmeyen tarihler, aşama aşımları ve gecikme nedenleri.
- Diğer menüsü: İşlerim, koordinasyon, onay, organizasyon, şube şablonları, ajanlar, taslaklar, kurallar, ayarlar ve mevcut komutla görev oluşturma. Kullanıcı/kapsam/dönem seçimi tek yerde bulunur.
- Profil simgesi mevcut İK kişi kartını açar; kişinin kendi profil fotoğrafını düzenleme işlevi korunur.
- Mobil giriş ekranı ve ana ekrana ekleme bilgileri güncellendi. İşletim sistemi koyu temada olsa da verilen referansın açık içerik yüzeyleri okunaklı kalır.
- Masaüstü ana sayfa ve çalışma akışları korunur. Telefonlarda mobil görünüm otomatiktir; büyük ekranda incelemek için `mobil=1` kullanılabilir.

## Kontroller

- `npm --prefix isler/gr8r run lint` ve üretim derlemesi başarılı.
- Mevcut 76 temel + 18 iş akışı + 31 operasyon testi: 125/125 başarılı.
- `npm --prefix tests/isler run browser:mobile`: 37 mobil senaryo grubu ve 7 erişim/uyumluluk grubu başarılı; çalışma zamanı hatası yok.
- 19 etkin örnek kullanıcıda ortak yetki kapsamı ve görev oluşturma hakkı kontrol edildi. İş yazabilen her örnek kullanıcı adına görev oluşturuldu; izleyiciye oluşturma/kapanış hakkı verilmedi.
- 16 modül rotası × 320/360/390/430/768 piksel; ayrıca 844×390 yatay görünüm kontrol edildi. Sabit gezinme ve form işlemleri erişilebilir kaldı.
- Finans örneği: oluşturma → çalışan kabulü → gerçek dosya indirme → kanıt teslimi → bağımsız düzeltme → yeniden teslim → yönetici onayı → kapanış. Çalışan kendi işini onaylayamadı; izleyici finans dosyasını okuyamadı.
- Kesintide oluşturma engellendi; sorumlu, gözlemci ve kontrol listesi değişiklikleri şifreli taslakta korundu ve yenilemeden sonra görüldü.
- 21 mobil ve 21 masaüstü rotasında arayüzün Türkçe olduğu kontrol edildi. Mevcut genel TASK2 tarayıcı regresyonu da güncel mobil sunuma uyarlanarak çalıştırıldı.
- Gerçek giriş arayüzü, yalnız yalıtılmış yerel SQL test sunucusunda yönetici ve çalışanla denendi. Yönetici mobilden görev kaydetti; ayrı çalışan oturumunda sunucudan gelen görev görüldü. Bu kontrolde canlı hesap veya canlı veritabanı kullanılmadı.

## Kullanım ve sınırlar

- Önizleme örnek veri ile açılır. Bu moddaki değişiklikler o tarayıcıdaki örnek çalışma alanına kaydedilir; farklı telefonlara kendiliğinden eşitlenmez.
- Gerçek ERP girişi aynı mevcut API ve erişim kurallarını kullanır. Gerçek oturum akışı yalıtılmış SQL test servisi üzerinde sınanmıştır. Güncel yayın durumu ayrı entegrasyon kaydındadır. Gerçek ajan hizmeti bağlantısı bu mobil çalışma kapsamında kurulmamıştır.
- Önceki G01–G19 dosyasında belirtilen canlı protokol/geçiş sınırları geçerlidir. Mobil arayüz bunları devre dışı bırakmaz.
- Fiziksel iPhone/Android cihazında ve Safari'de manuel kabul henüz yapılmadı; tarayıcı kontrolleri dokunmatik Chromium emülasyonundadır.
- Yerel Windows ZIP bilgisayarda çalışır. Telefonun `127.0.0.1` adresi bilgisayarınıza ulaşmaz. Telefon için HTTPS önizlemesini kullanın; bu çalışma kalıcı yayın değildir.
- İnternet bağlantısı kesildiğinde açık uygulamadaki taslak koruması test edildi. Sunucu kapalıyken ilk kez uygulama açılması veya bütün ERP modüllerinin çevrimdışı çalışması vaat edilmez.
