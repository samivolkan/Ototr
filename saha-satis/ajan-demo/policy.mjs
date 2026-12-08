export const version = 'SAHA-DEMO-1.1';
export const initialDay = '2026-12-08';
export const roles = {
  feed: 'Demo veri akışı', agent: 'Saha Satış Ajanı', field: 'Saha personeli',
  branch: 'Şube yöneticisi', hq: 'Genel Merkez', coordinator: 'Koordinatör',
  finance: 'Finans', ops: 'Şube Operasyon', data: 'Veri sorumlusu',
  performance: 'KPI ve Performans', reporter: 'Raportör', scheduled: 'Termin bekliyor',
};
export const branches = {nil: 'Nilüfer', gbz: 'Gebze'};
export const people = {D01: 'Demo Danışman 01', D02: 'Demo Danışman 02', M01: 'Demo Şube Yöneticisi'};
export const periods = {day: 'Günlük', week: 'Haftalık', month: 'Aylık'};
export const outcomes = {
  interest: 'İlgili / tekrar görüşme', offer: 'Paket teklifi',
  sale: 'Paket satış beyanı', lost: 'Olumsuz / kayıp', unavailable: 'Galeriye ulaşılamadı',
};
export const stages = {
  planned: 'Planlandı', postponed: 'Ertelendi', cancelled: 'İptal',
  branch: 'Şube onayı bekliyor', hq: 'Merkez onayı bekliyor',
  returned: 'Düzeltme bekliyor', accepted: 'Merkez kabul etti', rejected: 'Merkez reddetti',
};
export const caseStates = {
  open: 'Koordinatör kararı bekliyor', assigned: 'Sorumluya atandı',
  deferred: 'Gerekçeyle ertelendi', proof: 'Kanıt incelemesi', closed: 'Kanıtla kapandı',
  declined: 'Gerekçeyle işlem yapılmadı', escalated: 'Yetkili kararı bekliyor',
};
export const reviewActions = {
  forward: 'Şube kontrolünü tamamla', return: 'Düzeltmeye iade et',
  accept: 'Genel Merkez olarak kabul et', reject: 'Genel Merkez olarak reddet',
};
export const coordinatorActions = {
  assign: 'Sorumluya ata', defer: 'Ertele', escalate: 'Yetkiliye taşı',
  decline: 'Gerekçeyle işlem yapma', close: 'Kanıtı kabul et ve kapat',
  rework: 'Kanıtı geri gönder',
};
export const signals = {
  outage: ['Kaynak kesintisi', 'Kritik', 'data', 1, 'Son başarılı okuma ve eksik aralık belli mi? Yeniden oynatım ve karşılaştırma tamamlanana kadar dönem raporunu koşullu tut.'],
  conflict: ['Çelişen kaynak olayı', 'Kritik', 'data', 2, 'Aynı kaynak kimliğinin iki içeriğini doğrulat. Kayıtları otomatik birleştirme.'],
  invalid: ['Geçersiz / sırası bozuk kayıt', 'Yüksek', 'data', 4, 'Doğru şube, sürüm ve kaynak referansıyla yeni olay iste.'],
  visitSla: ['Ziyaret sonucu gecikti', 'Yüksek', 'field', 4, 'Sonuç veya gerekçeli erteleme için saha sorumlusu ve termin belirle.'],
  branchSla: ['Şube onay sırası gecikti', 'Yüksek', 'branch', 4, 'Şube yöneticisine öncelik ver. Bekleme süresini danışman performansına yazma.'],
  hqSla: ['Merkez onay sırası gecikti', 'Yüksek', 'hq', 4, 'Dosyayı yetkili Genel Merkez rolüne taşı. Resmî sonucu Koordinatör adına verme.'],
  reworkSla: ['İade sonrası düzeltme gecikti', 'Yüksek', 'field', 4, 'İade gerekçesi, kaynak kanıtı, atanan kişi ve yeni süreyi kontrol et.'],
  capacity: ['Şubede kapasite / randevu engeli', 'Yüksek', 'ops', 2, 'Şube slotunu doğrulat, yeniden planla veya şubeler arası devri yetkiliye taşı.'],
  noContact: ['Tekrarlanan ulaşılamama', 'Orta', 'field', 24, 'Önceki temasların tarihini ve kanalını kontrol et, sonraki temas planını belirle.'],
  followup: ['Teklif / fırsat takibi gecikti', 'Orta', 'field', 24, 'Son teklifi ve galeriye temas zamanını kontrol et. Yeni takip planını ve sahibini belirle.'],
  renewal: ['Paket yenileme fırsatı', 'Orta', 'field', 24, 'Ücretli ve hediye bakiyesini ayrı doğrula. Galeriyle yenileme görüşmesi planla ve fiyat istisnasını yetkiliye ilet.'],
  lost: ['Kaybedilen fırsat', 'Orta', 'field', 24, 'Kayıp nedenini kodlat, yeniden temas gerekip gerekmediğine karar ver.'],
  pricing: ['İskonto / standart dışı fiyat', 'Yüksek', 'hq', 4, 'Mevcut fiyatı, talep edilen sapmayı ve gerekçeyi dosyala. Yazılı yönetim kararı olmadan taahhüt verme.'],
  campaign: ['Kampanya / hediye koşulu belirsiz', 'Yüksek', 'hq', 4, 'Yazılı kuralı, geçerlilik dönemini, hak adedini, kimi kapsadığını ve maliyet sahibini iste.'],
  unpaid: ['Paket beyanı / finans mutabakatı', 'Yüksek', 'finance', 8, 'Ödeme ve iade kaynağını doğrulat. Beyan tutarını tahsilat KPI’sından ayrı tut.'],
  rights: ['Paket hakkı istisnası', 'Yüksek', 'finance', 4, 'İş emrini, hak türünü ve bakiyeyi mutabakatla doğrula. Onaylı koşul olmadan hak kullandırma.'],
  inspection: ['Ekspertiz doğrulama uyuşmazlığı', 'Yüksek', 'ops', 4, 'İş emrinin şubesini ve ekspertiz kanıtını karşılaştır. Tek iş emrini bir kez say.'],
  complaint: ['Müşteri şikâyeti / itibar riski', 'Kritik', 'ops', 1, 'Şube yöneticisini bilgilendir, kişisel veriyi maskele, temas ve telafi kararını yetkiliye taşı.'],
  ownership: ['Galeri / şube sahipliği ihtilafı', 'Yüksek', 'ops', 4, 'Galerinin kanıtlı kaydını ve mevcut şubeyi karşılaştır. Yetkisiz şube aktarımı yapma.'],
  target: ['Olgunlaşmış dönemde hedef sapması', 'Orta', 'performance', 24, 'Pay ve paydayı, örneklem boyutunu ve veri tamlığını incele. Hedef değişikliğini yönetim kararına taşı.'],
};
export const workflowHours = 24;
export const statusOwners = {planned:'field', postponed:'field', branch:'branch', hq:'hq', returned:'field'};
export const proofTypes = {
  outage:'source_reconciled', conflict:'source_verified', invalid:'source_verified',
  visitSla:'visit_reconciled', branchSla:'visit_reconciled', hqSla:'visit_reconciled',
  reworkSla:'visit_reconciled', capacity:'slot_verified', noContact:'contact_plan', followup:'contact_plan', renewal:'contact_plan',
  lost:'loss_reason', pricing:'management_decision', campaign:'management_decision',
  unpaid:'finance_reconciled', rights:'finance_reconciled', inspection:'work_order_verified',
  complaint:'incident_review', ownership:'ownership_review', target:'performance_review',
};
