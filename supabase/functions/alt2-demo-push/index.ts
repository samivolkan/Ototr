import webpush from "npm:web-push@3.6.7";

const url=Deno.env.get("SUPABASE_URL")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const hex=/^[0-9a-f]{64}$/,actorPattern=/^demo-[a-z0-9-]{1,80}$/;
function validSubscription(s:any){
 try{
  const endpoint=new URL(s.endpoint),host=endpoint.hostname;
  const allowed=host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||host==="web.push.apple.com"||host.endsWith(".push.apple.com")||host.endsWith(".notify.windows.com");
  return endpoint.protocol==="https:"&&!endpoint.username&&!endpoint.password&&!endpoint.port&&allowed&&s.endpoint.length<=2048&&/^[A-Za-z0-9_-]{80,100}$/.test(s.keys?.p256dh)&&/^[A-Za-z0-9_-]{20,30}$/.test(s.keys?.auth);
 }catch{return false;}
}
async function sql(name:string,body:Record<string,unknown>){
 const response=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify(body)});
 if(!response.ok)throw new Error("Database operation failed");
 return response.json();
}
let keyPromise:Promise<any>|undefined;
function keys(){return keyPromise??=(async()=>{const pair=webpush.generateVAPIDKeys();return sql("alt2_push_keys",{p_public:pair.publicKey,p_private:pair.privateKey});})();}
async function flush(room:string,access:string){
 const rows=await sql("alt2_push_claim",{p_room:room,p_access:access});if(!rows)return null;
 if(!rows.length)return [];
 const vapid=await keys();
 return Promise.all(rows.map(async(row:any)=>{
  let result="failed";
  if(validSubscription(row.subscription)){
   try{
    const payload=JSON.stringify({title:"OTOTR Görev Takip",body:row.kind==="test"?"Alt 2 telefon bildirimi test edildi.":"Size yeni bir görev atandı. Görevlerim bölümünü açın.",tag:row.eventId,actor:row.actor,kind:row.kind});
    await webpush.sendNotification(row.subscription,payload,{TTL:3600,urgency:"normal",timeout:8000,vapidDetails:{subject:"https://samivolkan.github.io/Ototr/",publicKey:vapid.publicKey,privateKey:vapid.privateKey}});result="sent";
   }catch(e:any){if([404,410].includes(e?.statusCode))result="gone";}
  }else result="gone";
  await sql("alt2_push_result",{p_id:row.id,p_result:result});
  return {eventId:row.eventId,result};
 }));
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const cors={"Access-Control-Allow-Origin":origin==="https://samivolkan.github.io"||/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)?origin:"https://samivolkan.github.io","Access-Control-Allow-Headers":"apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
 const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const raw=await req.text();if(raw.length>1500000)return reply({error:"Request too large"},413);
  const body=JSON.parse(raw),{room,access,action,actor,subscription}=body;
  if(!hex.test(room||"")||!hex.test(access||""))return reply({error:"Invalid room"},403);
  const proof={p_room:room,p_access:access};
  if(action==="write"){
   const result=await sql("alt2_push_write",{...proof,p_expected_version:body.version,p_ciphertext:body.ciphertext,p_events:Array.isArray(body.events)?body.events.slice(0,50):[]});
   if(result.found&&!result.conflict){try{await flush(room,access);}catch{/* persisted outbox will retry */}}
   return reply(result);
  }
  if(action==="flush"){const result=await flush(room,access);return result===null?reply({error:"Room unavailable"},403):reply({accepted:result.filter((x:any)=>x.result==="sent").length});}
  const roomCheck=await sql("alt2_push_room_status",proof);if(!roomCheck)return reply({error:"Room unavailable"},403);
  if(action==="keys"){const pair=await keys();return reply({publicKey:pair.publicKey});}
  if(!actorPattern.test(actor||"")||!validSubscription(subscription))return reply({error:"Invalid subscription"},400);
  if(action==="register"||action==="remove"){
   const ok=await sql("alt2_push_register",{...proof,p_actor:actor,p_endpoint:subscription.endpoint,p_subscription:subscription,p_remove:action==="remove"});return reply({ok},ok?200:409);
  }
  if(action==="test"){
   const id=crypto.randomUUID(),ok=await sql("alt2_push_test",{...proof,p_actor:actor,p_endpoint:subscription.endpoint,p_event:id});
   if(!ok)return reply({error:"Test unavailable; wait or enable notifications"},409);
   const result=await flush(room,access),receipt=result?.find((x:any)=>x.eventId===id);
   return reply({accepted:receipt?.result==="sent",provider:receipt?.result||"pending"});
  }
  return reply({error:"Unknown action"},400);
 }catch{return reply({error:"Demo notification service unavailable"},503);}
});
