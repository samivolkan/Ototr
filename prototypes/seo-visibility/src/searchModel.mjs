export const states={indexed:'Dizinde',excluded:'Dizinde değil',unknown:'Doğrulanamadı'};
export function combine(data){
 const inv=data?.inventory,checks=new Map(data?.inspections?.rows?.map(r=>[r.url,r])),branches=new Map(inv?.branches?.map(b=>[b.url,b]));
 const pages=new Map(data?.performance?.pages?.map(p=>[p.key,p]));
 return (inv?.urls||[]).map(url=>{
  const branch=branches.get(url),row=checks.get(url);
  return {url,branch,kind:branch?'Şube':new URL(url).pathname.startsWith('/blog/')?'Blog':'Diğer',
   metric:branch?data.performance?.byBranch?.[url]?.total:pages.get(url),state:'unknown',...row};
 });
}
export function counts(rows){
 return rows.reduce((a,r)=>{a[r.state]++;return a},{indexed:0,excluded:0,unknown:0});
}
export const errors={
 PROFILE_UNMATCHED:'Tekil profil doğrulanamadı.',GBP_INCOMPLETE:'Google’da eksik gün var.',GBP_RECONNECT:'İşletme Profili izni gerekli.',GBP_UNAVAILABLE:'İşletme raporu güncellenemedi.',
 LOGIN:'Önce ERP oturumunuzu açın.', DENIED:'Bu rapor yalnız bağlantı sahibi ve yetkili yöneticilere açık.',
 ONLY_OWNER:'Bağlantıyı Google hesap sorumlusu kurabilir.', GSC_NOT_CONFIGURED:'Google okuma izni bekleniyor.',
 TOO_SOON:'Yeni veri almak için son denemeden sonra 5 dakika bekleyin.', RUNNING:'Google verileri alınıyor. Biraz sonra durumu yenileyin.',
 GA_PERMISSION_REQUIRED:'Analytics okuma izni veya mülk seçimi eksik.',RECONNECT_REQUIRED:'Google okuma iznini yenileyin.',
 API_DISABLED:'Google Cloud projesinde ilgili API kapalı.', GOOGLE_403:'Google bu mülk için erişime izin vermedi.',
 GOOGLE_429:'Google sorgu kotası doldu.',NO_FINAL_DATA:'Google kesinleşmiş arama verisi göndermedi.',PERIOD_UNAVAILABLE:'Arama dönemi alınamadı.',
 CANCELLED:'Google izin işlemi iptal edildi.',GSC_SCOPE_REQUIRED:'Search Console okuma izni gerekli.',PROPERTY_DENIED:'Hesabın ototr.com alan adına erişimi yok.',
 INVENTORY_EMPTY:'Sayfa veya şube listesi doğrulanamadı.', LOGIN_WAIT:'ERP oturumu bekleniyor.',SERVICE_ERROR:'Sunucuya ulaşılamadı. Durumu tekrar kontrol edin.'
};
export function filterPages(rows,state,kind,term){
 const q=term.trim().toLocaleLowerCase('tr');
 return rows.filter(r=>(!state||r.state===state)&&(!kind||r.kind===kind)&&[r.url,r.branch?.name,r.reason].some(s=>s?.toLocaleLowerCase('tr').includes(q)));
}
