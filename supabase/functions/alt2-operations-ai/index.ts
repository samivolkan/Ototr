const cors=(origin:string)=>({"Access-Control-Allow-Origin":origin==="https://samivolkan.github.io"||/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)?origin:"https://samivolkan.github.io","Access-Control-Allow-Headers":"apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"});
const categories=["reviews","sales","complaints","finance","franchise","hr","legal","marketing","branch"];
Deno.serve(async req=>{
 const headers=cors(req.headers.get("origin")||"");
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Yöntem desteklenmiyor"},405);
 try{
  const raw=await req.text();if(raw.length>1500)return reply({error:"İstek çok büyük"},413);
  const b=JSON.parse(raw);
  if(!/^[0-9a-f]{64}$/.test(b.room||"")||!/^[0-9a-f]{64}$/.test(b.access||"")||!/^[0-9a-f-]{36}$/.test(b.requestId||"")||!categories.includes(b.source)||!["low","medium","high","urgent"].includes(b.priority)||!["intake","agent-step"].includes(b.phase)||!Number.isInteger(b.open)||b.open<0||b.open>10000||!Number.isInteger(b.step)||b.step<0||b.step>10)return reply({error:"Geçersiz sentetik veri"},400);
  const key=Deno.env.get("OPENAI_API_KEY"),url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!key||!url||!service)return reply({error:"YZ hizmeti yapılandırılmadı"},503);
  const reserve=await fetch(url+"/rest/v1/rpc/alt2_ai_reserve",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_room:b.room,p_access:b.access,p_request:b.requestId})});
  if(!reserve.ok||!await reserve.json())return reply({error:"Demo oda yetkisi veya günlük YZ kotası doğrulanamadı."},403);
  const model=Deno.env.get("OPENAI_MODEL")||"gpt-4.1-mini";
  const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model,store:false,max_output_tokens:500,instructions:"OTOTR sentetik görev yönetimi demo ajanısın. Yalnız verilen kategori, aşama, öncelik ve iş adedi biliniyor. Gerçek kayıt incelendiğini iddia etme. Türkçe 3 uygulanabilir kontrol/aksiyon, gerekli kanıt ve bağımsız insan onayı gereğini kısa yaz. Para, hukuk, müşteri veya personel hakkında kesin karar verme. Hiçbir dış işlem talep etme.",input:JSON.stringify({source:b.source,priority:b.priority,phase:b.phase,step:b.step,open:b.open})})});
  if(!response.ok)return reply({error:"YZ sağlayıcısı bu isteği tamamlayamadı."},502);
  const data=await response.json(),text=data.output?.flatMap((o:any)=>o.content||[]).filter((c:any)=>c.type==="output_text").map((c:any)=>c.text).join("\n")||"";
  if(!text.trim())return reply({error:"YZ yanıtı boş"},502);
  return reply({mode:"ai",model:data.model||model,text:text.slice(0,3000),responseId:data.id||null});
 }catch{return reply({error:"YZ hizmeti geçici olarak kullanılamıyor"},503);}
});
