import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {webcrypto} from 'node:crypto';
const src=stripTypeScriptTypes((await readFile(new URL('../supabase/functions/_shared/review-automation.ts',import.meta.url),'utf8')).replace(/^export /gm,''));
const context=vm.createContext({crypto:webcrypto,TextEncoder,Date,Set});vm.runInContext(src,context);
const token='a'.repeat(64),digest=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');

test('routing only sees current snapshots when branch automation is enabled',async()=>{
 const options={
  reviews:[{reviewId:'current',comment:'Rapor hatası',starRating:'FIVE'},{reviewId:'stale',comment:'Yeni',starRating:'FIVE'}],
  queue:[{id:'current',review_id:'current',review_snapshot:{comment:'Rapor hatası',rating:5}},{id:'stale',review_id:'stale',review_snapshot:{comment:'Eski',rating:5}}]
 };
 const f=fixture(options),routed=[];f.deps.route=async (item,user)=>{assert.equal(user.id,'owner');routed.push(item.id)};
 await context.runAutomation(f.db,token,f.deps);
 assert.deepEqual(routed,['current']);
 const off=fixture({...options,autoEnabled:false});off.deps.route=async()=>assert.fail('disabled routing');
 await context.runAutomation(off.db,token,off.deps);
});
function fixture(options={}) {
 const state={branch_id:options.branchId||'branch-google-nilufer',enabled:true,token_digest:digest,...options.state};
 const writes=[],published=[],prepared=[];let claimed=false;
 const rows=options.reviews||[{reviewId:'safe'},{reviewId:'risk'},{reviewId:'done',reviewReply:{comment:'Existing'}}];
 const queue=options.queue||[{id:'safe',review_id:'safe'},{id:'risk',review_id:'risk'},{id:'done',review_id:'done'}];
 const db={rpc:async()=>{if(claimed||options.locked)return {data:[]};claimed=true;return {data:[state]};},from(table){let values=null;const query={select(){return this},eq(){return this},order(){return this},limit(){return this},maybeSingle(){return this},insert(v){values=v;return this},update(v){values=v;return this},then(resolve){if(values)writes.push({table,values});return Promise.resolve({data:values|| (table==='google_review_automation'?state:table==='google_review_branch_reply_settings'?{auto_reply_enabled:options.autoEnabled!==false}:queue),error:null}).then(resolve)}};return query;}};
 const deps={connection:async()=>({connection:{},user:{id:'owner'}}),lifecycle:async()=>{if(options.paused)throw new Error('paused')},sync:async()=>options.sync||({branches:[{branch_id:options.branchId||'branch-google-nilufer',pagination_complete:true,reviews:rows}]}),find:async(r)=>options.items?.[r.reviewId] ?? (options.existing?{status:'draft_failed'}:null),prepare:async(u,c,r,b,t,replacement)=>{prepared.push(replacement ? replacement.id+':'+r.reviewId : r.reviewId);return {item:{status:'approval_pending'}}},safe:async(item)=>{if(item.id==='risk')throw Object.assign(new Error('human'),{status:409})},publish:async(u,item)=>{published.push(item.id);return {item:{status:'published'}}}};
 return {state,db,deps,writes,published,prepared};
}
test('worker rejects missing, forged and disabled credentials before doing any work',async()=>{
 for(const t of ['', 'b'.repeat(64)]){const f=fixture();await assert.rejects(context.runAutomation(f.db,t,f.deps));assert.equal(f.writes.length,0)}
 const f=fixture({state:{enabled:false}});await assert.rejects(context.runAutomation(f.db,token,f.deps));
});
test('AI delegation requires a live lease',async()=>{
 const f=fixture();await assert.rejects(context.verifyWorker(f.db,token,true));
 f.state.lease_id='lease';f.state.lease_until=new Date(Date.now()+60000).toISOString();await context.verifyWorker(f.db,token,true);
});
test('read-only worker probe authenticates before Google access and never writes',async()=>{
 const f=fixture();let reads=0;
 const read=async()=>{reads++;return {branches:[{branch_id:'branch-google-nilufer',totalReviewCount:2,pagination_complete:true,review_count_matches:true,reviews:[{reviewId:'private-id',comment:'private text',createTime:'2026-12-18T10:00:00Z'},{createTime:'2026-12-17T10:00:00Z',reviewReply:{comment:'existing reply'}}]}]}};
 await assert.rejects(context.probeAutomation(f.db,'',read));assert.equal(reads,0);
 const result=await context.probeAutomation(f.db,token,read);
 assert.equal(result.branches[0].received,2);assert.equal(result.branches[0].unanswered,1);
 assert.equal(result.branches[0].newest_created_at,'2026-12-18T10:00:00Z');
 assert.equal(f.writes.length,0);assert.equal(f.published.length,0);
 assert.doesNotMatch(JSON.stringify(result),/private-id|private text|existing reply/);
});
test('closed-browser worker prepares unanswered only and publishes only eligible safe output',async()=>{
 const f=fixture();const r=await context.runAutomation(f.db,token,f.deps);
 assert.deepEqual(f.prepared,['safe','risk']);assert.deepEqual(f.published,['safe']);assert.equal(r.status,'succeeded');assert.equal(r.published,1);
 assert.equal(f.writes.at(-1).values.lease_id,null);
});
test('concurrent or not-due invocation does not generate or send',async()=>{
 const f=fixture({locked:true});const r=await context.runAutomation(f.db,token,f.deps);assert.equal(r.skipped,true);assert.equal(f.writes.length,0);
});
test('paused branch and partial Google reads fail closed',async()=>{
 for(const opts of [{paused:true},{sync:{branches:[{branch_id:'branch-google-nilufer',pagination_complete:false,reviews:[]}]}},{sync:{branches:[],errors:[{error:'Google auth failed'}]}}]){
 const f=fixture(opts);const r=await context.runAutomation(f.db,token,f.deps);assert.equal(r.status,'failed');assert.equal(f.prepared.length,0);assert.equal(f.published.length,0);
 }
});
test('existing failed work does not trigger unbounded paid regeneration',async()=>{
 const f=fixture({existing:true,queue:[]});await context.runAutomation(f.db,token,f.deps);assert.equal(f.prepared.length,0);
});
test('AI batch is bounded to two and does not touch replied reviews',async()=>{
 const f=fixture({reviews:[1,2,3,4].map(n=>({reviewId:String(n)})),queue:[]});await context.runAutomation(f.db,token,f.deps);assert.equal(f.prepared.length,2);
});

test('edited reviews regenerate only ERP AI replies that still match Google',async()=>{
 const review={reviewId:'edited',comment:'Updated',starRating:'FIVE',createTime:'2026-01-01',updateTime:'2026-01-02',reviewReply:{comment:'Existing'}};
 const item={id:'work',status:'published',draft_source:'openai',reply_text:'Existing',review_snapshot:{comment:'Before',rating:5}};
 for(const [source,expected] of [[item,['work:edited']],[{...item,draft_source:'manual'},[]],[{...item,reply_text:'Another reply'},[]],[{...item,review_snapshot:{comment:'Updated',rating:5}},[]]]){
  const f=fixture({reviews:[review],items:{edited:source},queue:[]});
  await context.runAutomation(f.db,token,f.deps);
  assert.deepEqual(f.prepared,expected);
 }
});
test('an edited draft only replaces the same Google reply for the same comment version',async()=>{
 const row={reviewId:'edited',starRating:'FIVE',comment:'Updated',reviewReply:{comment:'Existing'}};
 const item={id:'work',review_id:'edited',expected_reply:'Existing',review_snapshot:{edited_review:true,comment:'Updated',rating:5}};
 for(const [review,expected] of [[row,['work']],[{...row,comment:'Changed again'},[]],[{...row,reviewReply:{comment:'Other'}},[]],[{...row,reviewReply:null},[]]]){
  const f=fixture({reviews:[review],items:{edited:item},queue:[item]});
  await context.runAutomation(f.db,token,f.deps);
  assert.deepEqual(f.published,expected);
 }
});

test('disabled branch still syncs but does not generate or publish',async()=>{
 const f=fixture({autoEnabled:false});const r=await context.runAutomation(f.db,token,f.deps);
 assert.equal(r.status,'succeeded');assert.equal(r.reviewed,3);
 assert.deepEqual(f.prepared,[]);assert.deepEqual(f.published,[]);
});
test('custom branch uses its own lease and settings',async()=>{
 const branch='branch-custom-example123';const f=fixture({branchId:branch,autoEnabled:false});
 const r=await context.runAutomation(f.db,token,f.deps,branch);
 assert.equal(r.status,'succeeded');assert.equal(r.published,0);
 assert.equal(f.writes.find(w=>w.table==='google_review_automation_runs').values.branch_id,branch);
});
