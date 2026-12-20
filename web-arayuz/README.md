# OtoTR Ekspertiz — ERP web arayüzü

[GitHub Pages önizleme](https://samivolkan.github.io/Ototr/web-arayuz/dist/) · ERP menüsü: Satış ve Pazarlama → WEB ARAYÜZ.

Sites kaynak sürümü: `36f2d98a56a54e3bb2be5c1472dd2fb700def62e`.
Bu dizin, yayımlanabilir statik dosyaları (`dist/`), geliştirme kaynaklarını, şablonları, yerel içerik ve görselleri, backend işlev ve SQL kaynaklarını (`web-v2/`) içerir. Sites platformuna özel proje kimliği taşınmamıştır. Önizleme için sosyal paylaşım dosyaları GitHub Pages adresine göre yeniden derlenmiştir.

## Derleme ve kontrol

```sh
cd web-arayuz
node web-v2/build.mjs
node web-v2/check.mjs
node web-v2/check-migration.mjs
node web-v2/check-theme.mjs
node web-v2/check-release.mjs
```

Önizleme noindex olarak kalır; ototr.com canlı alanı veya ERP veritabanı yapısı değiştirilmez. Sunucu işlevleri Supabase'de çalışır; özel anahtarları veya müşteri verilerini depoya eklemeyin.
