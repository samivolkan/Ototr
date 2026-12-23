# OTOTR Yerel SEO

SEO ve Görünürlük ekranındaki **Yerel SEO** sekmesi Nilüfer, İnegöl ve Gebze için açık sayfa kanıtlarını, yetkili kaynak durumunu, geo-grid karşılaştırmasını ve risk listesini gösterir.

## Ölçüm

- Açık sayfa raporunu depo kökünden `python seo-visibility/audit_local_seo.py` ile yenileyin. Çıktı `local-seo-audit.json` dosyasıdır. Yayınlanan raporun tarihini kontrol edin.
- Kontroller HTTP, canonical, başlık, noindex, JSON-LD, işletme alanları, telefon, saat/konum/harita alanları ve şube dizini bağlantısını kapsar. Alanların varlığı Google profilindeki doğruluğu kanıtlamaz.
- Yetkili kaynak ve Google dizin denetimi düğmeleri mevcut ERP oturumu ve `seo-search` servisini kullanır. Dizin sorgusu Google'ın son kaydını döndürür. Şube verisi tam URL eşleşmesiyle seçilir.
- Google profil eşleşmesi, gerçek sıralama ve AI görünürlüğü ayrı doğrulanmalıdır. Veri yokluğu sıfır anlamına gelmez.

## Geo-grid

CSV başlıkları `branch,query,lat,lon,rank,date` biçimindedir. Şube kodları `nilufer`, `inegol`, `gebze` ve tarih ISO biçimindedir. Aynı sorgu ve koordinatlarda iki tarih karşılaştırılır. Sırası bulunamayan noktalar için sayısal değer uydurmayın. Bu sürüm yalnız sayısal sıralamaları kabul eder ve kapsanmayan noktaları hesaplamaya katmaz. Karşılaştırmanın kapsamını ayrıca kontrol edin. Dosya tarayıcı dışına gönderilmez.

## Test

`node --test seo-visibility/local-seo-core.test.mjs`

`python -m unittest discover -s seo-visibility -p test_audit_local_seo.py`

Google yorum ve arama spam politikaları risk değerlendirmesinin temelidir. Rehberdeki ücret, sıralama ve etki iddiaları doğrulanmış OTOTR sonucu olarak kullanılmaz.
