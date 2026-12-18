import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
const source=readFileSync(new URL('../supabase/functions/google-business-oauth/index.ts',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function observedApiMatch'),source.indexOf('async function trackSourceObservations'));
const ctx=vm.createContext({URL,Date}); vm.runInContext(stripTypeScriptTypes(code),ctx);
const row={branch_id:'branch-google-nilufer',location_id:'123',maps_review_id:'Maps-one',check_count:0,history:[]};
const branch={branch_id:row.branch_id,location_id:'123',reviews:[{reviewId:'AbFv-one',reviewReplyUrl:'https://www.google.com/maps/?reviewid=Maps-one',reviewReply:{comment:'Preserve me'}}]};
test('only an exact Google source link can resolve Maps identity; no fuzzy author matching',()=>{
 assert.equal(ctx.observedApiMatch(row,[branch]),'AbFv-one');
 for(const url of ['https://evil.invalid/?reviewid=Maps-one','https://www.google.com/maps/?reviewid=Maps-one-extra','http://www.google.com/maps/?reviewid=Maps-one','']) {
  assert.equal(ctx.observedApiMatch(row,[{...branch,reviews:[{...branch.reviews[0],reviewReplyUrl:url}]}]),null);
 }
 assert.equal(ctx.observedApiMatch(row,[{...branch,location_id:'other'}]),null);
 assert.equal(ctx.observedApiMatch(row,[{...branch,branch_id:'other'}]),null);
 assert.equal(ctx.observedApiMatch(row,[{...branch,reviews:[branch.reviews[0],{...branch.reviews[0],reviewId:'other'}]}]),null);
});
test('four six-hour checks have a terminal technical owner, never a publish operation',()=>{
 let current=row;const now=new Date('2026-12-18T21:00:00Z');
 for(let i=1;i<=4;i++) {
  current={...current,...ctx.observationCheckPatch(current,{errors:[{code:'INCOMPLETE_REVIEW_SET'}]},now)};
  assert.equal(current.check_count,i); assert.equal(current.api_review_id,null);
  assert.equal(current.state,i===4?'technical_review':'awaiting_api');
  assert.equal(current.next_check_at,i===4?null:'2026-12-19T03:00:00.000Z');
 }
 assert.equal(current.history.length,4);
 assert.match(current.last_result,/Google işletme\/API destek/);
 assert.equal('reply_text' in current,false);
});
test('a verified identity link preserves remote reply and never creates a reply task',()=>{
 const before=JSON.stringify(branch);
 const patch=ctx.observationCheckPatch(row,{branches:[branch]},new Date('2026-12-18T21:00:00Z'));
 assert.equal(patch.state,'api_linked'); assert.equal(patch.api_review_id,'AbFv-one'); assert.equal(patch.next_check_at,null);
 assert.equal(JSON.stringify(branch),before); assert.equal('published_at' in patch,false);
});
test('observation storage is private, unique and distinct from actionable workflow',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261218210000_review_source_observations.sql',import.meta.url),'utf8');
 assert.match(sql,/enable row level security/); assert.match(sql,/revoke all.*anon, authenticated/);
 assert.match(sql,/unique \(connection_id, branch_id, location_id, maps_review_id\)/);
 const ui=readFileSync(new URL('../assets/google-review-management-bridge.js',import.meta.url),'utf8');
 const panel=ui.slice(ui.indexOf('function renderSourceObservations'),ui.indexOf("const controls=document.createElement"));
 assert.match(panel,/textContent=row.comment/); assert.doesNotMatch(panel,/innerHTML|publish_reply|prepare_draft/);
});

test('Google owner UI links require a verified timestamp and the exact branch location',()=>{
 const ui=readFileSync(new URL('../assets/google-review-management-bridge.js',import.meta.url),'utf8');
 const code=ui.slice(ui.indexOf('function safeGoogleReplyLink'),ui.indexOf('function renderSourceObservations'));
 const c=vm.createContext({URL,Date});vm.runInContext(code,c);
 const r={location_id:'123',reply_access_checked_at:'2026-12-18T21:30:00Z',google_reply_url:'https://www.google.com/local/business/123/customers/reviews/reply?p=observed'};
 assert.equal(c.safeGoogleReplyLink(r),r.google_reply_url);
 for(const bad of [{reply_access_checked_at:null},{location_id:'999'},{google_reply_url:r.google_reply_url.replace('www.google.com','evil.invalid')},{google_reply_url:r.google_reply_url+'#fake'},{google_reply_url:'javascript:alert(1)'}])assert.equal(c.safeGoogleReplyLink({...r,...bad}),null);
});

test('Business Profile exact reply link resolves only the expected location',()=>{
 const b={...branch,reviews:[{reviewId:'AbFv-one',reviewReplyUrl:'https://business.google.com/n/123/reviews/Maps-one'}]};
 assert.equal(ctx.observedApiMatch(row,[b]),'AbFv-one');
 b.reviews[0].reviewReplyUrl='https://business.google.com/n/456/reviews/Maps-one';
 assert.equal(ctx.observedApiMatch(row,[b]),null);
});
