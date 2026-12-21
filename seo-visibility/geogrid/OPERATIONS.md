# GeoGrid · Nilüfer pilotu (21.12.2026)
Durum: Ölçüm tasarımı ve doğrulayıcı hazır; gerçek Google Maps yerel sonuç sıralaması henüz alınmadı. Statik ERP ekranı, CSV içe aktarır ve ajan raporunu JSON dışa aktarır. Bu sürüm veriyi sunucuya kaydetmez, zamanlayıcı oluşturmaz, API ücretine veya canlı profil değişikliğine yol açmaz.

## Pilot
- OtoTR Nilüfer: ChIJs4ef6RMEEQYRTfkOwwx-74s, Üçevler 28. Sk. No:18 (Blok 21/1); 177 yorum, 4,9/5.
- Otorapor Bursa Nilüfer Küçük Sanayi: ChIJbSjuSkkRyhQR3_hUoa0qmrE, Üçevler Ersan Sk. No:7D/1; 1.765 yorum, 4,6/5. Eski 28. Sokak adres kayıtlarını yeni rakip olarak sayma.
- Profil anlık görüntüsü: 21.12.2026, Google işletme sonuçlarının salt okunur yerel sorgusu. Resmî şube adres referansları: https://ototr.com/bursa/nilufer/oto-ekspertiz ve https://otorapor.com/otorapor-bursa-nilufer-kucuk-sanayi-oto-ekspertiz . Puan/yorum sayısı organik sıralama değildir.
- Merkez: 40.204876, 28.945941 (OtoTR yeni web şube sayfasındaki GeoCoordinates yapılandırılmış veri; saha teyidi önerilir). Kuzey yukarı, 7×7, 1 km aralık, yaklaşık 6×6 km; üç sorgu: oto ekspertiz, oto ekspertiz fiyatları, araç ekspertiz. 147 konum-sorgu; aynı sonuç listesinden iki işletme karşılaştırılır.
- Sağlayıcı: gerçek konum bazlı Google Maps sıralaması sağlayan izinli GeoGrid servisi veya belgelenmiş saha ölçümü. Google Places Text Search, GSC ortalama konumu veya tek genel arama aynı veri değildir. Sağlayıcı erişimi ve ücret kullanıcı onayı olmadan açılmaz.
- İçe aktarım: CSV şablonunu indir, kaynak sağlayıcının sonuçlarını aynı konum, sorgu, place ID ve ilk 20 derinliğinde doldur; ölçüm zamanı ISO-8601 saat dilimli, sağlayıcı adı, kanıt referansı zorunlu. Sıra: 1–20; başarıyla aranmış ancak ilk 20 dışında: not_found; ölçüm hatası: failed; hiç ölçülmemiş: boş. Tek tur aynı sağlayıcı ve maksimum 24 saat. Gerçek ölçümlerin bağımsız doğrulaması operatör sorumluluğunda.
- İki marka için aynı anda başarıyla ölçülen noktalar ortak payda; 49 altında kapsam görünür. İlk 3/10, kazanılan/kaybedilen nokta, bulunamayanlar. İki markanın da ilk 20 dışında olması eşit *gözlenemeyen* durumdur, kesin sıra değildir.
- 7/14/30/90 günlük kıyas ancak aynı ızgara, sorgu, sağlayıcı, derinlik, benzer zaman ve koşullarla, saklanan kaynak dosyaları üzerinden yapılır. Otomatik takvim ve kalıcı Supabase kaydı bu sürümde yok.

## Ajana yönlendirme
1. SEO-01 şube/Place ID, kaynak, tarih, lokasyon, tamlık ve veri kalitesini doğrular.
2. SEO-02 ilk 3 kapsama boşluklarını inceler; yakınlık sabit, alaka ve bilinirlik üzerinde çalışılır. Şube sayfası ve GSC sorguları, gerçek hizmet ve doğal iç bağlantı önerileri. Mahalle kapı sayfası üretme.
3. SEO-03 doğrulanmış açıklar için içerik taslağı verir; REV ekibi gerçek müşteri yorumları ve doğal yanıtları yönetir. Sahte/teşvikli yorum, yorum filtreleme yok.
4. SEO-04 kaynak kontrolü ve karşılaştırma deneyini yönetir; her iddiayı Google resmî belgeleri ile doğrular, birinci sıra garantisi vermez. 90 günlük plan için başlama ve bitiş ölçümü gerekir.
5. MGR-SEO/COO-01'e ajan JSON ve en fazla 3 öncelikli aksiyon: kaynak, mevcut ölçüm, şube, sorumlu rol, öneri, başarı eşiği, maliyet, geri alma ve gerektiğinde onay. Yetersiz veri varsa aksiyon yalnız ölçüm düzeltme.
6. Eğitim ve Bilgi Merkezi üzerinden bu belgeyi SEO-01/02/03/04 için taslak olarak yükle ve karar sahibinin onayını al; kod içi referans eğitim sunucu onayı yerine geçmez.

Google ilkeleri: https://support.google.com/business/answer/7091 ; https://developers.google.com/search/docs/essentials/spam-policies ; https://developers.google.com/search/docs/crawling-indexing/links-crawlable . 2027 sosyal medya rehberi deney hipotezidir; Google'ın resmî sıralama vaadi değildir.
