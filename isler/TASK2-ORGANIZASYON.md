# TASK2 · Organizasyon ve görev takibi

Bu değişiklik OTOTR'nin mevcut Görevler uygulamasına eklenir. Menüden **Organizasyon**, **Görevler → Organizasyon** veya **Üyeler → Organizasyon** yolunu izleyin. Paylaşılabilir demo yolu `/Ototr/isler/app/?demo=task#organization` olur. Mevcut `?demo=task` bağlantısı Üyeler ekranını açmaya devam eder. İK görevleri ile organizasyonun kendisi ayrı kavramlardır. Bu sayfa görev atamayı kolaylaştırır, İK kayıtlarını değiştirmez.

## TASK 4 V8 · Ortak ekran düzeni

**Görevler** ve **Organizasyon** aynı sol menüyü, üst çubuğu, başlık stilini ve görünüm sekmelerini kullanır. Sol menüyü daralttığınızda tercih iki ekranda da geçerli olur. **Şube takibi** aynı başlık renklerini ve işlem düğmesini kullanır.

- **Şema**, **Çalışanlar**, **Birim listesi** ve **Yöneticiler** sekmelerine üst çubuktan geçin. Görünen sekmeler ve sayılar kullanıcının erişebildiği kayıtlara bağlıdır. Aramada birim adını, çalışanı veya pozisyonu yazın.
- Örnek yönetici olarak **Ekle** ile ana merkeze birim ekleyin. **Çalışanlar** sekmesindeki **Ekle** kişi formunu açar. Seçili birimin altına ekleme yapmak için kartın artısına veya **Ekle** yanındaki oka ve ardından **Alt birim ekle** seçeneğine basın. Kaydetmeden önce üst birimi kontrol edin.
- **Geniş görünüm** menüleri geçici olarak gizler. İlk olarak açık pencereyi veya ayrıntı panelini kapatın. Ardından **Esc** veya **Normal görünüme dön** ile önceki menü genişliğine dönün.
- Şemanın alt çubuğunda **−**, **+** ve **Tüm birimleri sığdır** kontrolleri bulunur. Çok geniş birim ağaçlarında yazıları büyütmek için ölçek yüzdesine basarak %100 görünümüne geçin ve arka planı sürükleyin. Sağdaki seçili birim düğmesi ayrıntıyı açar.
- `tests/isler/org-page.test.mjs` iki sayfadaki başlık rengini, başlık yazı boyutunu, ana işlem rengini ve menü ölçülerini karşılaştırır. Ayrıca geniş görünümden dönüşü, açık panelde klavye kısayollarını ve mobil alt menü ile yakınlaştırma düğmeleri arasındaki mesafeyi kontrol eder.

## TASK 4 V7 · Alt birim ekleme ve görev araçları

### Ekleme ve gezinme

Birimin altında **+** simgesine tıklayın. Düğme ile kart arasındaki boşluk da fare hareketini izler. Seçili kartın alt birimi yoksa bile düğme görünür kalır. Küçük ekranlarda düğme sağ üstte işlem menüsünün yanındadır. Açılan formda **Üst birim** alanı tıkladığınız kartla dolar. Onaydan sonra seçilen dal açılır ve yeni birimin ayrıntıları görünür. Birim düzenlemek için örnek yönetici hesabını kullanın. Açık, kapalı ve katlanmış durumda üst birim, ad ve yenileme kontrolleri `org-add-child.test.mjs` içindedir.

### Görev araçları

- Mevcut görevler için `?demo=task&gorunum=tablo#tasks` adresini kullanın. İkinci örnek için `?demo=task&gorunum=tablo&senaryo=tablo&durum=acik#tasks` adresi sekiz temsili görevle başlar. Örnek görevler, bu örnekteki üye ve proje değişiklikleri, liste tercihleri ve sabitlemeler normal görev verilerinden ayrı tarayıcı anahtarlarına yazılır. İki adres aynı örnek organizasyon düzenini ve şube takibini kullanır.
- **Görevlerim** sorumlusu olduğunuz işlerle başlar. **Görevler** erişebildiğiniz tüm rolleri kapsar. Ortak çubuktan sorumlu, oluşturan, katılımcı veya favori seçebilirsiniz. Katılımcı sayacı yardımcı olduğunuz veya alt adım üstlendiğiniz görevleri içerir. Her görev listede bir kez sayılır.
- **Devam eden** tamamlanmamış tüm görevleri kapsar. **İşlemde** yalnızca `progress` aşamasıdır. Durum etiketindeki çarpı rol, proje ve arama seçimini korur. Yazılı arama görev adı, kodu, proje ve kişi adlarını kapsar. **Proje** başlığı yanındaki huni filtreler. Aynı sütundaki proje adı kaydı başka bir erişilebilir projeye taşımak için kullanılır.
- **Oluştur** düğmesi seçili projeyle mevcut formu açar. Yanındaki ok, düzenlenebilir altı adımlık şube kontrol listesi, proje ve yetkili kullanıcılarda şube dağıtımı seçeneklerini gösterir. Sadece şablon açmak görev kaydetmez.
- Raptiye bir görevi kişisel görünümde üstte tutar. Gruplama açıksa sıralama her grupta ayrı yapılır. Tercih tarayıcı, kullanıcı ve çalışma alanına bağlıdır. Sayaca tıklamak kontrol listesini açar. Satırdaki yorum sayısı görev sohbetine gider. Sohbet filtresi en az bir yorumu olan görevlerin sayısını gösterir.
- **Verimlilik** tamamlanan iş sayısının kapsamdaki tüm işlere oranıdır. Rol, proje, arama ve ayrıntılı filtreler kapsamı belirler. Hızlı durum seçimi paydayı değiştirmez. Örneğin iki tamamlanan, altı açık iş için sonuç %25 olur. Durum ve proje toplamları tıklanınca karşılık gelen görevlere gidilir. İncelenen ve geciken görevler açık işlerin alt kümeleridir. Bitrix24 ile aynı hesaplama iddiası yoktur.
- Tarih seçicide isteğe bağlı saat TASK 4 demosunda tarayıcının yerel saatiyle çalışır. Saat yoksa görev seçilen gün boyunca gecikmez. Canlı ERP sözleşmesinde saat alanı doğrulanmadığı için canlı kayıt gün bazında kalır.
- Tablo, liste, son tarih, planlayıcı, takvim ve Gantt görünümlerinde filtreler korunur. Gantt ve takvim tarihli işleri gösterir. Son tarihe göre gruplamada her satır yalnız bir grupta görünür.

## Kullanım senaryoları

| İş | İşlem | Beklenen sonuç |
| --- | --- | --- |
| Birimin iş yükünü görmek | Genel Merkez → Finans → İncelemede | Sadece erişilebilir projelerden o ekibin incelemedeki işleri gelir. Bir işe basıldığında mevcut görev detayı açılır. |
| Birini bulmak | Aramaya “sikayet” yazın | Türkçe karakterlerle yazılan birim ve çalışan adları da bulunur. Liste ve şema arasında geçilebilir. |
| İş atamak | Çalışan → Görev oluştur | Sorumlu ve açık ortak proje önceden seçilir. Oluşturan oturum sahibidir. Görev ancak form kaydedilince oluşur. |
| Çalışanın yöneticisini görmek | Kişinin kartında yönetici satırına tıklayın | Yöneticiye bağlı çalışanlara ve onların kartlarına erişilir. Çalışanın bağlı olduğu kişi ile şube yöneticisi ayrı tutulur. |
| Yöneticileri karşılaştırmak | Yöneticiler | Yönetici başına doğrudan bağlı çalışanlar ve görülebilen açık, geciken işler listelenir. Yönetici kendi ekibinin toplamına katılmaz. Bağlılık kaydı yoksa sekme gizlenir. |
| Kendini bulmak | Kullanıcı olarak dene → çalışan seçin → Organizasyon → Beni bul | Oturumun bağlı olduğu çalışan kartı açılır. Demo yöneticisinin kendi personel kartı yoktur. |
| Termin belirlemek | Bitiş tarihi → Yarın veya Ay sonu | Yedi hazır seçenek tarihleriyle görünür. Seçim takvimde vurgulanır. Gün seçimine ek olarak TASK 4 demosunda bitiş saati girilebilir. |
| Görevleri karşılaştırmak | Görevler → Tablo → Sütunlar → Operasyon görünümü | Görev, etkinlik, son tarih, oluşturan, sorumlu, durum ve proje görünür. Önceki sütunlara dön önceki görünürlüğü ve genişlikleri geri yükler. |
| İş akışını izlemek | Modül iş akışları → Franchise | Normal tamamla işlemi aşama onayının yerine geçmez. Görev tablosu aşamayı gösterir. Eksik zaman kayıtları başarılı çözüm sayılmaz. |
| Toplu işlem | Görevler → Pano → tek görev anahtarıyla süz → sütun işlemleri | Sadece filtreyi geçen, işlem hakkı olan ve normal akıştaki kartlar değişir. Onaydan önce kapsam değişirse işlem durur. |

## Şirket ekranı ve kart taşıma

- Masaüstünde bir kartın yüzünü veya sol üst tutamacını aynı üst birime bağlı başka bir kartın önüne ya da arkasına sürükleyin. Mobil ekranda tutamacı kullanın. Birim başlığına tıklamak ayrıntıları, tutamacı tıklamak sıralama ve üst birim menüsünü açar. Arka planı sürüklemek şemayı kaydırır.
- Üst birimi farklı olan bir karta bırakınca yeni bağlantıyı onaylayın. İki kardeş birimi birbirine bağlamak için tutamaç menüsündeki **Üst birimi değiştir** alanını kullanın. Alt birimler birlikte taşınır. Bir bölüm kendisine veya kendi alt birimine bağlanamaz.
- Escape sürüklemeyi iptal eder. Ctrl veya Command ile Z geri alır. Shift eklemek işlemi yineler. Şema kaydedilir ve tekrar açılır. Geri alma geçmişi oturumun açık olduğu şemada tutulur.
- Örnek yöneticiyle masaüstünde **Örnek Nilüfer** kartının başlığına tıklayın. Sağdaki personel listesinden birini **İnsan Kaynakları** kartına sürükleyin. Ana birim ve yöneticiyi kontrol edin. İkinci birimde çalışacaksa **Ek birime bağla** seçin. Yönetici ve yardımcı ataması da aynı pencerededir. Son personel işlemi bu pencereden geri alınır.
- **Çalışanlar** sayfasında isim, pozisyon veya birim arayın. **Franchise** filtresi alt şubeleri de kapsar. Sütun başlığını sürükleyin, seçim yapıp kart görünümüne geçin. CSV indirme seçilen satırları ve görünen alanları kullanır. Seçim yoksa filtredeki satırları kullanır. Filtre dışında kalan seçimler kaldırılır.
- Başlangıç yolları `?demo=task&panel=people#organization`, `?demo=task&panel=operations#organization` ve `?demo=task&birim=nilufer#organization` biçimindedir. Özel TASK 4 önizlemesi doğrudan organizasyonla başlar.

## Aynı seviyedeki birimi başka bir birimin altına taşıma

Örnek yöneticiyle `?demo=task&altBirim=dene#organization` bağlantısını açın. Bu sürümdeki hareket kuralı OTOTR denemesidir. Bitrix24’ün [şirket şeması belgesi](https://helpdesk.bitrix24.com/open/23583540/) aynı seviyede yer değiştirmeyi açıklıyor. Bursa hesabında ortasına bırakma denenemedi. Bu nedenle standart bağlantıdaki sıralama kuralı korundu.

1. Finans kartının sol üstündeki tutamacı İnsan Kaynakları kartının ortasına sürükleyin. Masaüstünde kart yüzeyi de sürüklenebilir. Hedef yeşile döner ve **Alt birim yap** yazar.
2. Bıraktığınızda önceki ve yeni üst birimi, etkilenen birim, çalışan ve açık görev sayılarını inceleyin. **Vazgeç** şemayı değiştirmez. **Taşımayı onayla** ile alt ağaç birlikte taşınır. Görevler yeniden atanmaz.
3. **Geri al** ve **Yinele** aynı şema oturumu içinde çalışır. Sayfayı yenileyince yerleşim korunur ve geçmiş sıfırlanır. İki bağlantı aynı tarayıcıdaki örnek şemayı paylaşır. Eski bağlantıya dönmek önceden onaylanan taşıma işlemini geri almaz.
4. Kartın sol veya sağ kenarı sıralama içindir. Mobilde tutamacı kullanın ve yukarı ya da aşağı kenara bırakın. Hedefin ortadaki yüzde 56’lık kısmı alt birim, iki yandaki yüzde 22’lik kısımları sıralama işlemine ayrılır. Klavye ile tutamaç üzerinde Enter’a basarak üst birimi seçebilirsiniz.
5. Birimin zaten bağlı olduğu üstüne veya kendi altına bırakıldığında işlem engellenir. Birim adına ya da yöneticisine göre eşleştirme yapılmaz. Örneğin aynı yöneticiye bağlı iki departmanı birbirinin altına taşıyabilirsiniz. Toplamlar çalışan kimliğine göre tekilleştirilir.

## Çalışan profili ve yetkili alanlar

- Kişinin adına veya avatarına basın. Organizasyon şeması, çalışan rehberi, yöneticiler, görev tablosu, görev ayrıntısı, yorum yazarı ve şube teslim ayrıntısından aynı profil açılır. Birim başlığı ise birim ayrıntılarını açar. Örnek şube yöneticisi için `?demo=task&kisi=demo-worker#organization` kullanılabilir. Doğrudan kişi bağlantısı yalnızca demoda açıktır.
- **Genel bakış** bölümünde kurumsal iletişim, iş bilgileri, görev özeti ve organizasyon yer alır. **Görevler** ekranında açık, geciken, incelemede ve tamamlanan işlere gidin. Şube teslimleri kendi kayıtlarına açılır. **Organizasyon** ile yönetici ve doğrudan bağlı çalışanların profillerine geçin. **Geri** önceki kişiyi ve sekmeyi geri getirir. **Kaynaklar** alanların kökenini gösterir.
- Mevcut İK yanıtı ad, ERP rolü, birim, yönetici ve şube bağlantılarını sağlar. Profilde öngörülen ek bilgiler canlı serviste henüz doğrulanmadı. Kurumsal e-posta ve dahili numara gibi bilgiler, gerçek dizinde yer almıyorsa gösterilmez. Tek başına ad, e-posta veya telefon eşleşmesi kullanılmaz.
- Gelecekte sunucu yalnızca oturuma açık alanları `people[].employee_profile` dizisinde gönderebilir. Her kaynak için tam olarak bir kayıt ve kişinin `id` değeriyle birebir eşleşen `accountId` gerekir. Farklı hesaplar, mükerrer kaynaklar ve izin listesinin dışındaki alanlar atlanır. Ek alanlar görev deposuna, yerel tarayıcı depolamasına, çalışan aramasına ve CSV’ye aktarılmaz. Örnek yanıt aşağıdadır.

```json
{
  "id": "person-123",
  "employee_profile": [
    {"accountId":"person-123","source":"hr","title":"Şube Müdürü","startDate":"2020-08-03"},
    {"accountId":"person-123","source":"directory","email":"sube@ototr.example","extension":"2101","office":"Örnek Şube"},
    {"accountId":"person-123","source":"operations","workHours":"09.00–17.00","specialties":["Planlama"],"responsibilities":["Günlük işleri dağıtır."]}
  ]
}
```

Sunucu, `directory` kaydında izinli iş telefonunu `phone` ile gönderebilir. Kişisel iletişim, ücret, sağlık, özlük ve kimlik verileri bu sözleşmenin dışındadır. Yetki denetimi sunucuda yapılmalıdır. Canlıya geçişten önce atama servisinin hedef hesabın rolünü ve güncel atanabilirliğini kayıt sırasında denetlediğini doğrulayın. Mevcut kullanıcı seçimi her hedefin rolünü sağlamaz.

## Veri sınırları

- Yeni örnek oturum dokuz birim ve on üç personelle açılır. Bunların üçü şubedir. Genel Merkez kökü ve koordinatörün örnek bağlılıkları demoya özeldir. Yerel değişiklikler mevcut demo deposunda kalır. Gerçek şirket adıyla örnek çalışan üretilmez.
- Mevcut ERP oturumu ve istemcisi kullanılır. Merkez kapsamında `hr-account-management` üzerindeki `organization` eylemi okunur. Kullanıcının yetkisini sunucu belirler. Personel oluşturma, yönetici değiştirme, davet veya kullanıcı listesi çağrısı yapılmaz.
- Daha sınırlı erişimde `task2_org_action` üzerindeki `directory` yanıtının `sources` bölümü kullanılır. Yönlendirme hedefleri üyelik kanıtı sayılmaz. Erişim yokken gerçek ekran örnek veriye dönmez.
- İK birim yolu ve şube kimliği farklıdır. Ad benzerliği üzerinden şube ve birimler birleştirilmez. İK yanıtı birim kimlikleri yerine ad yolları döndürdüğü için aynı tam yola sahip iki ayrı birim bu görünümde ayırt edilemez. Personel üyeliği olmayan birimler bu kaynaktan çıkarılamaz. Aktif şubeler ayrıca listelenir. Kesin birleştirme için birim ve şube arasında kalıcı bir kimlik bağlantısı gerekir.
- İK dizini çalışma alanı verisine eklenmez. Sayfadan çıkışta temizlenir. Oturum değişikliği veya yenilemeden sonra eski isteğin yanıtı yok sayılır. Dizin değiştiğinde **Yenile** ile güncel kayıt istenir.
- Görev kapsamı mevcut kullanıcının görebildiği, arşivlenmemiş projelere ve onların arşivlenmemiş görevlerine dayanır. Açık iş, durumu `done` olmayan ve sorumlusu eşleşen iştir. İncelemede ve geciken sayıları açık işlerin alt kümeleridir. Bir çalışan çeşitli birimlerde yer alabilir. Üst birim toplamında her görev ve çalışan yalnızca bir kez sayılır.
- Bir hesap görev çalışma alanında yer almıyorsa o kişinin görevleri kapsam dışı görünür. Dizini okuyabilmek başka şubeye görev atama hakkı sağlamaz. Form kısayolu için hedef hesap, aktif üyelik ve tamamlanmamış erişilebilir bir proje gerekir. Kısayol mevcut formu açar. Kayda sunucu karar verir.
- Doğrudan sorumluya atama ve birimler arası işler farklı işlemlerdir. Şube bazlı toplu dağıtımda mevcut birimler arası servis ve her hedefin bağımsız teslim kaydı kullanılır. Bu kayıtlar kişisel görev sayaçlarına kopyalanmaz.

## Şubelere dağıtım ve teslim takibi

**Organizasyon → Şube takibi** yoluyla açılır. Doğrudan demo yolu `/Ototr/isler/app/?demo=task&panel=operations#organization` olur. Demo yöneticisi eğitim amacıyla gönderici ve alıcı adımlarını tek oturumda deneyebilir. Örnek Şube, Örnek Nilüfer ve Örnek Osmangazi şema, çalışan rehberi ve dağıtım senaryosunda aynı birimleri gösterir. Senaryo kendi tarayıcı kaydını tutar ve gerçek personel dizinine bağlanmaz.

1. **Şubelere görev ata** ile gönderici birimi seçin. Alıcı listesi o birimin görev gönderebildiği aktif şubelerden oluşur. İK dizinindeki bir kişinin görünmesi, şubenin otomatik olarak alıcı olmasını sağlamaz. Mevcut yetki kuralları ve şubedeki etkin yönetici şartı korunur.
2. İstenen şubeleri işaretleyin. Mevcut servis tek işlemde 1–20 hedef destekler. Daha fazla hedef varsa seçim düğmesi ilk 20 hedefi açıkça belirtir. Görev başlığı, beklenen sonuç, termin ve öncelik ortaktır.
3. **Şubeye ata** her hedef için ayrı görev oluşturur. Gerçek sistem mevcut `create_batch` işlemini kullanır. Hatalı bir hedef tüm kaydı geri alır. Tekrar gönderimde aynı hedef işlem kimlikleri ve içerik korunursa mükerrer görev açılmaz. Aynı başlıkla yeni form doldurmak ayrı dağıtımdır.
4. **Kabul et → Sonucu teslim et** akışında sonuç açıklaması zorunludur. Şube takibi demosunda PNG, JPEG ve PDF kanıtı eklenebilir. Dosyalar yalnızca kullanılan tarayıcıda bulunur. ERP aktarımı için sunucudaki metin alanları geçerlidir.
5. Gönderen teslimi **Onayla ve kapat** veya gerekçeli **Düzeltmeye gönder** ile değerlendirir. Düzeltme sonrası ilgili şube yeniden teslim edebilir. Her teslim geçmişi ayrı tutulur. İptal veya ret, başarılı kapanış olarak sayılmaz.
6. **Dağıtımlar** sekmesinden aynı dağıtıma geri dönün. Örnekte yalnızca Osmangazi onaylanınca ilerleme 1/3 olur. **Tüm işler** mevcut birimler arası dizini açar. Yetkili kaydın yanında aynı dağıtımı yeniden açan düğme bulunur. **Yenile** sunucudan güncel durumu alır. Sayaç sadece oturumun okuyabildiği hedefleri kapsar.

### Veritabanı değişikliği ve geçiş sırası

- Yerel aşamada hazırlanan `supabase/migrations/20261215203000_task2_org_distribution.sql` ortak `batch_id` alanını ve hedef başına tekillik dizinini ekler. Eski kayıtları başlık benzerliğine göre gruplamaz.
- Önce kontrollü test projesinde mevcut birimler arası görev geçişlerinin kurulu olduğunu doğrulayın. Yeni SQL, önceki yetki ve işlem fonksiyonunu koruyarak genişletir. `batch` eylemi bir görev kimliği alır. Hem dayanak iş hem diğer satırlar ayrı okuma denetiminden geçer. Hedef sayıları sadece görülebilir satırlardan hesaplanır.
- Yeni arayüz eski sunucuyla açılırsa grup kimliği bulunmayan yeni dağıtımı sadece açık pencere içinde, dönen görev kimliklerini tek tek okuyarak izler. Gruplamayı sonraki oturumda sürdürebilmek için geçiş gerekir.
- Gerçek dağıtım denemesi için yetkili genel merkez, iki farklı alıcı şube ve salt izleme hesabı kullanın. Bir şubenin teslimini geri gönderin, diğerini kapatın. Yetkisiz şubede kardeş işin başlık, sonuç ve sayaçlarını göremediğinizi sınayın. Aynı isteği tekrarlayıp satır sayısını kontrol edin.
- Önce arayüz geri alınabilir. Geçişle yazılan dağıtım kimliklerini silmeyin. Veritabanını geri alma kararı, yeni kayıtların korunacağı ayrı bir geçiş ve yedek kontrolü gerektirir. Bu paket canlı veritabanına uygulanmamıştır.

## Uygulama ve test

Kaynak kökü `isler/gr8r/src` altında kalır. Vite çıktısı `isler/app` dizinine yazılır. İK görünümü mevcut servisleri kullanır. Dağıtım kimliklerinin kalıcı olması için aşağıdaki SQL geçişi eklenmiştir. Yeni paket bağımlılığı yoktur. Önizleme için ayrı bir sunucu ayarı kullanılır. Canlı ortamda önizlemenin örnek ayarını kullanmayın.

```sh
npm ci --prefix isler/gr8r
npm ci --prefix tests/isler
npm run lint --prefix isler/gr8r
npm run build --prefix isler/gr8r
npm test --prefix tests/isler
CHROMIUM_PATH=/usr/bin/chromium npm run test:task-ui --prefix tests/isler
```

Chromium yolu yerel kuruluma göre değişir. Playwright kendi tarayıcısını yönetiyorsa değişkeni atlayın. Erişim testi için bir terminalde `npm run serve --prefix tests/isler`, diğerinde `CHROMIUM_PATH=/usr/bin/chromium npm run browser:org-access --prefix tests/isler` çalıştırılır. Bu test şube, merkez, sınırlı erişim ve iki servisin de hata verdiği durumları yerel verilerle doğrular. Merkez yanıtı simüle edilir. SQL sözleşmesi ayrı PGlite testindedir.

## Pilot öncesi

1. Kimlik ve yetki eşleşmesini kontrollü ERP ortamında bir merkez hesabı, farklı şubeler ve bir izleyici ile sınayın. İK yöneticisi ile şube yöneticisinin görünen personelini karşılaştırın.
2. Aynı adla açılmış farklı birim ve şubeleri, birden çok üyeliği, yöneticisi eksik personeli ve pasif hesabı kontrol edin. Birim yolu tekil değilse kimlik eşlemesi eklenmeden kalıcı yönlendirme açmayın.
3. Bir test projesinde atama yapın. Oluşturan, sorumlu, tarih ve proje alanlarını yeniden yüklemeden sonra karşılaştırın. Farklı şubedeki ikinci hesabın yetkisi olmayan kaydı göremediğini doğrulayın.
4. Özellikle mobilde izleyici rolü, dar ekran, uzun isim, takvim, görev detayı ve geri dönüşü kontrol edin. Büyük dizinlerde arama yanıt süresini ölçün.
5. Kaynak ile derlenmiş varlıkları birlikte inceleyin. Dağıtım kararı ayrı verilir. Geri dönüş için önceki uygulama paketini bir bütün olarak saklayın.

## Tasarım kaynakları

[Çalışan rehberi](https://helpdesk.bitrix24.com/section/47823/) filtreler, sütunlar ve dışa aktarma için referanstır. Kullanıcının görev tablosu, görev formu ve tarih seçici ekranları ile Bitrix24'ün [şirket şeması](https://helpdesk.bitrix24.com/open/23583540/), [departmanlar](https://helpdesk.bitrix24.com/open/23599408/) ve [görev iş yükü](https://helpdesk.bitrix24.com/open/18195438/) belgeleri temel alınmıştır. Özel Bitrix24 alanı oturum açma sayfasına yönlendi. Görseller ve çalışan örnekleri OTOTR demolarına aittir.
