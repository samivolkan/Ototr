# Pazar İstihbaratı / Bursa pilotu
ERP menüsü: Franchise Satış ile Bayii Büyüme yanında **Pazar İstihbaratı**. Sayfa mevcut ERP oturumunu aynı-origin iframe üst penceresinden alır. Menü açılmadıkça iframe yüklenmez; ayrılırken iframe çıkarılır.
 
## Staging ön koşulları
- Bu commit canlı dağıtım veya veri içe aktarımı değildir. Herkese açık Git deposunda gerçek envanter, rakip notları veya anahtar bulunmaz.
- Mevcut ERP'de yetkili yönetici tarafından staging Supabase DB üzerinde `docs/market-intelligence-schema.sql` incelenip çalıştırılmalı; RLS, anon/authenticated erişim reddi ve quota RPC test edilmeli. SQL otomatik migration zincirine dahil değildir.
- Kaynak araştırmasındaki **bağımsız** envanter JSON'u (records, coverage, snapshot_date) yalnız güvenli yönetim kanalı üzerinden `market_intelligence_snapshots` tablosundaki `province='Bursa'`, `payload=<private JSON>` satırına yüklenir. Gerçek JSON/CSV Git'e, PR'a, public bucket'a ve loglara girmez. İçe aktarımdan önce kaynak lisansı, alan dayanağı, benzersiz fiziksel şube ID'si ve Place ID eşleştirme durumu gözden geçirilir. Google kaynaklı koordinat, adres, telefon, yorum/puan ve içerik kalıcı envanterde tutulmaz.
- `market-intelligence` Edge Function'ı staging'e dağıtın. `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` mevcut sunucu ortamından; `MARKET_PLACES_SERVER_KEY` ayrı Places API (New) sunucu anahtarı; `MARKET_MAPS_BROWSER_KEY` sadece Maps JavaScript API ve gerçek HTTPS ERP referrer kısıtlamalı tarayıcı anahtarı; `MARKET_MAPS_MAP_ID` üretim harita ID'si; `MARKET_ALLOWED_ORIGINS` virgülle ayrılmış kesin izinli origin listesi (GitHub Pages ERP origin varsayılan). Gerçek değerler Git'e yazılmaz. Anahtarlar yoksa canlı sorgu/harita güvenli biçimde çalışmaz.
- Sadece CEO, GENERAL_MANAGER ve merkez kapsamındaki FRANCHISE_SALES rolleri okur. İlk iki rol arşiv dışa aktarabilir. Rol, aktif kullanıcı kaydı ve auth token sunucuda kontrol edilir. Doğrudan DB erişimi anon/authenticated'a kapalı. İlk faz salt okunur; marka geçişi, franchise CRM ve Place ID değişikliği sonraki yetkili iş akışında yapılır.
- Sorgu limiti başlangıç olarak 12/dk/kullanıcı, 500/gün toplam (UTC). Ücretli kullanım için Cloud proje kotaları ve bütçe alarmı ayrıca ayarlanır. Google sonuçları no-store, geçici, kullanıcı başlatmalı, Google haritası ile; toplu otomatik tarama yok. Google kullanım politikası: https://developers.google.com/maps/documentation/places/web-service/policies.
- Önce staging ile gerçek oturum, rol matrisi, SQL/RPC, OtoTR örnek şube Google sorgusu, harita, yanlış ID, 429/503, browser CSP/referrer ve mobil ERP menüsü testleri. Production ana dala merge ve dağıtım onayı ayrıca gereklidir.

## Test
`node tests/market-intelligence.test.mjs`: sentetik envanterle auth, rol, CORS, kota, Google mock, veri ayrımı, 17 ilçe, şube filtresi ve oturumlu frontend yükleme. Gerçek Google çağrısı, SQL uygulaması ve canlı ERP tarayıcı testi bu commit kapsamında çalıştırılmadı.
 
## Geri alma
PR'ı kapatın veya değişiklik commitini revert edin; staging function devre dışı bırakılabilir. Üretim verisine dokunmayın. Mevcut ERP menüleri, finans/CRM/rapor akışı ve diğer Edge Functions değiştirilmez.
