# Ücretsiz OpenSEO uyarlaması · 6 Aralık 2026

Referans: every-app/open-seo, `67c22388ece0ed8a7cdc0ea99120875263459a53`. Kaynaklar: `src/server/lib/audit/issues/multipage-checks.ts` ve `plugins/openseo/skills/seo-coach/SKILL.md`. OTOTR uygulaması bağımsız yazıldı; MIT bildirimi `third-party/OpenSEO-LICENSE.txt` içinde korunur. OpenSEO kurulmadı; sağlayıcı, MCP veya ücretli API bağlantısı açılmadı.

## Çalışan ekranlar

- **Veri, kanıt ve görev → Ücretsiz gelişmiş dosya denetimi:** kullanıcı tarafından seçilen nilufer.html, inegol.html ve gebze.html dosyalarını tarayıcıda inceler. Dosya başına 2 MB, toplam üç dosya. HTML içeriği çalıştırılmaz ve sunucuya gönderilmez. Dosya adından hedef URL atanır; içeriğin o URL’den alındığı doğrulanmış sayılmaz. Sonuçlar yerel dosya analizi olarak etiketlenir.
- İlk paketin beş HTML kontrolüne beş kontrol eklendi: JSON-LD sözdizimi, alt niteliği, viewport, HTTP kaynakları, eksik fragment hedefleri. HTTP başlığı dosyadan ölçülemediği için eski sağlayıcının HTTP kontrolü burada çalıştırılmaz; sahte başarı üretilmez.
- Seçili sayfalar arası başlık, açıklama ve ana içerik tekrarları. Meta noindex veya başka canonical hedefi olan sayfalar tekrar karşılaştırmasına dahil edilmez. HTTP noindex bilinmez; ana içerik yoksa veya 100 karakterden kısaysa içerik karşılaştırması yapılmaz. Bu sonuç Google indeks durumunu göstermez.
- **Koordinatör kararları → Araştırma hafızası:** konu, tam şube kapsamı, kaynak URL’si, kaynak kontrol tarihi, sonuç ve inceleme durumu. Önce hafızayı kontrol et; kaynak 30 günden eskiyse yenile, güncel sonuçlar farklıysa çelişkiyi incele. Metinsel farklılık inceleme sinyalidir, anlamsal çelişki kesinliği değildir.
- Yeni kayıtlar eklenir, eskileri değiştirilmez. Yedek JSON indirilebilir. Web Locks destekleyen tarayıcılarda yazma kilidi ve sürüm kontrolü bulunur; bozuk depolama üzerine yazılmaz. Aynı tarayıcıdaki diğer kullanıcılarla paylaşılabilir; kişisel/özel bilgi girilmemeli. Cihazlar arası senkronizasyon ve otomatik model çalışması yoktur.
- Koordinatör karar fonksiyonu araştırma konusuyla çağrıldığında aynı hafıza kurallarını kullanır. Hafıza kaydı kritik işlem, yayın, harcama veya eğitim onayı vermez. Mevcut rutin görev planları ve teslimler korunur.

## Kapsam dışı ve kritik sınır

Bu turda canlı şema, OAuth izni, Edge Function dağıtımı veya reklam ayarı değiştirilmedi. Önceki sunucu aktivasyonu bekliyor. Gelişmiş dosya kontrolleri mevcut sunucu denetim kayıtlarına otomatik aktarılmaz; sunucuda doğrulanmış kanıt gibi kullanılamaz. Ortak araştırma hafızası, zamanlanmış canlı tarama ve sunucuya ek kural kaydı için ayrı kalıcı veri ve erişim tasarımı gerekir.

Yönlendirme zinciri, dış bağlantı HTTP kontrolü, robots.txt, Lighthouse, ücretli rakip/backlink/sıralama verileri bu uyarlamaya dahil değildir. OpenSEO örneğindeki 30 günlük tekrar kullanma yaklaşımı başlangıç kuralıdır; hızla değişen hesap verileri için her durumda güncel kaynak doğrulaması gerekir.

## Test

`tests/seo-free-tools.test.mjs`: HTML kontrolleri, duplicate istisnaları, şube izolasyonu, süre, çelişki, bozuk kayıt, eski sürüm yazma, gizli URL reddi ve kritik yetki sınırı. Linkedom çalışma zamanı önceki izole test altyapısını kullanır. GitHub Pages iş akışına eklendi.

Tarayıcı kabulü: yerel Chrome, sentetik sunucu yanıtları; üç gerçek kamuya açık HTML yakalamasının dosya analizi, hafızaya kayıt/yenileme/yeniden kullanma; 360 ve 1440 px; mevcut altı sekme. Canlı sunucu testi olarak değerlendirilmez.

Sonuç: 32 otomatik test geçti. Üç şubenin 6 Aralık HTML yakalamalarında yeni 15 kontrol geçti; seçili ana içerik/başlık/açıklama karşılaştırmasında tekrar bulunmadı. Bu sonuç canlı Google verisi veya sitenin tamamı için sağlık onayı değildir.
