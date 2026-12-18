import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';import {stripTypeScriptTypes} from 'node:module';
const source=(await fs.readFile(new URL('../../supabase/functions/hr-account-management/index.ts',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'');
function endpoint(){
 const calls=[];let handler;
 const db={auth:{getUser:async token=>token==='valid'?{data:{user:{id:'verified-auth-id'}}}:{data:{user:null},error:{}},admin:{updateUserById:async(...args)=>{calls.push(['password',...args]);return {};},inviteUserByEmail:async(...args)=>{calls.push(['email',...args]);return {data:{user:{id:'invited-id'}}};}}},rpc:async(name,args)=>{calls.push([name,args]);return {data:args.operation==='invite'?{email:'worker@example.invalid',event:'event-id'}:{state:'saved'}};}};
 vm.runInNewContext(stripTypeScriptTypes(source),{Request,Response,Deno:{env:{get:key=>({HR_ACCOUNT_ORIGIN:'https://erp.test',SUPABASE_URL:'https://supabase.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-service',SUPABASE_ANON_KEY:'test-anon'})[key]},serve:fn=>handler=fn},createClient:()=>db,provisionQuickAccount:async args=>{calls.push(['quick',args.actorAuth]);return {status:200,body:{state:'saved',email_sent:false}};}});
 const request=(body,token='valid',origin='https://erp.test')=>handler(new Request('https://supabase.invalid/functions/v1/hr-account-management',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}));
 return {calls,request};
}
test('HR edge authenticates and checks origin before quick account provisioning',async()=>{
 const f=endpoint();for(const [token,origin,status] of [['','https://erp.test',401],['invalid','https://erp.test',401],['valid','https://foreign.test',403]])assert.equal((await f.request({action:'quick_create'},token,origin)).status,status);assert.deepEqual(f.calls,[]);
});
test('quick provisioning uses verified actor identity and does not call email delivery',async()=>{
 const f=endpoint();const r=await f.request({action:'quick_create',actor_auth:'forged',payload:{}});assert.equal(r.status,200);assert.deepEqual(f.calls,[['quick','verified-auth-id']]);assert.equal((await r.json()).email_sent,false);
});
test('staff-only creation observes reservations while optional invitation preserves the existing mail path',async()=>{
 const f=endpoint();assert.equal((await f.request({action:'create',payload:{name:'Personel'}})).status,200);assert.equal(f.calls[0][0],'hr_quick_account_operation');assert.equal(f.calls[0][1].operation,'legacy_create');
 f.calls.length=0;assert.equal((await f.request({action:'invite',payload:{id:'target'}})).status,200);assert.equal(f.calls[0][0],'hr_account_operation');assert.equal(f.calls[1][0],'email');assert.equal(f.calls[2][1].operation,'finish_delivery');
});
