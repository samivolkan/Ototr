# OTOTR Saha Satış Ajanı işletim ve eğitim rehberi

Bu demo, galerilerden Nilüfer ve Gebze şubelerine ekspertiz işi kazandırma sürecini canlandırır. Örnek danışman, galeri, ziyaret, finans hareketi ve iş emri kimlikleri sentetiktir. 8–10 Aralık 2026 akışı ile Kasım ve Aralık aylarından karşılaştırma örnekleri birlikte kullanılır. Oturum aynı tarayıcı sekmesinde tutulur. Ekrandaki rol düğmeleri provada insanın yerine tıklamak içindir. Gerçek ERP onayları, müşteri iletişimi ve finans işlemleri bu demodan yürütülmez.

## Günlük iş akışı

1. **Saha personeli** galeri ve şube eşleşmesini kontrol eder, ziyaret planlar ve sonuç dayanağını kaydeder. Plan takvimde izlenir. Erteleme yeni saat ve gerekçe, iptal gerekçe ister. Tekrarlanan ulaşılamama ve kayıp nedenleri takip dosyasına dönüşür.
2. **Saha Satış Ajanı** aynı olayın tekrarını tekilleştirir, çelişkiyi karantinaya alır, eksik dayanağı ve süresi geçen işi işaretler. Rol, şube ve kaynak bağlantısını doğrular. Koordinatöre kanıtlı istisnaları ve seçenekleri verir.
3. **Şube yöneticisi** personelin sonuç kaydını kontrol eder, gerekçeli iade verir veya Genel Merkeze iletir. Şube yöneticisinin kendi sonucu doğrudan Genel Merkeze gider. Saha çalışması takvimde devam eder.
4. **Genel Merkez** güncel sonuç sürümünü kabul eder, reddeder veya iade eder. Kabul edilmiş sonuç değişirse önceki kabul artık kesin KPI üretmez. Güncel sonuç yeniden şube ve merkez kontrolünden geçer. Merkezin sonuç kabulü tek başına ödeme, konum veya tamamlanmış ekspertiz kanıtı değildir.
5. **Koordinatör** dosyayı atar, termin belirler, erteler, yetkiliye taşır ve kanıtı inceleyerek kapatır veya geri gönderir. Olağan dışı ticari talebi yetkili yöneticinin kararına sunar. Kritiği kanıtsız kapatamaz. Karar kuyruğundaki işlemler resmî ziyaret sonucunu değiştirmez.
6. **KPI ve Performans** kesin sonuç, ilerleyen onay kuyruğu, hedef sapması ve veri kalitesi bulgusu üretir. **Raportör** aynı kesitten günlük, haftalık ve aylık yönetim paketini hazırlayıp demo Koordinatöre iletir.
7. **Koordinatör geri bildirimi** kaynaklı vakadan başlar. Beklenen davranışı ve düzeltmeyi yazar. Ajan ilgili bağımsız provaları çalıştırır, sonucu ve kaynakları geri verir. Koordinatör provayı doğrular veya yeniden ister. Yeni kontrol yürürlükteki kuralı otomatik değiştirmez.

## Koordinatöre iletilen dosya

Her istisna dosyasında konu, kayıt ve kaynak kimlikleri, şube, öncelik, durum, sorumlu rol, termin, son gerekçe ve önerilen adım vardır. Sorumlu, türüne uygun yeni belge referansını ve doğrulama notunu ekler. Koordinatör reddettiği kanıtı gerekçe ve yeni terminle iade edebilir. Kritik dosyalar atanır veya yetkiliye taşınır. Ertelenen dosya termininde yeniden açılır. Aynı olayın yeniden gelmesi yeni iş yaratmaz. Çelişen yeni kanıt açıkça kaydedilir ve kapalı dosyayı geri açabilir.

| Durum ve öncelik | Koordinatörün kararı | Sorumlu ve kapanış dayanağı |
| --- | --- | --- |
| Kaynak kesintisi · kritik | Eksik zaman aralığına mutabakat atanır. Nihai rapor koşullu kalır. | Veri sorumlusu · kesinti öncesi ve sonrası zaman, yeniden oynatım, eksik ve tekrar kayıt karşılaştırması |
| Aynı olayın değişen içeriği · kritik | Doğru sürümü araştırmaya ver. Etkilenen şube ve dönemi belirle. | Veri sorumlusu · iki içerik, tekil kimlik, doğru kaynak sahibi ve yeni dayanak |
| Eksik, hatalı veya sırası bozuk kaynak · yüksek | Geçerli şube, güncel sürüm ve belgeyle yeni kaynak olayı iste. | Veri sorumlusu · karantina kaydı ve doğrulanmış kaynak |
| Ziyaret sonucu gecikti · yüksek | Saha sorumlusuna kesin sonuç veya gerekçeli yeni tarih görevi ver. | Saha · güncel ziyaret sonucu veya yeni plan kaydı |
| Şube kontrolü gecikti · yüksek | Şube yöneticisine öncelik ve termin ver. | Şube yöneticisi · güncel onay ya da iade izi |
| Merkez kontrolü gecikti · yüksek | Yetkili Genel Merkez rolüne sırayı taşı. | Genel Merkez · güncel karar veya gerekçeli iade izi |
| İade düzeltmesi gecikti · yüksek | Eksik kanıtı, saha sorumlusunu ve yeni süreyi belirle. | Saha · düzeltme kaydı ve yeniden sunulan sürüm |
| Kapasite çakışması · yüksek | Şube slotu bul, ertele veya iki şubeli sahiplik ihtiyacını yetkiliye taşı. | Operasyon · teyitli slot ve değişiklik kaydı |
| Yedi gün içinde ikinci ulaşılamama · orta | Uygun zaman ve kanalla takip planı iste. | Saha · temas geçmişi ve bir sonraki takip |
| Teklif veya fırsat takibi 48 saat gecikti · orta | Görüşme kanalı, sorumlu ve termin iste. Temas termininde güncel sonucu yeniden takip et. | Saha · geleceğe planlanmış yeni temas ve tekil takip belgesi |
| Ücretli hak bakiyesi 1 veya 0 · orta | Galeriyle yenileme görüşmesini planla. Ticari taahhüt gerekiyorsa yetkiliye taşı. | Saha · takip planı, ücretli ve hediye bakiyesi, varsa yazılı yönetim kararı |
| Fırsat kaybı · orta | Kayıp nedeni ile yeniden temas kararını iste. | Saha · gerekçeli kayıp kategorisi ve kaynak notu |
| İskonto / fiyat istisnası · yüksek | Mevcut koşul, talep ve gerekçeyi yönetim kararına taşı. | Yetkili yönetim · yazılı karar, kapsam, tutar ve geçerlilik |
| Kampanya / hediye belirsizliği · yüksek | Hak adedi, hak sahibi, süre ve maliyet sorumlusunu doğrulat. | Yetkili yönetim · yazılı kampanya kararı |
| Satış beyanı / tahsilat farkı · yüksek | Ödeme, kısmi ödeme, iade ve emanet tutarı için mutabakat iste. | Finans · tekil ödeme/iade referansları ve fark açıklaması |
| Hak bakiyesi veya tekrar iş emri · yüksek | Ücretli/hediye ve kullanılabilir bakiye kaynaklarını doğrulat. | Finans · kullanım satırı, iş emri ve bakiye mutabakatı |
| Ekspertiz iş emri uyuşmazlığı · yüksek | Şube ve kayıt bağlantısını teyit ettir. | Operasyon · tekil iş emri, şube ve ekspertiz tamamlama kaydı |
| Şikâyet / itibar · kritik | Operasyona ve gerekli yetkiliye taşı. Temas ve telafiyi yönetim kararlaştırır. | Operasyon · kişisel verisi maskeli olay incelemesi ve sonuç |
| Galeri sahipliği ihtilafı · yüksek | Çakışan kayıtları incelet. Şube aktarımı için yetkili kararını al. | Operasyon · galeri ve şube kanıtları, atanmış sorumlu |
| Olgun dönemde hedef sapması · orta | Kök neden incelemesi ve sonraki takip tarihi ver. Hedef veya prim değişikliğini yönetim kararlaştırır. | Performans · dönem, pay ve payda, hedef sürümü ve engel listesi |

## Gelişmiş portföy ve saha planı

Galeri portföyü her kayıt için şube, sorumlu, kaynak, kabul edilmiş ziyaretler, doğrulanmış iş emirleri ve açık kararları birleştirir. Aşama sayıları aday, ziyaret planı, ilk görüşme, teklif, paket beyanı, ilk ekspertiz ve tekrar iş olarak gösterilir. “Ulaştı” sayısı kanıtı olan galerileri, “güncel aşama” satır başına en ileri kanıtı gösterir. Paket teklifi atlanarak doğrudan ekspertiz yapılabilen kayıtlar iki tanım arasında fark yaratabilir. Aynı ziyarete bağlı iki iş emri tek başına tekrar iş sayılmaz. Tekrar oranı, en az iki farklı onaylı ziyaretten doğrulanmış iş getiren galerilerin, ilk ekspertizi doğrulanmış galerilere oranıdır.

Portföy açık kritik dosya, geçen termin, plan, onay veya takip durumuna göre sonraki işi gösterir. Saha personeli adaydan yeni demo planı açabilir. Aynı galeride ikinci açık plan engellenir. Aynı şube ve danışmanda 30 dakika içinde çakışan plan kapasite dosyası açar. Galeri kaynağında şube çakışması varsa mevcut sahiplik korunur. Bu 30 dakika, saha planlama provası için seçilmiş örnek varsayımdır.

## Karar takibi ve ticari istisnalar

Koordinatör iş yükü, sıradaki rolü gösterir. Yeni dosya Koordinatörde, atanan dosya görevlide, kanıtı gelen dosya tekrar Koordinatörde bekler. Ertelenenler termin sırasında izlenir. Dört saat içinde dolacak süre, geçmiş termin, ilk Koordinatör kararına kadar ortanca saat ve kayıtlı terminine uygun kanıtlı kapanış ayrı ölçülür. Önceki demo sürümünden taşınan ve kapanış anındaki termini eksik olan satırlar zamanında kapanış paydasına girmez.

| Karar adımı | Yetki ve sonuç |
| --- | --- |
| İskonto ya da hediye istisnası | Koordinatör dosyayı gerekçeli olarak Genel Merkeze taşır. |
| Ek bilgi isteği | Genel Merkez gerekçeyi kaydeder. Dosya tamamlanması için Koordinatöre döner. |
| Uygun bulunma | Genel Merkez kapsam, üst sınır veya hak adedi, geçerlilik ve gerekçe kaydeder. Sürüm ve karar kimliği saklanır. |
| Ret | Genel Merkez gerekçeyi kaynaklı karar kaydına ekler. Koordinatör kanıtı kontrol ederek kapatır. |
| Geçerli hediye kararının uygulanması | Ayrı demo kaynak olayı aynı şube, paket/galeri kapsamını, geçerliliği, karar sürümünü ve hak adedini kontrol eder. Aynı karar tek kez uygulanır. |
| Süre dolması veya yeni kanıt | Eski geçerli karar yeniden incelemeye alınır. Yeni karar sürümü istenir. |

İskonto kararının kaydı yönetim kanıtıdır. Gerçek fiyat, taahhüt veya müşteri iletişimi üretilmez. Hediye hakkı ayrı sentetik kaynak hareketiyle deftere işlenir.

## Performansın hesap yöntemi

- Göstergeleri Europe/Istanbul gün sınırı, Pazartesi–Pazar hafta ve takvim ayı ile hesapla. İlerleyen dönemde önceki dönemin aynı süreli kesiti kullanılır. Önceki kesit kapsama alınmamışsa karşılaştırma gösterilmez.
- Sonuç beyanı, şube bekleyen, merkez bekleyen, iade, ret ve merkez kabulü ayrı tutulur. Kesin görüşme, kabul edilmiş ve galeriye ulaşılmış sonuçtur. Kabul edilmiş ulaşılamadı kendi göstergesinde kalır. İptal, plan ve kabul edilmemiş sonuç dönüşüm paydasına girmez.
- Paket beyanı dönüşümü, kesin ve satış beyanlı ziyaret sayısının kesin görüşmeye oranıdır. Payda yoksa oran gösterilmez. Üçün altındaki örneklemde sıralama veya nedensellik çıkarılmaz.
- Doğrulanmış ekspertiz için tekil iş emri, kaynak belgesi ve güncel onaylı ziyaret bağlantısı aranır. Şube ve danışman kırılımlarında aynı kayıt yeniden sayılmaz.
- 10 ve 20 haklık paket beyanı ile doğrulanmış ödeme ve iade ayrı hareketlerdir. Net tahsilat brüt doğrulanmış ödeme eksi doğrulanmış iadedir. Kullanılan ücretli hak, kullanılan hediye hak ve kalan bakiyeler ayrı defterlenir.
- Haftalık örnek görüşme hedefi Nilüfer 4 ve Gebze 3, aylık 12 ve 9. Günlük hedef türetilmez. Hedef alarmı dönem kapandıktan, kaynak doğrulandıktan ve bekleyen onaylar çözüldükten sonra üretilir.
- Örnek ziyaret ve onay gecikme eşiği 24 saat. İstisna yanıt hedefleri vaka türüne göre 1–24 saat. Bu limitler, hedefler ve tam ödeme sonrası kullanım koşulu yalnız demo varsayımıdır. Prim, iskonto, kampanya ve iade limitleri gerçek OTOTR kuralı olarak tanımlanmadı.

## Raportör paketi

| Dosya | İçerik ve kullanım |
| --- | --- |
| Yönetim özeti · Markdown | Dönem, şube, kesit, kaynak kalitesi, KPI, önceki dönem, performans gözlemi ve karar bekleyen işler |
| Galeri portföyü · CSV | Demo rapor kesitinde şube, ilerlenen aşama, onay sırası, doğrulanmış iş, sonraki adım, termin ve kaynak kimlikleri |
| Performans tablosu · CSV | Dönem, toplam, şube ve danışman kırılımı. Tutarlar kuruş, oranlar 0–1. Boş oran hesaplanamadığını gösterir. |
| Koordinatör devri ve kaynak · JSON | Rapor sürümü, kaynak kayıtları, istisna önceliği, sorumlu, termin, gerekçe ve teslim geçmişi |
| Geri bildirim ve eğitim · Markdown | Koordinatör kararı, vaka geri bildirimi, yapılan prova, sonuç ve sonraki eğitim adımı |

Günlük paket açık iş ve kritik engelleri, haftalık paket karşılaştırma ve şube performansını, aylık paket hedef ve finans mutabakatını incelemek için kullanılır. Koşullu veya eskimiş sürüm incelemede kalır. Koordinatör revizyon isteyebilir ve Raportör yeni kesiti sürümleyerek teslim eder. Eski sürüm denetim için görünür. Tarayıcıdan indirme dosyayı kullanıcıya verir.

## Uygulamalı kabul provası

1. Veri akışını başlatın veya adım ilerletin. “Z-101” sonucu geldiğinde Şube rolüyle iletin ve Genel Merkez rolüyle kabul edin. Merkezin kabulünden önce ve sonra Performans ekranındaki kesin görüşmeyi karşılaştırın.
2. “Kaynak kesintisi” dosyasını açın. Taşınan olayların geri gelmesini, ardından Veri sorumlusunun belge sunmasını ve Koordinatörün mutabakatı kapatmasını izleyin.
3. Gebze kapasite vakasını Operasyona atayın. Doğrulanmış slotu kaynak kimliğiyle sunun. Gerekirse kanıtı iade edin. Sonraki sürümü inceleyip kapatın.
4. Kapasite dosyasından eğitim geri bildirimi yazın. Eğitim ekranında ajan provayı çalıştırsın. Koordinatör incelemesinde tekrar prova isteyin veya sonucu doğrulayın.
5. Performans’ta günlük, haftalık ve aylık kesitleri geçin. “2 Aralık / Haftalık / Gebze” ile olgun dönem hedef sapmasını Koordinatöre verin.
6. Raportör’de bir dönem paketi hazırlayın ve beş dosyayı indirin. Kaynak koşulluysa veya kayıt değiştiyse önce revizyon verin. Yeni sürümü değerlendirin.
7. Galeri portföyünde ikinci ekspertiz iş emrinden önce ve sonra GAL-A kaydını karşılaştırın. İkinci ziyaretin Merkez onayını verdikten sonra tekrar iş aşaması görünür.
8. PAK-106 kampanya dosyasını Genel Merkeze taşıyın, ek bilgi isteyin ve ikinci turda süreli karar verin. Kaynak olayını uygulayıp hediye kaydını denetleyin.
9. Eğitim ekranındaki bağımsız provaları çalıştırın. Ziyaret yetkisi, iade, ret, kabul sonrası sürüm, gecikme, erteleme, iptal, kesinti, tekrar, çelişki, tahsilat, iade, hediye, bakiye ve şikâyet davranışları her defasında temiz sentetik kopyada sınanır.

## Üretime geçişte değerlendirilmesi gerekenler

Gerçek kaynakla bir sonraki pilot için yetkili kullanıcı ve şube kapsamı, ziyaret ve iş emri kimlik eşlemesi, ödeme/iade defteri, kampanya yönergesi, kalıcı kayıt ve denetim izi, verinin saklama süresi, yeniden deneme ve personel performans kriterleri ayrı kabul gerektirir. Bu sürümde ajan davranışı deterministik kurallar ve provalarla çalışır. Model eğitimi, gerçek Koordinatör teslimi, zamanlayıcı ve canlı ERP bağlantısı kurulmadı.
