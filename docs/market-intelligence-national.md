# Türkiye pazar ve franchise istihbaratı (2026-12-17)
 
## Kullanım ve önemli kapsam sınırı
- ERP > Pazar İstihbaratı. Bölge, il, ilçe, marka, durum ve metin filtresi; harita genişletme, kaynak şube listesi, Google canlı arama, dört boyutlu karar matrisi, finansal simülasyon ve inceleme kuyruğu.
- 81 il, 973 ilçe, 2025 ADNKS nüfus; 81 il Kasım 2026 araç parkı / otomobil parkı, 2024 il kişi başı GSYH. İlçe taşıt parkı, araç devri/satış henüz kaynak yok. İllerin toplam taşıt / otomobil sayılarını ilçeye bölerek gerçek veri gibi sunmuyoruz.
- İlk ulusal kaynak Pilot Garage resmi bayi dizini 424 ayrı URL/şube (78 il); 391 ilçe eşleşmesi ve 33 belirsiz. Experix resmî dizini 80 Türkiye kaydı: 64 listeli şube (37 il), 16 çok yakında adayı; 64 listeli adres, 63 listeli telefon. Azerbaycan hariç. Bursa pilot arşivi 91 kayıt olarak korundu; ulusal görünümde eski listeli Pilot kayıtları kanonik kaynakla gösterilir. Kaynakta görünmek Google'da aktif olmak anlamına gelmez. Bir marka birden çok şubeye sahip olabilir; marka adına göre birleştirilmez. İnceleme adayları ve kaynakta listeli rakipler ayrıdır.
- Haritada ilçe kümeleri merkez koordinatıdır; gerçek müşteri/adres konumu değildir. Kesin bağımsız kaynak konumları ayrı katman. Noter, galeri, sanayi veya aday lokasyon bağımsız kaynakla eklenebilir/soft deactivate. Google içeriğini forma kopyalamayın.
- Kaynak verilerindeki ihtilaflar saha teyidi ister; tam sektör sayımı, açık/kapalı teyidi veya yatırım garantisi değildir.

## Google Maps Platform
Supabase Edge Function secrets (Google değerleri asla GitHub, chat, log veya bu dosyaya yazılmaz):
- MARKET_PLACES_SERVER_KEY: Places API (New), server-side API restriction, billing/quota. Server key browser'a gönderilmez.
- MARKET_MAPS_BROWSER_KEY: ayrı, web referrer restricted (ERP origin/path where supported), Maps JavaScript API only.
- MARKET_MAPS_MAP_ID: AdvancedMarkerElement için Map ID.
Existing explicit aliases as per edge function. Three values are missing in current environment; use dashboard to set them and test under authenticated ERP account. Verify Places and Maps JS billing/API restrictions. No Google Maps scrape. Manual, on-screen user-triggered search by district / city with eight sector terms and pagination; API relevance ranking and boundary spillover must be considered. Default operational only. Google Places rating and userRatingCount, address/phone/status/location, business ID, source link and attributions are transient, painted on Google map. No scheduled Google prefetch, no database storage, no Google content CSV. Existing candidate Place IDs may match live response by ID; match is not proof of physical branch identity. No API-funded nationwide background inventory before licence/budget review. Seek licensed data arrangement if permanent historical review count tracking is needed.

## Aylık çalışma ve yetki
Private tables with RLS, service-role access only. ERP authenticated JWT + active user + permitted module role/grant; plan permission separate. Cron (UTC 03:00/03:10, every month 18th; Turkey 06:00/06:10) dispatch/collect Pilot Garage, Experix and 2 vehicle park series via HTTP from public sources. Baseline success verified; future scheduled jobs not yet observed. One source HTTP per month; change detection, URL-based ID, guards for completeness and schema drift, preserve prior data on source failure. Missing source record is verification alert, not confirmed closed. New source record is newly observed, not proven opening. Queued ERP alerts recipients FRA-03/CEO/GENERAL_MANAGER. The queue is visible to authorized users; external push/e-mail delivery and autonomous LLM execution are not configured.
- FRA-03 -> evidence validation, geographic/dedup checks and gap closure.
- FRA-01 -> regional priorities, franchise candidates, zone protection.
- FIN-02 -> economics; operations -> local inspections and legal/technical due diligence.
- CEO/GM -> evidence pack decision. Four manual evidence-based scoring dimensions default 25% each, no fabricated scores; optional finance input with 10% royalty editable, net VAT basis; formulas exclude taxes/financing/depreciation.
- Manual notary point list and removal; next phase official notary directory, independent expert directory/TSE manual certificate review, verified public/licensed competitor sources, vehicle transfer figures from TÜİK. OSM/Overpass source timed out in baseline; no invented branch list.

## Attribution and provenance
- Population and administrative names: [mumeyyizbuyuk/turkiye-data](https://github.com/mumeyyizbuyuk/turkiye-data), MIT; 2025 ADNKS source TÜİK; geography.json joined/normalized.
- District centers: [AEKHer/il-ilce-koordinat](https://github.com/AEKHer/il-ilce-koordinat), MIT. Merkez matched to province center where needed; Kahramankazan alias. Approximate administrative centers.
- GDP: [brkunver/turkiye-provinces-dataset](https://github.com/brkunver/turkiye-provinces-dataset), CC BY 4.0; source TÜİK, 2024. Province data merged, normalized.
- Boundaries: [Topografya](https://github.com/topografya/veri), [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Original simplified province TopoJSON preserved separately, rendered as polygons, not cadastral.
- Vehicle park: [Veri Atlası](https://veriatlasi.com/) CC BY 4.0, TÜİK Motorlu Kara Taşıtları; 2026-11, source endpoints in migration. Retrieved and joined by province code, no derived district estimate.
- [Pilot Garage](https://pilotgarage.com/tr/bayiler) and [Experix](https://experix.com.tr/bayilerimiz/) official public business directories (labels, public address, tel, URL). No logos, reviews or other proprietary content copied into repository.
- Google: [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies), data displayed on Google Maps with source link/attributions, no Google data archive.

## Reproduction
Migration creates schema and ingestion routines. Deployment additionally populated public geography tables from geography.json and scheduled the two jobs; private inventory and credentials never committed. Run node --test tests/market*.test.mjs for unit and mock validation; verify production with authenticated ERP session and network response. 


## 18 Aralık 2026 genişleme
- Yamanlar 167 ayrı şube (54 il, 166 marka dizini koordinatı), Ümran 124 ayrı kayıt (47 il); Google’dan türetilmiş konum kullanılmadı. Bursa listeli arşiv kayıtları güncel markanın ulusal resmi dizini ile görünümde değiştirilir; araştırma adayları korunur.
- NoterBurada bağımsız rehberinden 81 il/2.383 noterlik ve Bursa 72 adres/telefon, 17 ilçeye eşleşebilir; TNB resmî doğrulaması değildir. Kaynak sayım tarihi ayrı tutulur; koordinatsız kayıtlar haritada kesin nokta olarak çizilmez. Galeri ve diğer saha noktaları kullanıcı tarafından kanıtlı eklenir/kaldırılır.
- Aylık sekiz kaynak (Pilot, Experix, Yamanlar, Ümran, noter il toplamı, Bursa noter listesi ve iki TÜİK araç parkı serisi); mevcut 18'i 06:00 / 06:10 TRT cron işleri aynı korumalı fonksiyonları çağırır. Aylık özet ve kaynak hata bildirimi ERP kuyruğunda; Google taraması zamanlanmaz.
- TÜİK devir serisi: Kaynaklar > CSV şablonu; yalnız CEO/GM, 81 farklı il, aynı ay, resmi kaynak URL, tam sayı toplam ve otomobil devirleri. Atomik içe aktarım; eksik/yanlış/eski dönem reddedilir. Resmi veri erişimi henüz yok; veri uydurulmaz. Devir doğrudan satış değildir.
- Google sekmesi: kaynak satırından canlı arama açılır; kullanıcı adres/telefon kontrolüyle aynı fiziksel şubeyi eşleştirirse puan ve yorum sayısı envanterde yalnız oturumda görünür. Place ID bazında tekrar önlenir; canlı içeriğin kalıcı kopyası veya dışa aktarımı yapılmaz.
- Bağımsızlar, Otorapor, RS, Oto Seç, diğer marka ve ulusal noter/galeri adres kapsamı tam değildir; dizin şekli ve doğruluğu teyit edilmeden işlenmedi. Ajan, eksik kaynağı açıkça işaretlemelidir. 
