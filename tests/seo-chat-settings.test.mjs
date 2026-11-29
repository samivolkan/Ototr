import {decryptCredential} from '../supabase/functions/seo-chat-settings/reporting.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../supabase/functions/seo-chat-settings/handler.mjs';
function fixture(user='owner',fail=false){
 let record=null,calls=[];
 const db={rpc:async()=>({data:{active:true}}),auth:{getUser:async()=>({data:{user:user?{id:user}:null},error:!user})},from(table){
  let operation='select';const query={select(fields){calls.push(fields);return query;},eq(){return query;},maybeSingle:async()=>({data:table==='google_business_connections'?{connected_by:'owner'}:record?{updated_at:record.updated_at}:null}),upsert:async(value)=>{if(!fail)record=value;return {error:fail}},delete(){operation='delete';return query},then(resolve){if(operation==='delete')record=null;resolve({data:null})}};return query;
 }};
 const handle=createHandler(db,n=>n==='GOOGLE_TOKEN_ENCRYPTION_KEY'?btoa('x'.repeat(32)):'',async()=>null);
 const call=async(body,token='session')=>{const r=await handle(new Request('https://example.test',{method:'POST',headers:token?{Authorization:'Bearer '+token}:{},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()}};
 return {call,record:()=>record,calls};
}
test('unauthenticated and non-owner cannot save or read status',async()=>{
 for(const action of ['status','save','delete','sync']){
  assert.equal((await fixture().call({action},'')).status,401);
  assert.equal((await fixture(null).call({action})).status,401);
  assert.equal((await fixture('other').call({action})).status,403);
 }
});
test('save encrypts with random IV and never returns key or ciphertext; status and delete work',async()=>{
 const f=fixture(),secret='sk-'+ 'test_value_'.repeat(5);
 assert.equal((await f.call({action:'status'})).body.configured,false);
 const result=await f.call({action:'save',apiKey:secret});
 assert.equal(result.status,200);assert.equal(result.body.configured,true);assert.equal(result.body.reportingConnected,false);
 assert.ok(!JSON.stringify(result).includes(secret));assert.ok(!f.record().encrypted_value.includes(secret));
 assert.equal(await decryptCredential(f.record().encrypted_value,btoa('x'.repeat(32))),secret);
 const first=f.record().encrypted_value;await f.call({action:'save',apiKey:secret});assert.notEqual(f.record().encrypted_value,first);
 assert.deepEqual(f.calls.filter(x=>x!=='connected_by'),['updated_at','updated_at','updated_at']);
 assert.equal((await f.call({action:'delete'})).body.configured,false);
});
test('invalid and oversized inputs do not write; database failure is sanitized',async()=>{
 const f=fixture();for(const apiKey of ['', 'not-a-key', 'sk-'+ 'a'.repeat(5000)])assert.equal((await f.call({action:'save',apiKey})).status,400);
 assert.equal(f.record(),null);
 assert.equal((await f.call({action:'unknown'})).status,400);
 assert.deepEqual((await fixture('owner',true).call({action:'save',apiKey:'sk-'+ 'a'.repeat(32)})).body,{error:'SETTINGS_SERVICE_ERROR'});
});
