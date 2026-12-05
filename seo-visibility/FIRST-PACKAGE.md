# Veri, kanıt ve merkezi görev · İlk paket

6 Aralık 2026. **Hazırlanmış kod; canlı migration ve Edge Function aktivasyonu yapılmadı.** Ücretli model, dış araştırma API’si veya yeni zamanlayıcı kurulmadı. Mevcut Nilüfer GBP servisi değişmedi.

Giriş: Ajan Ofisi → SEO çalışma alanı → **Veri, kanıt ve görev**. Gerçek rapor, kalıcı bulgu ve görevler ERP oturumu ile yeni `seo-pipeline` servisine gider. Servis yoksa ekran başarı/demo veri göstermez.

## Model ve kapsam

- `seo_branch_mappings`: üç şubenin kamusal sayfası, alan adı, ERP şube/proje kimliği, GBP konumu, GSC ve GA4 mülkü; doğrulayan kişi, tarih ve kanıt. Özel kimlikler tahmin edilmedi. İlk kayıtlar **doğrulanmamış** oluşturulur.
- `seo_source_snapshots`: şube + kaynak anahtarı, dönem, verinin son günü, son deneme, son başarı, hata, bütünlük. GSC yalnız eşleştirilmiş tam sayfayı sorgular; tüm domain sonucunu bir şubeye mal etmez. GSC tarihleri Pasifik saat dilimindedir. Eksik günler ve boş satırlar sıfır olarak doldurulmaz.
- `seo_audit_runs`, `seo_findings`, `seo_finding_events`: değiştirilemeyen koşu kayıtları ve olay geçmişi; aynı şube/URL/kural tek bulgu. Başarılı kontrol yalnız ilgili kuralı günceller; erişim hatası bulguyu kapatmaz.
- `seo_link_task`: satır kilidi altında mevcut `create_task_for_project` RPC’sini kullanır; mevcut görev kimliğini tekrar döndürür. Merkezi görevin sahiplik ve atama yetkilerini atlamaz. Görev geçmişi ayrı, kanıt geçmişi ayrı korunur. Görevi otomatik kapatmaz; daha önce kapanmış görevin yeniden ele alınması merkezde sorumlunun incelemesidir.
- `seo_import_local`: kullanıcının seçtiği şubenin projesine aktarır. JSON kaydının tamamını özel tabloda tutar. Aynı yerel kimlik ve aynı içerik idempotent; farklı içerik çakışma verir. Yerel kayıt asla silinmez. Yerel yedek ayrıca indirilebilir.
- Bulgular: **açık → uygulandı → doğrulama bekliyor → doğrulandı**. Başarılı canlı kontrol Google dizin durumunu değiştirmez. URL Inspection bağlantısı henüz yoktur; dizin durumu `not_checked` kalır.

## Pilot sağlayıcı ve gerçek ölçüm

`ototr-static-pilot@1.0.0`, `linkedom@0.18.12`; yalnız üç sabit HTTPS URL, yönlendirmesiz, 15 saniye ve 2 MB sınırı, 5 dakika işlem kilidi. Altı kontrol: başlık, meta açıklama, canonical, ana başlık, meta noindex, HTTP noindex. Açıklama/kanıt/resmî kaynak/doğrulama adımı her kontrolde bulunur.

Bu sağlayıcı sınırlı ilk pilot içindir. SEOmator’ın yüzlerce kuralının veya tam teknik SEO/CWV/robots/sitemap/link/structured-data denetiminin kurulduğu iddia edilmez. Dış sağlayıcı değerlendirmesi sonraki genişletmedir; otomatik paket güncellemesi yapılmaz.

6 Aralık’ta üç gerçek sayfanın HTTP 200 yanıtı yerel olarak alındı, altışar kontrolün tümü geçti. Özel çıktı klasöründe HTML hash’i, tarih, yanıt başlıkları ve sonuç tutuldu. **Bunlar sunucuda çalışmış koşu veya Google indeks kanıtı değildir.** Sorun üretmek için gerçek sayfalar değiştirilmedi. Sorun → görev → uygulama → yeniden kontrol senaryosu izole SQL testinde sentetik bulguyla doğrulandı.

## Aktivasyon bağımlılıkları

1. Migration `20261205220730_seo_verified_pipeline.sql` ve `seo-pipeline` dağıtımı için canlı şema onayı. Migration mevcut tabloyu veya GBP cron’unu değiştirmez; yeni özel kayıtlar/RLS/RPC ekler.
2. Üç şubenin **gerçek ERP branch UUID / merkezi Task proje / kategori** karşılığı doğrulanmalı; kamusal URL tek başına ERP kimlik kanıtı sayılmaz. Haritalama için doğrulama notu ve yetkili kimliği kaydedilmeli. Yanlış proje/şube eşleşmesi Task RPC tarafından reddedilir.
3. Sunucu bağlantısında 6 Aralık kontrolünde `webmasters.readonly` ve `analytics.readonly` yok. GSC için ayrı açık Google izin işlemi gerekir. Mevcut GBP refresh tokenı kaybedilmemeli. Yerel masaüstü OAuth izni sunucuya verilmiş sayılmaz. GA4 bağlantısı bu pakette yalnız durum/model alanıdır; veri okuyucusu eklenmedi.
4. GSC mülk listesi yetkili hesapla doğrulanıp tam mülk kimliği kaydedilmeli. Yanıt toplamları kaynak raporuyla karşılaştırılmadan canlı kabul verilmemeli.
5. Dağıtım sonrası bağlantı sahibiyle ve şubeye yetkili ikinci ERP hesabıyla cihazlar arası test; yetkisiz kullanıcıyla 403/boş kapsam kontrolü. Yerel SQL testi gerçek cihaz testinin yerine geçmez.

## Doğrulama

`OTOTR_PGLITE_MODULE` izole PGlite modülünü, `OTOTR_LINKEDOM_MODULE` izole Linkedom modülünü gösterir. Canlı veritabanına bağlanmaz:

```
node --test tests/seo-pipeline.test.mjs tests/seo-pipeline-sql.test.mjs tests/seo-evidence-ui.test.mjs
```

Yetki/RLS, gerçek merkezi Task oluşturma fonksiyonu ile entegrasyon, bulgu tekrarında tek görev, başarısız yeniden kontrol, canlı/dizin ayrımı, kayıpsız aktarım/çakışma, şube/demo izolasyonu, eksik metrik, yönlendirme/özel URL reddi ve bağlantı hatasında UI davranışı kapsanır. Yerel Chrome testinde 360/1440 px taşma, altı sekme, görev/uygulama/yeniden kontrol, GSC yetki hatası ve şube değişimi doğrulandı; JavaScript hatası yok. Bu testte ağ yanıtları sentetiktir, canlı sunucu kabulü değildir. Gerçek eşzamanlı çok istemcili yük testi henüz yapılmadı.

## Geri dönüş

Yeni sekmenin erişimini kaldırın ve `seo-pipeline` işlevini devre dışı bırakın. Mevcut GBP servisini, Task tablolarını ve özel kanıt geçmişini silmeyin. Google izin akışına başlamadan mevcut bağlantı geri dönüşü ayrıca hazırlanmalı.
