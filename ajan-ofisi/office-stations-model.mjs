// Presentation mapping only. Existing agent IDs, permissions and reporting lines are unchanged.
export const officeStations = [
 {id:'HR',name:'İK',row:'Merkez birimleri',point:[24,27],href:'../gm-ik/',role:'Personel, organizasyon ve eğitim kayıtlarının takibi.',gap:'Kişi bazlı görev ve izin özeti bu ofise bağlı değil.'},
 {id:'FIN',name:'Finans',row:'Merkez birimleri',point:[42,27],source:'franchise',href:'franchise-specialist.html',role:'Bayi tahsilat ve royalty süreçleri; Franchise kaynaklı teknik devirlerin takibi.',gap:'Finans devri tahsilatın gerçekleştiği anlamına gelmez. Para kararları Sami onayındadır.'},
 {id:'FRA',name:'Franchise Yönetimi',row:'Merkez birimleri',point:[60,27],source:'franchise',href:'franchise-specialist.html',role:'Mevcut Franchise ekibi: aday, bayi açılışı ve birimler arası aktarım.',gap:'Franchise Yönetimi görünen addır; FRA kimliği ve mevcut Franchise kayıtları korunur.'},
 {id:'PERF',name:'KPI ve Performans',row:'Merkez birimleri',point:[78,27],href:'kpi-performance.html',role:'Şube ve ekip hedeflerini gerçekleşen değerlerle karşılaştırır; sapma, veri eksikliği ve iyileştirme önerisini Koordinatöre iletir. Rapor hazırlamaz veya sunmaz; işletme hedefini değiştirmez.',gap:'Hedef kayıt sayısı başarı oranı değildir. Dönemsel KPI ve hedef karşılaştırmaları mevcut Raportör kayıtlarından, doğrulanmış kapsamda gösterilir.'},
 {id:'GUARD',name:'Raportör',row:'Koordinasyon',point:[24,51],href:'reporter.html',role:'Birimlerin kaynaklı sonuçlarını günlük, haftalık ve aylık raporlarda birleştirir. Rapor, düzeltme ve yönetim sunumu geçmişini tutar; önce Koordinatöre teslim eder. KPI hedefini değiştirmez.'},
 {id:'COO',name:'Koordinatör',row:'Koordinasyon',point:[50,55],href:'decision-desk.html',role:'Ekip çıktılarını izler, inceleme ve onayları toplar. Mevcut yetki sınırları korunur.'},
 {id:'TASK',name:'Görev Ajanı',row:'Koordinasyon',point:[74,51],source:'task2',href:'../isler/',role:'Görev atamalarını, kabul durumunu, süreleri ve gecikmeleri takip eder.',gap:'Özet kaynağı kişi adlarını ve tekil görev detaylarını içermez. Ayrıntılar mevcut görev panosunda.'},
 {id:'LEGAL',name:'Hukuk Ajanı',row:'Koordinasyon',point:[89.4,65.6],href:'../google-review-management.html',role:'Hukuk sevklerini, belge durumunu ve yayın bekletmelerini izler. Dosya ve yayın kararlarını yetkili kişi verir.'},
 {id:'REV',name:'Yorum Yönetimi',row:'Günlük icra',point:[13,82],href:'review-team.html',role:'Yorum, yanıt taslağı ve insan incelemesi. Mevcut gönderim kuralları geçerlidir.'},
 {id:'OPS',name:'Ekspertiz Operasyonu',row:'Günlük icra',point:[32,89],href:'branch-operations.html',role:'Kabul, teknik testler, rapor hazırlığı, sunum ve rapor teslimi. Ekspertiz bulgularına müdahale etmez.'},
 {id:'SALE',name:'Saha Satış',row:'Günlük icra',point:[52,82],source:'sales',href:'../saha-satis/?v=v2-main',role:'Saha görevlerini, ziyaretleri ve süre aşımını izler.',gap:'Özet kayıtları kişi bazlı görev ilerlemesi içermez; mevcut Saha Satış ekranından incelenir.'},
 {id:'COM',name:'Müşteri Şikayetleri',row:'Günlük icra',point:[69,82],href:'../gm-sikayet/index.html',role:'Şikayet incelemesi, kanıt ve çözüm takibi.'},
 {id:'SEO',name:'SEO, Web ve Ads',row:'Günlük icra',point:[87,82],href:'seo-workspace.html',role:'Teknik SEO, içerik, web geliştirme ve Ads önerilerinin hazırlanması.',gap:'Ads bağlantısı hazır değil. Yerel görevler otomatik çalışan ajan kanıtı değildir.'}
];
export const percentage = value => typeof value==='number' && Number.isFinite(value) && value>=0 && value<=100 ? value : null;
export const overallProgress = car => percentage(car?.erpProgress?.pct);
export function validOperationSnapshot(value,now=Date.now()) {
 const at=Date.parse(value?.observedAt);
 return value?.ok===true && Array.isArray(value.cases) && Number.isFinite(at) && now-at<=90000 && at<=now+30000 && value.cases.every(c=>typeof c.id==='string'&&typeof c.plate==='string'&&Array.isArray(c.tasks));
}
export const stageOrder=['intake','body','mechanical','presentation','delivery'];
