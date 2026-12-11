export const periods={daily:'Günlük',weekly:'Haftalık',monthly:'Aylık'};
export const reportPeriods={...periods,live:'Anlık yorum ajanı'};
export function reportTitle(r){return r.snapshot?.title||`${reportPeriods[r.period]||r.period} yönetim raporu`;}
export const states={coordinator_pending:'Koordinatör incelemesinde',revision_requested:'Düzeltme bekliyor',management_presented:'Yönetime sunuldu',decision_pending:'Karar bekliyor',decided:'Karar kaydedildi'};
export const dimensions={network:'Tüm OTOTR',region:'Bölge',dealer:'Bayi',branch:'Şube',hq:'Genel merkez',channel:'Kanal',department:'Departman',employee:'Personel',service:'Hizmet / paket',reason:'Konu / neden',priority:'Önem',candidate_stage:'Aday aşaması',supplier:'Tedarikçi',device:'Cihaz'};
const definitions=[
 ['complaints','Müşteri şikâyetleri','Yeni şikâyet|Açık şikâyet|Çözülen şikâyet|Geciken şikâyet|Tekrar açılan şikâyet|İlk yanıt süresi|Çözüm süresi|100 işlem başına şikâyet|Çözüm sonrası memnuniyet','channel,reason,priority'],
 ['reviews','Müşteri yorumları','Yeni yorum|Ortalama puan|Yanıtsız yorum|Yanıt süresi|Yanıt oranı|Olumlu yorum|Olumsuz yorum|Tekrar eden konular','channel,reason'],
 ['sales','Satış performansı','İşlem adedi|Satış tutarı|Ortalama satış|Paket dağılımı|Ek hizmet satışı|İndirim|İptal|İade','channel,service'],
 ['field_sales','Saha satış / kurumsal müşteri','Galeri ziyareti|Yeni müşteri|Ziyaretten satışa dönüşüm|Aktif galeri|Pasif galeri|Tekrar satın alma|Müşteri başına işlem','employee,channel'],
 ['hr','İnsan kaynakları','Kadro ihtiyacı|İşe giriş|İşten çıkış|Personel devri|Devamsızlık|Fazla mesai|Eğitim tamamlama|Yetkinlik|Performans','department,employee'],
 ['finance','Finans','Satış tutarı|İşlem adedi|Ortalama satış|Tahsilat|Vadesi geçen alacak|Alacak yaşlandırması|Gider kalemleri|Nakit akışı|Kârlılık','department'],
 ['royalty','Royalty','Royalty matrahı|Tahakkuk|Tahsil edilen royalty|Geciken royalty|Hesaplama farkı|Sözleşme istisnaları',''],
 ['operations','Operasyon','Açılan iş emri|Tamamlanan iş emri|İşlem süresi|Bekleme süresi|Kapasite kullanımı|Tekrar işlem|Eksik rapor|Hizmet kesintisi','service'],
 ['franchise','Franchise geliştirme','Aday başvurusu|İlk temas|Görüşme|Teklif|Sözleşme|Kayıp aday|Kayıp nedenleri|Aday dönüşüm oranı','channel,candidate_stage,reason'],
 ['dealer_health','Franchise açılış / bayi sağlığı','Planlanan açılış|Tamamlanan açılış|Açılış gecikmesi|Yatırım hazırlığı|Eğitim hazırlığı|Ekipman hazırlığı|Sistem kurulumu|İlk dönem performansı|Standartlara uyum','candidate_stage'],
 ['quality','Kalite / teknik denetim','Denetim sonucu|Uygunsuzluk|Rapor hatası|Açık düzeltici faaliyet|Tekrarlayan sorun|Kalibrasyon gecikmesi|Düzeltme süresi','service,device,reason'],
 ['marketing','Pazarlama / dijital görünürlük','Kampanya harcaması|Başvuru|Randevu|Doğrulanmış satış dönüşümü|Müşteri edinme maliyeti|Organik görünürlük','channel'],
 ['customer_experience','Randevu / müşteri deneyimi','Randevu adedi|Gelmeme|Randevu iptali|Bekleme süresi|Memnuniyet|Tekrar ziyaret|Randevudan işleme dönüşüm','channel,service'],
 ['procurement','Stok / satın alma / bakım','Kritik stok|Sarf tüketimi|Satın alma gideri|Tedarik süresi|Cihaz arızası|Bakım gecikmesi|Duruş süresi','supplier,device'],
 ['actions','Görev / aksiyon takibi','Açılan görev|Tamamlanan görev|Geciken görev|Rapordan doğan aksiyon|Tekrarlayan gecikme|Zamanında tamamlama','department,employee,priority'],
 ['data_health','Veri / sistem sağlığı','Veri göndermeyen şube|Eksik kayıt|Senkronizasyon hatası|Eski veri|Başarısız rapor gönderimi|Veri tamamlık oranı','department']
];
export const catalog=definitions.map(([id,name,metrics,extra])=>({id,name,metrics:metrics.split('|').map((label,i)=>({id:`${id}_${i+1}`,label})),dimensions:['network','region','dealer','branch','hq',...extra.split(',').filter(Boolean)]}));
export function defaults(){return {version:1,timezone:'Europe/Istanbul',schedules:{daily:{enabled:true,time:'00:15',day:1},weekly:{enabled:true,time:'09:00',day:1},monthly:{enabled:true,time:'09:00',day:1}},categories:Object.fromEntries(catalog.map(c=>[c.id,{enabled:true,periods:Object.keys(periods),dimensions:c.dimensions,goals:[],threshold:10,missing:'flag'}]))};}
export function validateConfig(c){
 if(!c||c.timezone!=='Europe/Istanbul'||!c.schedules||!c.categories)throw Error('Yapılandırma geçersiz.');
 for(const key of Object.keys(periods)){const s=c.schedules[key];if(!s||typeof s.enabled!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)||!Number.isInteger(s.day)||s.day<1||s.day>(key==='weekly'?7:28))throw Error('Takvim geçersiz.');}
 for(const cat of catalog){const x=c.categories[cat.id];if(!x||typeof x.enabled!=='boolean'||!Array.isArray(x.periods)||!x.periods.length||x.periods.some(p=>!periods[p])||!Array.isArray(x.dimensions)||!x.dimensions.length||x.dimensions.some(d=>!cat.dimensions.includes(d))||!Number.isFinite(x.threshold)||x.threshold<0||x.threshold>100||!['flag','hold'].includes(x.missing)||!Array.isArray(x.goals))throw Error(`${cat.name}: ayarlar geçersiz.`);
  for(const g of x.goals)if(!cat.metrics.some(m=>m.id===g.metric)||!periods[g.period]||!cat.dimensions.includes(g.dimension)||typeof g.scope!=='string'||!g.scope.trim()||g.scope.length>100||!Number.isFinite(g.value)||g.value<0||!['min','max'].includes(g.direction))throw Error(`${cat.name}: hedef geçersiz.`);
  const keys=x.goals.map(g=>[g.metric,g.period,g.dimension,g.scope.trim()].join('|'));if(new Set(keys).size!==keys.length)throw Error(`${cat.name}: aynı kapsam için yinelenen hedef var.`);
 }
 return c;
}
export function compare(actual,target,direction='min'){if(actual===null||actual===undefined||target===null||target===undefined)return null;const delta=actual-target;return {delta,percent:target===0?null:delta/target*100,met:direction==='max'?actual<=target:actual>=target};}
export function canTransition(state,action){return ({review:['coordinator_pending','revision_requested'],return:['coordinator_pending'],present:['coordinator_pending'],decide:['decision_pending']})[action]?.includes(state)||false;}

export function goalActual(section,goal,previous=false){const rows=section[previous?'previous_rows':'rows']||[];let matched=rows.filter(r=>r.fresh===true);if(goal.dimension==='branch')matched=matched.filter(r=>r.branch===goal.scope||r.label===goal.scope);else if(goal.dimension==='region')matched=matched.filter(r=>r.region===goal.scope);else if(goal.dimension!=='network'||goal.scope!=='*')return null;
 // A subset of branches cannot establish network or regional achievement.
 if(goal.dimension!=='branch'||matched.length!==1)return null;return matched[0]?.values[goal.metric]??null;}

// A returned report waits with its author, not with the coordinator.
export function reportHandoffs(reports){return reports.filter(r=>['coordinator_pending','revision_requested'].includes(r.status)).map(r=>{const returned=r.status==='revision_requested';return {id:'report:'+r.id,source:'reporter',recordId:r.id,from:returned?'COO':r.snapshot?.unit_id==='MGR-SEO'?'SEO':'GUARD',to:returned?(r.snapshot?.unit_id==='MGR-SEO'?'SEO':'GUARD'):'COO',title:reportTitle(r),state:states[r.status],waiting:returned?(r.snapshot?.unit_id==='MGR-SEO'?'Dijital Büyüme düzeltmesi ve yeniden sunumu':'Raportör düzeltmesi ve yeniden sunumu'):'Koordinatör analizi ve yönlendirmesi',evidence:'reporter_reports · '+r.id,at:r.updated_at||r.created_at,detail:r.snapshot?.unit_id==='MGR-SEO'?(returned?'Dijital Büyüme biriminde düzeltme bekleniyor.':'MGR-SEO tekil birim özeti. Koordinatör incelemesi bekleniyor.'):returned?'Düzeltme istenmiş rapor; yeniden sunulana kadar Raportörde bekler.':'Raportör tarafından üretildi. Koordinatör incelemesi bekleniyor.'};});}
