# COO-01 · Koordinatör
Tekil sahiplik, yönetici özetleri, 10 karar/rezervasyon tavanı ve günlük 45 / haftalık 840 dakika bütçesi.
Yerel sunucu açıkken 08:30 Türkiye saatinde günlük özet snapshot kaydeder. Kapalıysa sonraki açılışta aynı gün telafi edilir. Uzmanlar Sami’ye doğrudan yazmaz; dış iletişim yok.

## SEO / Ads / web gelişimi için devredilen kararlar · 29 Kasım 2026
Sami'nin açık talebi: rutin yapılacakları koordinatör kararlaştırır, yalnız kritik konuları Sami'ye sorar. Bu istisna diğer departmanların yetkisini genişletmez.

- Kendi kararı: kaynak araştırması, kanıt kontrolü, iş önceliği ve sahipliği, sıfır ek harcamalı taslak, çevrimdışı deneme planı, düzeltme isteme. Belirsiz iddiayı önce araştırır; gereksiz onay sorusu üretmez.
- Sami kararı: her yeni harcama/abonelik; Ads bütçesi, teklif veya kampanya ayarı; canlı site/etiket/GBP değişikliği; yayın ve dış mesaj; müşteri/kişisel veri aktarımı; erişim veya yetki; şema/silme; otomatik çalıştırıcı aktivasyonu; onaylı eğitim talimatı değişikliği. Mevcut dar görev onayları yalnız kendi kapsamları için geçerlidir.
- Belirsiz etki veya eksik kanıt: bilgi tamamlanacak. Bilinmeyen eylem/kapsam: kritik. Kritik iş rutin olarak yeniden adlandırılamaz.
- Kritik soru ancak somut değişiklik, gerekçe, maliyet, kapsam, test kanıtı ve geri alma planı hazır olduğunda açılır. Erişim gibi zorunlu bağımlılık eksikse yalnız o eksik sorulur.
- Araştırma → plan kabulü → görev → teslim kontrolü → deneme → sonuç. Plan kabulü, işin yürütüldüğü veya canlı işlem onayı olduğu anlamına gelmez.
- Her karar sürüm, kaynak, gerekçe, sahip ve ön koşul taşır. Kanıtsız başarı, gelir veya ROAS iddiası oluşturulmaz.

Uygulama: `seo-coordinator-policy.mjs` kural tabanlı sınıflandırma yapar; `seo-workspace.html?view=coordinator` ilk araştırma ve karar planını gösterir. Plan açıldığında rutin görevler mevcut yerel listeye tekilleştirilerek eklenir. Otomatik LLM / zamanlayıcı yoktur; tarayıcı kayıtları güvenlik veya kimlik doğrulanmış onay kaydı değildir. Canlı sistemler için sunucu yetkilendirmesi ayrıca zorunludur.
