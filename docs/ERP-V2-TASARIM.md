# OtoTR ERP V2 · Alternatif arayüz
Bu dal ana ERP'nin mevcut iş mantığını koruyan ilk ortak arayüz uygulamasıdır. OTOTR-WEB-PREVIEW/v2 paleti, yumuşak yüzey geçişleri, grafik odaklı kartlar ve sade veri yoğunluğuna göre uyarlanmıştır.

## Kapsam
Tema dosyaları ana ERP (hash tabanlı tüm mevcut modüller), bağımsız bayi portalı, görev merkezi, saha satış, muhasebe, Franchise, İK, ajan ofisi, Google yorum yönetimi, kalite, radar ve diğer operasyon uygulamalarının mevcut HTML girişlerine eklenir. Giriş sayfalarının mevcut scriptleri ve linkleri korunur. Geçmiş prototipler, baskı/rapor şablonları, TV sunumları ve web siteleri bu geçişte değiştirilmez.

- Sekiz seçenek: Kıyı, Mavi Saat, Çam, Gün Batımı, Klasik, Buz Mavisi, Adaçayı, Mercan.
- Görünüm tercihi bu kökende ototr.erp.appearance.v2 adıyla saklanır. Sekmeler ve geçmiş dönüşleri eşitlenir. Tema değişikliği veri çağrısı oluşturmaz.
- Kritik, hata, başarı ve bekleme renkleri korunur. Yerel koyu mod kullanan ekranlar kendi koyu modunu korur.
- Masaüstü ve mobil mevcut yerleşim kırılımları korunur. Tema kontrolü yazdırmada, sunum modunda ve oturum kilidi sırasında gizlenir.
- erp-v2-preview/index.html örnek verilerle etkileşimli tasarım karşılaştırmasıdır. Canlı ERP hesabı gerektirmez ve canlı veri okumaz.

## Sonraki doğrulama ve bileşen kabulü
1. Merkez ve şube rolleriyle dashboard, randevu, iş emri, rapor, CRM, finans ve görevler; var olan giriş ve çıkış akışları.
2. Saha satış, İnsan Kaynakları, Franchise, yorum/şikâyet yönetimi, koordinatör ve ajan ofisi.
3. Mobilde 320/390/768 piksel, masaüstünde 1280/1440 piksel; tablolar, grafikler, modal ve durum renkleri.
4. İş kuralları, yetkiler, Supabase, API, release, build/deploy ve ana dal değişmeden ayrı test ortamında kabul. Bu dalın mevcut GitHub Pages dağıtımı main'e bağlıdır; bu nedenle ana ERP'ye otomatik olarak yayımlanmaz.
5. Kaynak modül bazlı bileşen revizyonları ve uçtan uca rol bazlı testler ayrı kabul adımıdır. Ortak CSS uygulaması bu testlerin yerine geçmez.

## Yerel sınama
node --test assets/erp-v2-theme.test.cjs

Geri alma: alternatif dalda yeni iki tema bağlantısını giriş HTML dosyalarından kaldır veya dalı bırak. Üretimde herhangi bir değişiklik yapılmaz.
