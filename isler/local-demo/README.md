# OTOTR Görev Takip — yerel G01–G19 demosu

1. ZIP dosyasını tamamen bir klasöre çıkarın.
2. `Baslat.cmd` dosyasına çift tıklayın; sunucu penceresi açık kalsın.
3. Tarayıcı açılmazsa şu adresi açın:

    http://127.0.0.1:3010/Ototr/isler/app/?demo=task#home

Bu bağlantı kendi bilgisayarınızdadır. Çalıştırıcıyı başlatmadan bağlantı açılmaz. ChatGPT oturumu, Node, Python veya yönetici hesabı gerekmez; Windows PowerShell kullanılır. Durdurmak için pencereyi kapatın veya Ctrl+C kullanın. Port doluysa PowerShell'de `Baslat.ps1 -Port 3011` çalıştırın.

Masaüstünde üstteki kullanıcı seçicisinden, mobil görünümde Diğer menüsünün altındaki kullanıcı seçicisinden çalışanları deneyin. Sol menüde ana sayfa, Bugünkü işlerim, koordinasyon, onay, şube şablonları/iş yükü, raporlar, kurallar ve çevrimdışı taslaklar bulunur. CEO görünümünde çalışma görünümü seçicisinden sistem yöneticisi ekranına da geçilebilir. Komutla görev oluşturma ana sayfadaki “Diğer işlemler” menüsündedir.

Görevler kabul → çalışma → kanıt teslimi → bağımsız onay/düzeltme → kapanış adımlarını izler. Küçük operasyon işi yalnız açık örnek politikayla doğrudan kapanır. Finans/İK/hukuk için bağımsız yönetici seçilmelidir. Görevin sonuç/kanıt alanına kaydedilen not, hassas işlerde yönetici onayını kaldırmaz.

Şube şablonunda şubeye ait proje ve çalışanı seçin. Aynı şube–şablon–dönem ikinci kez oluşturulmaz. Dosyaları görev kartından yükleyin: 10 MB sınırı, gerçek bayt ilerlemesi ve kesintiden devam vardır. Müsaitlik “Şablonlar ve iş yükü” ekranından beyan edilir; iş adedi kapasite değildir.

Görev formu ve sonuç notu taslakları otomatik şifrelenir. Taslak anahtarı yalnız bu sekmenin oturumunda tutulur. Yenileme sonrası aynı oturumda devam edilebilir; oturum anahtarı kaybolunca eski kayıt kilitlenir. “Çevrimdışı taslaklar” ekranında çakışan alanları seçerek çevrimiçiyken birleştirin. Onay/kapanış çevrimdışı yapılmaz. Paylaşılan cihazda gerçek işletme verisi kullanmayın; şifreli kayıtları temizleme seçeneği vardır.

Bu paket yalnız örnek TASK2 çalışma alanıdır. Diğer ERP modüllerinin sunucuları, gerçek ajan/AI hizmetleri, gerçek personel/finans verileri ve canlı veritabanı pakete dahil değildir. Başka bilgisayara veya kullanıcıya eşitlenmez. Canlı API adresi/anahtarı içermez; dış bağlantılar paket politikasıyla engellenir. Kapanış gerçek ödeme/mesaj/yayın yapıldığını göstermez.

`G01-G19-Durum.md` dosyasında madde bazlı kabul ve üretime geçiş sınırları; `Kontrol-Sonuclari.md` dosyasında test kaydı bulunur. Windows çalıştırıcısı PowerShell ile ve uygulama Chromium'da doğrulanmıştır; fiziksel Windows/mobil cihaz testi ayrıca gerekir. Push veya canlı dağıtım yapılmadı.

## Yeni mobil görünüm

Paket, mevcut uygulamanın mobil sunumunu da içerir. Pencere 820 piksele indiğinde otomatik açılır. Bilgisayarda dar görünümü sabitlemek için `http://127.0.0.1:3010/Ototr/isler/app/?demo=task&mobil=1#home` adresini açın. Alt menüden Ana Sayfa, Görevler, Projeler, Raporlar ve Diğer'e geçebilirsiniz.

Yeni görev üç adımdır: Genel → Atama → Detay. Finans/İK/hukuk projesinde bağımsız onaylayıcı gerekir. Profil simgesi mevcut kişi kartını açar; oradan fotoğraf eklenebilir. Komutla oluşturma Diğer menüsündedir. `Mobil-Durum.md` ve `Mobil-Tasarim-Kontrolu.md` yeni sürümün kapsamını açıklar.

Telefonunuzdaki `127.0.0.1` bu bilgisayarı göstermez. Bu çalıştırıcı yalnız bilgisayarda dinler; telefonda incelemek için paylaşılan HTTPS önizlemesini kullanın. Paket ayrı telefonlara veya kullanıcılara veri eşitlemez.
