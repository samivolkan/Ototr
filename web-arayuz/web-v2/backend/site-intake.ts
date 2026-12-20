import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(Deno.env.get('SUPABASE_URL')!,key,{auth:{persistSession:false}});
const origins=new Set(['https://samivolkan.github.io','https://ototr-ekspertiz.samivolkan.chatgpt.site','https://ototr.com','https://www.ototr.com','https://ototr.com.tr','https://www.ototr.com.tr','http://127.0.0.1:4173']);
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const normal=(s:string)=>s.replace(/[^a-zA-Z0-9]/g,'').toUpperCase();
Deno.serve(async(req)=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':origins.has(origin)?origin:'https://ototr.com','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'content-type','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 const fail=(error:string,status=400)=>send({ok:false,error},status);
 if(origin&&!origins.has(origin))return fail('İzin verilmeyen kaynak.',403);
 if(req.method==='OPTIONS')return send({ok:true});
 if(req.method!=='POST')return fail('Yalnızca POST istekleri kabul edilir.',405);
 const kind=new URL(req.url).pathname.split('/').at(-1)||'';
 if(!['appointment','franchise','report'].includes(kind))return fail('İşlem bulunamadı.',404);
 try{
  if(Number(req.headers.get('content-length')||0)>12000)return fail('Form çok uzun.',413);
  const raw=await req.text();if(raw.length>12000)return fail('Form çok uzun.',413);
  const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x)||x.website)return fail('Geçersiz form.');
  const s=(n:string,max=160)=>typeof x[n]==='string'?x[n].trim().slice(0,max):'';
  const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
  const rate=await db.rpc('website_rate_limit',{p_bucket:await hash(key+'|sites-v2|'+kind+'|'+ip)});
  if(rate.error)return fail('Servis şu an kullanılamıyor.',503);
  if(rate.data!==true)return fail('Çok sayıda deneme. 15 dakika sonra tekrar deneyin.',429);
  if(kind==='report'){
   const report=normal(s('reportNo',100)),plate=normal(s('plate',12));
   if(report.length<5||plate.length<5||plate.length>10)return fail('Rapor numarasını ve plakayı kontrol edin.');
   const result=await db.rpc('ototr_site_report_v1',{p_report:report,p_plate:plate});
   if(result.error)return fail('Doğrulama servisine ulaşılamadı.',503);
   if(!result.data)return fail('Verilen rapor numarası ve plakayla eşleşen doğrulanabilir kayıt bulunamadı.',404);
   return send({ok:true,record:result.data});
  }
  const phone=s('phone',20).replace(/[\s()+-]/g,'').replace(/^90/,'0');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s('requestId'))||s('fullName',120).length<3||!/^05\d{9}$/.test(phone)||x.kvkkConsent!==true)return fail('Ad soyad, geçerli cep telefonu ve aydınlatma onayı gerekli.');
  let p:Record<string,unknown>={fullName:s('fullName',120),phone,kvkkConsent:true,note:s('note',1200)};
  if(kind==='appointment'){
   const date=s('preferredDate'),time=s('preferredTime'),d=new Date(date+'T12:00:00Z'),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
   if(!['bursa-nilufer-oto-ekspertiz','bursa-inegol-oto-ekspertiz','kocaeli-gebze-oto-ekspertiz'].includes(s('branchSlug'))||!['Temel','Uzman','Dolu Dolu','OTOTR 360 Güvence','Kararsızım'].includes(s('service')))return fail('Şube ve paket seçin.');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date||date<today||+d-+new Date(today+'T12:00:00Z')>90*86400000)return fail('Önümüzdeki 90 gün içinde geçerli bir tarih seçin.');
   const weekend=[0,6].includes(d.getUTCDay()),m=/^(\d{2}):(00|30)$/.exec(time),min=m?Number(m[1])*60+Number(m[2]):-1;
   if(time!=='Fark etmez'&&(min<(weekend?540:510)||min>=(weekend?1020:1110)))return fail('Çalışma saatleri içinde saat seçin.');
   p={...p,branchSlug:s('branchSlug'),service:s('service'),preferredDate:date,preferredTime:time,plate:normal(s('plate',12)),brandModel:s('brandModel',100)};
  }else{
   const sqm=s('squareMeters'),email=s('email',160);
   if(s('province').length<2||s('district').length<2||x.processingConsent!==true||!/^\S+@\S+\.\S+$/.test(email)||!['Yeni yatırım','Mevcut işletmeyi dönüştürme'].includes(s('applicationType'))||!['Henüz belirlenmedi','Yer araştırıyorum','Yerim hazır'].includes(s('hasLocation'))||sqm&&!/^\d{1,6}$/.test(sqm)||sqm&&(+sqm<1||+sqm>100000))return fail('Başvuru bilgilerini ve izin alanlarını kontrol edin.');
   p={...p,province:s('province',80),district:s('district',80),applicationType:s('applicationType'),hasLocation:s('hasLocation'),budget:s('budget',80),processingConsent:true,contactConsent:x.contactConsent===true,email,company:s('company',120),location:s('location',250),squareMeters:sqm,start:s('start'),sectorExperience:s('sectorExperience')};
  }
  const result=await db.rpc('ototr_site_submit_v1',{p_kind:kind,p_request_id:s('requestId'),p_hash:await hash(JSON.stringify(p)),p_payload:p});
  if(result.error){
   if(result.error.message.includes('IDEMPOTENCY_CONFLICT'))return fail('Bu istek farklı bilgilerle işlendi. Formu yenileyin.',409);
   if(result.error.message.includes('BRANCH_UNAVAILABLE'))return fail('Şube şu an talep kabul edemiyor.');
   return fail('Talep kaydedilemedi. Lütfen tekrar deneyin.',503);
  }
  return send(result.data,201);
 }catch(e){return fail(e instanceof SyntaxError?'Geçersiz form.':'İşlem tamamlanamadı. Lütfen tekrar deneyin.',e instanceof SyntaxError?400:503)}
});
