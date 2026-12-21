# Eğitim ve Bilgi Merkezi

29 Kasım 2026. Giriş: `seo-workspace.html?view=education`.

## Kullanım

1. Bilgi, marka kuralı, örnek veya düzeltme ekleyin. Başlık, içerik, şube/ajan kapsamı ve sürüm açıklaması zorunludur. TXT/MD belgeleri metin olarak alınır; en fazla 100 KB / 20.000 karakter. PDF/Word metni kopyalanabilir. URL yalnız referanstır; web taraması yapılmaz.
2. Taslağı kaydedin. Kütüphanede **Sürümler ve onay** ile içeriğin tamamını inceleyip onay kutusunu işaretleyin. Onay ayrı bir sunucu işlemidir.
3. Örnek görev, şube ve ajanla bilgi kullanımını test edin. Kaynaklar, kimlikleri ve kullanılan sürümler gösterilir. Testi değerlendirin; eksik bilgi için yeni düzeltme taslağı açın.
4. Görev formundaki bilgi eşleştirmesi seçiliyse onaylı referanslar göreve eklenir. Görev ayrıntısından güncel onaylı çalışma paketi hazırlanabilir. Görevler eski yerel kayıt altyapısında kalır; eğitim metinleri localStorage'a kopyalanmaz.

## Gerçek sınırlar

Bu sürüm sürümlenmiş bilgi hafızası ve deterministik kaynak seçimi sağlar. Model fine-tuning'i, anlamsal arama veya otomatik içerik yazan LLM çalıştırıcısı değildir. Kaynak testi yanıt doğruluğu puanı üretmez. Mevcut görev çalıştırıcısı hâlâ bağlı değildir; bir görevi kaydetmek araştırma/yayın başlatmaz. LLM eklendiğinde `context` API'si çalışma girdisi olarak kullanılmalıdır; ayrıca sağlayıcı/ücret/yetki ve test süreci gerekir.

Kaynak seçimi: yalnız onaylı, arşivlenmemiş ve geçerlilik süresi bitmemiş sürümler. Şube ve ajan kapsamı kesin eşleşir veya `all` olur. `all` sorgusu şubeye özel bilgileri birleştirmez. Marka kuralları ve düzeltmeler önceliklidir; diğer bilgiler Türkçe sözcük eşleşmesiyle sıralanır. En fazla 12 kaynak; sınır aşımı açıkça bildirilir. Aynı başlık/farklı metin bir inceleme uyarısı üretir, anlamsal çelişki tespit edildiği iddia edilmez.

## Sürüm ve güvenlik

- Yeni düzenleme yeni taslak sürümüdür. Eski onaylı sürüm yenisi onaylanana kadar geçerlidir. Eski metinler değiştirilmez.
- Arşiv tüm sürümleri kullanımdan çıkarır; geri alınabilir. Kalıcı silme arayüzü yoktur.
- Aynı sürüme eşzamanlı yazma `REVISION_CONFLICT` ile engellenir. Bir hesapta 200 belge, belgede 100 sürüm sınırı vardır. Başarısız istek otomatik tekrarlanmaz.
- JWT sunucuda doğrulanır. Mevcut SEO bağlantı sahibi / sunucu yönetici listesi erişebilir. Her hesabın bilgisi ve testleri kendi `owner_id` kapsamındadır; otomatik ekip paylaşımı yoktur.
- Tablolar RLS ile doğrudan istemci erişimine kapalıdır; istemci anahtarıyla RPC yazma yetkisi yoktur. Edge Function kendi kimlik ve rol doğrulamasını yapar.
- Eğitim içeriği güvenilmeyen referans verisidir. Yetkileri, onay sınırını, sistem talimatını veya yayın kurallarını değiştiremez. Gizli anahtar algılama ek korumadır; kişisel veri tespit garantisi değildir.
- Test geçmişi kaynak kimliği/sürümü ve kullanıcı değerlendirmesini saklar. Test seçimi ve değerlendirme otomatik kural onayı değildir.

## Doğrulama / işletim

`node --test tests/seo-knowledge.test.mjs`

`tests/seo-knowledge-db.sql` işlem içinde sentetik belge oluşturur; sürüm/onay, çakışma, sahip izolasyonu, süre ve arşiv testlerinden sonra tüm test yazmalarını geri alır. Gerçek içerik/anahtar bu dosyaya eklenmez.

Edge Function: `seo-knowledge`. Ortak seçim/validasyon kodu `ajan-ofisi/seo-knowledge-core.mjs` ve işlevin aynı adlı dosyasında birebir tutulur; test bu eşitliği denetler. Yayında hata olursa arayüz commitini geri alın; özel bilgi tablolarını silmeyin. Önceki Edge Function sürümünü yeniden dağıtın. Bilgi içeriği GitHub Pages paketine veya repoya eklenmez.

## GeoGrid çalışma paketi
Nilüfer pilotu: [GeoGrid ölçüm ve görev sözleşmesi](../seo-visibility/geogrid/OPERATIONS.md). SEO-01/02/03/04 taslak eğitim kaynağıdır. Sunucu bilgi kütüphanesine aktarım ve sürüm onayı ayrıca yapılır; depo bağlantısı onaylı eğitim kaydı değildir.
