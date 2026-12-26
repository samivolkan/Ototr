export const clock='2026-12-26T10:30:00+03:00';
export const ago=min=>new Date(Date.parse(clock)-min*60000).toISOString();
export function sample(scenario='base'){
  function make(id,name,scope,team,source,impact,next,extra={}){
    return {id,name,scope,team,source,impact,next,enabled:true,first_due_at:ago(4320),cadence:5,grace:2,
      runtime_limit:8,success_limit:12,ttl:15,last_attempt_at:ago(3),last_completed_at:ago(2),
      last_outcome:'succeeded',last_completed_result:'succeeded',last_success_at:ago(2),
      last_failure_at:null,source_at:ago(4),coverage:'complete',stage:'coordinator_pending',
      reviewed:false,risk:false,owner:null,question:'',...extra};
  }
  const list=[
    make('RAP-01','Raportör','Merkez','Veri ekibi','Günlük rapor girdileri',
      '25 Aralık yönetim raporu henüz oluşmadı. Günlük toplamlar beklemede.',
      'Zamanlayıcı günlüğünü ve kapanan dönemi kontrol et. Aynı dönem için ikinci kayıt açma.',
      {last_outcome:'failed',last_completed_result:'failed',last_attempt_at:ago(12),last_completed_at:ago(11),last_success_at:ago(26),last_failure_at:ago(11),fault:'TIMEOUT',source_at:ago(10),output_required:true,output_due_at:ago(605),output_at:null,ttl:60}),
    make('REV-N','Yorum ajanı','Nilüfer','Yorum ekibi','Google senkronizasyonu',
      'Günlük yorum sayısı ve yanıt oranı doğrulanamıyor.',
      'Google senkronizasyonunu doğrula. Belirsiz yanıtları tekrar yayımlama.',
      {source_at:ago(1570),ttl:1440,success_limit:15,last_attempt_at:ago(2),last_completed_at:ago(1),last_success_at:ago(1),owner:'Yorum ekibi'}),
    make('SEO-GBP','Dijital büyüme','Nilüfer','Dijital ekip','İşletme profili',
      'Profil yenilemesi başarısız. Son doğrulanmış ölçüm, tanımlı süre içinde.',
      'Erişim yetkisini kontrol et ve manuel izleme planını değerlendir.',
      {last_outcome:'failed',last_completed_result:'failed',last_attempt_at:ago(5),last_completed_at:ago(4),last_failure_at:ago(4),last_success_at:ago(35),source_at:ago(35),ttl:120,cadence:30,grace:10,success_limit:60,fault:'AUTH',owner:'Dijital ekip',risk:true,reviewed:true,stage:'decision_pending',question:'Profil bağlantısı düzelene kadar günlük manuel kontrol için ek mesai ayrılsın mı?'}),
    make('SAT-G','Satış takibi','Gebze','Satış ekibi','Kasa kapanışı',
      'Şube satış toplamı doğrulanamadı. Eksik değerler toplama alınmadı.',
      'İlk kaynak bağlantısını ve kasa kapanışını doğrula.',
      {first_due_at:ago(1),last_outcome:'never',last_completed_result:null,last_attempt_at:null,last_success_at:null,last_completed_at:null,source_at:null,coverage:'missing'}),
    make('TASK2','Görev takibi','Merkez','Operasyon','TASK2 iş özeti',
      'Son doğrulanmış iş özeti kullanılabilir.',
      'Süren işlemin bitişini izle.',{last_outcome:'running',last_attempt_at:ago(1),last_success_at:ago(6),last_completed_at:ago(6),source_at:ago(6),ttl:12}),
    make('SAH-G','Saha takibi','Gebze','Saha ekibi','Ziyaret kayıtları',
      'Ziyaret özeti doğrulandı. Önceki hata giderildi.',
      'Yeni istisna oluşursa incele.',{last_failure_at:ago(63),fault:'SOURCE',source_at:ago(7)}),
    make('OPS-N','İş emirleri','Nilüfer','Operasyon','İş emri kayıtları',
      'Kontrol süresi aşıldı. İş emri özeti henüz güncel.',
      'Bağlantı ve işlem süresini incele. Çakışan ikinci bir işlem başlatma.',
      {last_attempt_at:ago(12),last_outcome:'running',last_success_at:ago(14),last_completed_at:ago(14),source_at:ago(14),ttl:30,risk:true,question:'Gecikme devam ederse öğle vardiyasına ek kontrol sorumlusu atansın mı?'})
  ];
  if(scenario==='fixed') for(const r of list) Object.assign(r,{last_outcome:'succeeded',last_completed_result:'succeeded',last_attempt_at:ago(0.8),last_completed_at:ago(0.5),last_success_at:ago(0.5),source_at:ago(0.5),coverage:'complete',output_at:r.output_required?ago(0.5):null,impact:'Son kontrol doğrulandı. Kaynak verisi kullanılabilir.',next:'Rutin takip sürüyor.',risk:false,stage:r.stage==='decision_pending'?'decided':'coordinator_pending',decision:r.stage==='decision_pending'?'Ek mesai gerekmiyor.':null});
  if(scenario==='paused') Object.assign(list[4],{enabled:false,last_outcome:'succeeded',last_attempt_at:ago(7),impact:'Planlı görev takibi duraklatıldı.',next:'Yetkili ekipten duraklatma süresini doğrula.'});
  return list;
}
