# TASK2 birimler arası işler

TASK2 kenar menüsündeki **Birimler arası işler**, mevcut ERP oturumuyla açılır. Genel merkez → bayi → şube → departman → ekip zincirinde ara katmanlar kuruluş yapısına göre seçilebilir. Bir hesap birden fazla birime üye olabilir. Gönderen ve alıcı aynı atama kaydını görür. Her hedef için kabul, sorumlu, teslim ve kapanış bağımsız ilerler.

## Yetki ve iş akışı

| İşlem | Yetki |
| --- | --- |
| Birim, üyelik ve yönlü atama izni tanımlama | Açıkça tanımlanmış yapılandırma yöneticisi |
| Gelen ve giden işleri görme | Gönderen veya alıcı birimin aktif ERP üyesi |
| Yeni iş gönderme | Gönderen birimde atama veya yönetim yetkisi |
| Kabul etme, reddetme ve sorumlu belirleme | Alıcı birim yöneticisi |
| Sonuç teslimi ve alt iş açma | Alıcı birim yöneticisi veya yetkili görev sorumlusu |
| Onay, düzeltme isteği ve iptal | Gönderen birim yöneticisi veya işi açan yetkili üye. Teslim eden kişi ve sorumlu kendi teslimini onaylayamaz. |
| Birim iş yükü | Yöneticinin birimi ve alt birimlerinin toplulaştırılmış sayıları |

- Kendi birimine, üst birime veya alt birime atama yapılabilir. Ayrı bir hiyerarşi koluna atama için gönderen → alıcı yönünde izin verilir. Tersi için ayrı izin gerekir. Alıcı birimde en az bir aktif yönetici gerekir.
- Kabul sırasında alıcı yönetici işi kendisi üstlenebilir veya alıcı birimdeki aktif bir kişiyi seçebilir. Sonradan sorumlu değişikliği gerekçesiyle kaydedilir.
- Bir iş en çok 20 hedefe tek işlemde atanabilir. Herhangi bir hedef reddedilirse işlem geri alınır. Aynı oluşturma isteği tekrar gönderildiğinde iş kopyalanmaz.
- Alt işin termini ana işin terminini geçemez. Açık veya reddedilmiş alt iş varken ana iş teslim edilemez. Reddedilmiş bir alt iş gerekçeyle iptal edilebilir, ardından yeni bir hedefe yeni alt iş açılabilir. Birimin detaylarını görme yetkisi bulunmayan üst yönetici yalnızca yetkili olduğu ana işte toplam alt iş sayılarını görür.
- İşler gelen, giden, geciken ve durum bazında filtrelenebilir. Gecikme Türkiye takvim tarihine göre hesaplanır. İşlemler sürüm kontrolüyle kaydedilir.
- Kısıtlı erişim seçiliyse iş içeriğini yalnızca önceki tabloda belirtilen birimlere üye olan gönderen, sorumlu ve birim yöneticileri görür. Alt işler bu sınırı devralır. İş yükü raporundaki toplamlara dahil edilir.
- Mevcut şube panosu, eski görev kayıtları ve aynı şube içi görev devri kendi mevcut akışlarında çalışır. Bu özellik yeni birimler arası atamaları kapsar.

Örnekler test verisidir. Merkez, iki bayiye aynı evrak kontrolünü gönderebilir. Bir şube, bağlı bayiden destek isteyebilir. Bayi, kendisine gelen denetimi şube ve ekibe alt işler olarak paylaştırabilir. İki bağımsız bayinin birbirine atama yapması yönlü izne bağlıdır.

## Kurulum ve devreye alma

1. Güncel yedek kaydını ve hedef Supabase projesini doğrulayın. Uygulamanın yayınlanan çalışma zamanı yapılandırmasındaki proje adresiyle eşleşmeli.
2. Migration'ı önce izole ortamda uygulayıp RPC yetkisini ve örnek akışı doğrulayın. Migration yeni TASK2 tabloları ve RPC'leri ekler. Mevcut görev tablolarını dönüştürmez.
3. Yetkili veritabanı yöneticisi ilk yapılandırma yöneticisini, doğrulanmış ERP kullanıcı UUID'siyle `app_private.task2_org_config_admins` tablosuna ekler. Birden fazla yetkili varsa her kişi için ayrı kayıt kullanılır. Bu yetki birime ait görev içeriği erişimini kendiliğinden vermez.
4. **Birimleri ve yetkileri yönet** ekranından gerçek birimleri üstten alta oluşturun. ERP hesaplarını birimlere bağlayın. Birden fazla aktif yönetici bulunan birimlerle pilot yapın ve yatay atama izinlerini her yön için ayrı belirleyin. Gerçek kullanıcı veya ağ kayıtlarını Git'e eklemeyin.
5. Dağıtım sırası Supabase migration, yapılandırma, GitHub Pages ve yetkili hesaplarla uçtan uca pilot testidir. Canlı yayındaki iki farklı birim hesabıyla görünürlük, bağımsız onay ve bağlantılı eski panoyu kontrol edin.
6. Geri alırken Pages'te önceki uygulama derlemesini geri yükleyin. Yeni tablolardaki atama ve denetim kayıtlarını saklayın.

Şu kapsamda sonuç ve kanıt metin alanıyla kaydedilir. Dosya yükleme, otomatik bildirim ve eskalasyon etkinleştirilmemiştir.

## Yerel doğrulama

Depo kökünden:

```powershell
npm ci --prefix isler/gr8r
npm ci --prefix tests/isler
npm run lint --prefix isler/gr8r
npm run build --prefix isler/gr8r
npm test --prefix tests/isler
npm run serve --prefix tests/isler
```

Sunucu çalışırken ikinci terminalden:

```powershell
npm run browser:org --prefix tests/isler
npm run browser --prefix tests/isler
```

Test sunucusu PGlite üzerinde sentetik kullanıcılar ve birimler kullanır. Üretim hesabı ya da canlı veritabanına bağlanmaz.
