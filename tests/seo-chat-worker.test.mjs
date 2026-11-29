import test from 'node:test';
import assert from 'node:assert/strict';
import {runWorker} from '../supabase/functions/seo-chat-settings/worker.mjs';
async function fixture({enabled=true,key=true,fail=false,skip=false}={}){
 const token='test-worker-token';const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const updates=[];let loads=0;
 const db={from(table){const q={select(){return q;},eq(){return q;},single:async()=>({data:{worker_enabled:enabled,worker_token_digest:digest}}),maybeSingle:async()=>({data:key?{updated_at:'2026-11-29'}:null}),update(v){updates.push(v);return q;},then(resolve){resolve({data:null});}};return q;}};
 const load=async()=>{loads++;return {lastAttemptAt:skip?'2000-01-01':new Date().toISOString(),lastSuccessAt:new Date().toISOString(),lastError:fail?'ADS_ACCOUNT_403':null,payload:{privateReport:true}};};
 const call=(action='worker',credential=token)=>runWorker(new Request('https://example.test',{method:'POST',headers:{'x-chat-worker':credential},body:JSON.stringify({action})}),db,()=>'',load);
 return {call,updates,loads:()=>loads};
}
test('worker rejects invalid credentials and never authorizes settings actions',async()=>{
 const f=await fixture();assert.equal((await f.call('worker','wrong')).status,401);
 for(const action of ['save','delete','status','sync'])assert.equal((await f.call(action)).status,403);
 assert.equal(f.loads(),0);assert.equal(f.updates.length,0);
});
test('scheduled sync records success without returning reports or secrets',async()=>{
 const f=await fixture();assert.deepEqual(await f.call(),{status:200,body:{status:'success'}});assert.equal(f.loads(),1);assert.equal(f.updates.at(-1).last_worker_status,'success');assert.ok(f.updates.at(-1).last_worker_success_at);
});
test('disabled, missing key, lock skip and upstream failure are distinct',async()=>{
 for(const [config,status,http] of [[{enabled:false},'disabled',200],[{key:false},'no_key',200],[{skip:true},'skipped',200],[{fail:true},'failed',502]]){
 const f=await fixture(config),result=await f.call();assert.equal(result.body.status,status);assert.equal(result.status,http);assert.ok(!f.updates.some(x=>x.last_worker_success_at));
 }
});
