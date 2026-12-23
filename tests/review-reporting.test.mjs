import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
const src = stripTypeScriptTypes(await readFile(new URL('../supabase/functions/_shared/review-reporting.ts',import.meta.url),'utf8')).replace('export async function','async function');
const capture = runInNewContext(src+'; captureReviewReporting');
const branch = () => ({branch_id:'branch-google-nilufer',account_id:'123',location_id:'13476693615171033693',
  pagination_complete:true,incremental:false,totalReviewCount:1,
  reviews:[{reviewId:'abc',createTime:'2026-12-23T12:00:00Z',starRating:'FIVE',reviewReply:{comment:'Yanıt'}}]});
test('only reporting fields are persisted for a complete Nilüfer read',async()=>{
  let call; await capture({rpc:async(name,args)=>{call={name,args};return {}}},branch());
  assert.equal(call.name,'capture_nilufer_review_reporting');
  assert.equal(JSON.stringify(call.args.p_rows),JSON.stringify([{id:'abc',date:'2026-12-23T12:00:00Z',rating:5,replied:true}]));
});
test('partial, incremental and failed writes preserve the previous snapshot',async()=>{
  for(const change of [{pagination_complete:false},{incremental:true},{totalReviewCount:2}]){
    let writes=0; await assert.rejects(capture({rpc:async()=>{writes++;return {}}},{...branch(),...change})); assert.equal(writes,0);
  }
  await assert.rejects(capture({rpc:async()=>({error:{}})},branch()));
});
test('other branches are untouched',async()=>{
  let writes=0; await capture({rpc:async()=>{writes++}},{branch_id:'other'}); assert.equal(writes,0);
});
