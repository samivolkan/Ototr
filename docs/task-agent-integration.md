# OTOTR görev, çalışan ve ajan entegrasyonu

## Bu sürümün kapsamı

Görev uygulamasına “Ajan ve iş akışları” merkezi eklendi. Çalışanların mevcut
Görevlerim ve görev kartları korunur. Organizasyon içinden Yetkiler ve Ajanlar
görünümlerine ulaşılır; mükerrer Üyeler menüsü kaldırıldı.

İki çalışma alanı açık biçimde belirtilir:

| Alan | Kayıt kaynağı | Yürütme |
| --- | --- | --- |
| `?demo=task#agent-center` | Bu tarayıcıdaki örnek çalışma alanı | Altı şablonla kabul, teslim, bağımsız onay, revizyon ve otomatik sonraki görev |
| ERP oturumuyla `#agent-center` | Mevcut yetkili Supabase RPC servisleri | Gerçek birim görevleri ve ajan koordinatör kuyruğu; işlemler mevcut sunucu ekranlarında |

Demo akışı gerçek Franchise yaşam döngüsünün yerine geçmez; altı adımlı bir
görev pilotudur. Mevcut 14 aşamalı Franchise modeli ve iş kuralları korunur.
Demo işlemleri gerçek personel hesabı, sözleşme, ödeme veya şube açılışı üretmez.

## Veri sözleşmesi

Ajan kimlikleri `ajan-ofisi/office-data.json` içinden alınır. Ayrı, çakışan ajan
kimlikleri üretilmez. Mevcut 19 uzman kimliği ve katalogdaki aktif/planlı durumları
gösterilir; katalogda yer almak çalışan bir LLM servisi anlamına gelmez.

Görevler `assignee`, `creator`, `participants`, `observers`, `reviewerId`,
`agentId`, `sourceType`, `sourceId`, `sourceUnitId`, `targetUnitId`,
`nextAssigneeId`, `nextTaskId` ve `workflowMeta` üzerinden ilişkilendirilir.
İnsan sorumlusu bir ERP çalışan hesabıdır; ajan için sahte bir çalışan hesabı
açılmaz. `workflowMeta.run` kaynak kayıt numarası ve adım sorumlularını taşır.

Her teslim sonuç/kanıt metni ister. Onaylayan, işi yapan kişiden farklı olmalıdır.
Onay işlemi önce sonraki sorumlunun uygunluğunu doğrular; ardından mevcut işi
kapatıp tam bir sonraki görevi açar. Tek kaynak + şablon bir akışa karşılık gelir.
Eski görev sürümünden işlem ve yinelenen onay yeni görev oluşturamaz.

## Demo şablonları

| Şablon | Adımlar | Bağlı ajanlar |
| --- | ---: | --- |
| Franchise | 6 | FRA-01, FIN-02, FRA-02, FRA-04, FRA-03 |
| İK işe giriş | 4 | HR-01, HR-02 |
| Finans belge/mutabakat | 3 | FIN-02, FIN-03, FIN-04 |
| Satış fırsatı | 4 | SALE-02, SALE-01, FIN-02 |
| Şikâyet çözümü | 3 | COM-01, COM-02 |
| Pazarlama hazırlığı | 3 | SEO-03, SEO-02 |

İlk adımlarda ajana iş verilir ve insan sorumlusu belirlenir. Demo ajan sonucu,
başarı veya hata şeklinde açıkça simüle edilir. Hata tekrar denenebilir; sonucu
insan onaylar. Ajan adımından sonra oluşan işin kaynak türü `agent` olur ve
“Ajandan gelenler” kutusunda izlenir.

## İK, yetki ve devir

Pasif çalışanın mevcut veya gelecekteki sorumlulukları sessizce silinmez.
Akış engellenir ve yöneticiye “İK sorumluluk devri gerekli” bilgisi gösterilir.
Yönetici aktif vekili seçer; mevcut atama, gelecekteki adımlar ve onay ilişkileri
birlikte güncellenir. Aynı kişinin hem hazırlayan hem onaylayan olacağı devir
reddedilir. İşlem geçmişi ve yeni sorumluya bildirim üretilir.

Önceki adımın sorumlusu sonraki göreve gözlemci olarak eklenir. Her akışın
proje erişimi ayrı tutulur; aynı birimdeki başka bir akışın çalışanları bu
projenin üyeliğini otomatik kazanmaz. Gözlemci akışı izler, kendi başına
kabul/teslim/onay işlemi yapamaz. İzleyici
hesabı yeni akış başlatamaz. İş akışı durumu normal görev tamamlama, sürükleme,
toplu işlem veya düzenleme penceresinden atlanamaz. Akış görevleri çoğaltılamaz
ve denetim geçmişi silinemez. Tamamlanmış işler arşivlenebilir.

Bildirimler alıcı kimliğine göre süzülür. Bir çalışanın “tümünü okundu işaretle”
işlemi başka çalışanın bildirimini değiştirmez.

## Kalıcılık ve hata davranışı

Demo akışları onay anında senkron olarak saklanır. Önceki 150 ms gecikmenin
hemen yenilemede son onayı kaybettiği tarayıcı testiyle bulundu ve düzeltildi.
Tarayıcı depolaması başarısızsa yeni akış/devir/onay değişikliği geri alınır.
Canlı ERP kaydı mevcut sunucu sürüm ve yetki kontrollerini kullanmaya devam eder.
Demo, çok kullanıcılı sunucu veritabanı yerine geçmez.

## Canlı servis doğrulaması

2026-12-16 kontrolünde runtime-config ile eşleşen `ototr-staging` projesi
`ACTIVE_HEALTHY` durumundaydı. Salt okunur veritabanı sorgusunda şu servisler
doğrulandı:

- `task2_workspace_api`
- `task2_org_action`
- `task2_agent_intake`
- `task2_delivery_action`
- `task2_handoff_action`

Aynı sorguda 13 birim, 17 üyelik ve 1 koordinatör masası bulundu. `isler-api`
ve `hr-account-management` Edge Functions aktifti. Bu kontrol servislerin
mevcudiyetini kanıtlar; her gerçek çalışanın uçtan uca işlemini kanıtlamaz.
Canlı iş kayıtlarında test amaçlı yazma yapılmadı.

Canlı merkez, oturum sahibinin yetkisiyle son 30 birim görevini ve ajan kuyruğunu
okur. Gelen/giden filtresi sunucuya gönderilir. Sayaçlar bu sayfanın kapsamını
gösterir; alınamayan liste doğrulanmış sıfır sayılmaz. Kayda tıklamak mevcut
sunucu kontrollü görev/koordinatör penceresini açar. “Bağlantıyı doğrula” gerçek
RPC çağrılarıyla servis erişimini kontrol eder.

## Testler

```sh
cd isler/gr8r
npm run lint
npm run build
```

```sh
node --test tests/task-agent-workflows.test.mjs \
  tests/task2-handoff-client.test.mjs tests/task2-delivery-client.test.mjs \
  tests/task2-assignment-client.test.mjs tests/franchise-workflow.test.mjs \
  tests/franchise-demo-workflow.test.mjs tests/ik2-model.test.mjs \
  tests/work-source-binding.test.mjs tests/office-demo-journey.test.mjs
```

Bu grup 78 testi kapsar. `tests/isler` içindeki `npm test` mevcut PostgreSQL
yetki, birim yönlendirme, kaynak köprüsü ve ajan kuyruğu için 17 ek test çalıştırır.

İzole yerel test sunucusu `node tests/isler/local-server.mjs` açıkken:

```sh
cd tests/isler
npm run browser:workflow
```

Üç tarayıcı senaryosu şunları doğrular:

1. Franchise'ın altı adımı, mükerrer kaynak, ajan hatası/tekrar deneme, revizyon,
   kişi değiştirerek kabul/teslim/onay, hemen yenilemede kalıcılık, İK pasiflik ve
   vekâlet, diğer beş şablon, mobil görünüm, izleyici sınırı, depolama hatasında
   geri alma.
2. 15 sayfa, 9 çalışan görünümü, görev oluşturma ve ayrıntı pencerelerinde
   bilinen İngilizce arayüz kalıntılarının regresyon taraması.
3. ERP oturumu, gerçek RPC sözleşmesiyle servis erişimi, ajan kuyruğu ve birim
   görev pencereleri; yalnızca izole PGlite test veritabanında.

## Yayına ilişkin sınır

Bu sürüm gerçek ajan süreçlerini veya katalogda planlı departmanları otomatik
etkinleştirmez. Altı şablonun yeni orkestrasyon motoru demo alanındadır.
Canlı alanda mevcut, sunucu yetkili yönlendirme/teslim servisleri kullanılır.
Gerçek LLM görev çalıştırıcısı ve altı şablonun canlı otomatik adımları için
sunucu tarafında plan/rol eşlemesi, ajan kimlik doğrulaması ve görev kuyruğu
çalıştırıcısı ayrıca devreye alınmalıdır. Tarayıcıdaki demo kaydı bu işlemlerin
yerine kabul edilmez.
