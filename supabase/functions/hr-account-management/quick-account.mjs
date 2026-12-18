const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const errorResponse=error=>({status:error?.code==='42501'?403:error?.code==='40001'||error?.code==='23505'?409:['22023','22P02'].includes(error?.code)?400:503,
 body:{error:['42501','40001','22023'].includes(error?.code)?error.message:'Hesap açılışı tamamlanamadı. Aynı formdan yeniden kontrol edin.'}});
export async function provisionQuickAccount({db,actorAuth,payload,attempt=crypto.randomUUID()}){
 if(!payload||!uuid.test(payload.request_id||'')||typeof payload.password!=='string'||payload.password.length<12||payload.password.length>64||!payload.password.trim())return {status:400,body:{error:'Geçerli istek ve 12–64 karakterlik ilk şifre gerekli.'}};
 const call=(operation,data)=>db.rpc('hr_quick_account_operation',{actor_auth:actorAuth,operation,payload:data});
 const prepared=await call('prepare',{request_id:payload.request_id,attempt,name:payload.name,email:payload.email,role:payload.role,branch:payload.branch});
 if(prepared.error)return errorResponse(prepared.error);
 const p=prepared.data;if(p.state==='saved')return {status:200,body:{...p,password_applied:false,email_sent:false}};
 const key={request_id:p.request_id,attempt};let authId=p.auth_id,created=false;
 if(!authId){
  let result;
  try{result=await db.auth.admin.createUser({email:p.email,password:payload.password,email_confirm:true,
   app_metadata:{ototr_hr_quick_request:p.request_id,ototr_hr_employee:p.id},user_metadata:{full_name:p.name}});}catch{result={error:{code:'transport'}};}
  if(result.error||!result.data?.user?.id){
   const recovered=await call('recover',key);authId=recovered.data?.auth_id;
   if(!authId){await call('fail',key);return {status:result.error?.code==='weak_password'?400:502,body:{error:result.error?.code==='weak_password'?'İlk şifre sağlayıcının koşullarını karşılamadı. Daha güçlü bir şifre seçin.':'Giriş hesabı açılamadı. Aynı formdan yeniden deneyin; e-posta daveti gönderilmedi.'}};}
  }else{authId=result.data.user.id;created=true;}
 }
 const finished=await call('finish',{...key,auth_id:authId});
 if(finished.error){
  const recovered=await call('recover',key);
  if(recovered.data?.state!=='saved')return errorResponse(finished.error);
  return {status:200,body:{...recovered.data,password_applied:created,email_sent:false}};
 }
 return {status:200,body:{...finished.data,password_applied:created,email_sent:false}};
}
