import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
const source=await readFile(new URL('../supabase/functions/google-business-oauth/index.ts',import.meta.url),'utf8');
const syncCode=stripTypeScriptTypes(source.slice(source.indexOf('function reviewUpdateEpoch('),source.indexOf('const taskKinds =')));
const branch='branch-google-nilufer';
function alternativeFixture(pages) {
 const calls=[];class GoogleApiError extends Error{}
 const c=vm.createContext({URL,GoogleApiError,paginatedUrl:(base,token)=>base+(token?'&pageToken='+token:''),async googleJson(url,token,init){calls.push({url,init});return pages.shift();}});
 vm.runInContext(syncCode,c);return {calls,read:source=>c.alternativeReviewRead(source,'123','456','test-token',AbortSignal.timeout(1000))};
}
test('batch review retrieval is a paginated read including rating-only reviews',async()=>{
 const f=alternativeFixture([{locationReviews:[{name:'accounts/123/locations/456',review:{reviewId:'a',starRating:'FIVE'}}],nextPageToken:'next'},{locationReviews:[{name:'accounts/123/locations/456',review:{reviewId:'b',reviewReply:{comment:'preserve'}}}]}]);
 const r=await f.read('batch');assert.equal(r.reviews.length,2);assert.equal(r.reviews[1].reviewReply.comment,'preserve');
 assert.ok(f.calls.every(c=>c.url.endsWith('/locations:batchGetReviews')));assert.equal(JSON.parse(f.calls[0].init.body).ignoreRatingOnlyReviews,false);assert.equal(JSON.parse(f.calls[1].init.body).pageToken,'next');
});
test('alternative reads reject foreign location and repeated pagination tokens',async()=>{
 const wrong=alternativeFixture([{locationReviews:[{name:'accounts/123/locations/999',review:{reviewId:'x'}}]}]);await assert.rejects(wrong.read('batch'));
 const repeated=alternativeFixture([{nextPageToken:'same'},{nextPageToken:'same'}]);await assert.rejects(repeated.read('batch'));assert.equal(repeated.calls.length,2);
});
test('alpha diagnostic normalizes rating without altering reply',async()=>{
 const f=alternativeFixture([{totalSize:1,reviews:[{name:'locations/456/reviews/a',reviewId:'a',starRating:5,reviewReply:{comment:'preserve'}}]}]);
 const r=await f.read('alpha');assert.equal(r.totalReviewCount,1);assert.equal(r.reviews[0].starRating,'FIVE');assert.equal(r.reviews[0].reviewReply.comment,'preserve');assert.equal(f.calls[0].init.signal.aborted,false);assert.equal(f.calls[0].init.method,undefined);
});
test('alpha search is a scoped paginated GET and preserves existing replies',async()=>{
 const f=alternativeFixture([{nextPageToken:'next',reviews:[{name:'locations/456/reviews/a',reviewId:'a',starRating:5,reviewReply:{comment:'preserve'}}]},{reviews:[{name:'locations/456/reviews/b',reviewId:'b',starRating:4}]}]);
 const r=await f.read('alpha_search');assert.equal(r.reviews.length,2);assert.equal(r.reviews[0].reviewReply.comment,'preserve');
 const u=new URL(f.calls[0].url);assert.equal(u.pathname,'/v1alpha/locations:searchReviews');assert.equal(u.searchParams.get('account'),'accounts/123');assert.equal(u.searchParams.get('locationNames'),'locations/456');
 assert.ok(f.calls.every(c=>!c.init.method));
});
const row=(id,extra={})=>({reviewId:id,name:`accounts/123/locations/456/reviews/${id}`,createTime:'2026-12-18T12:00:00Z',...extra});
function fixture(pages){
 const calls=[];
 class GoogleApiError extends Error{constructor(message,status,code){super(message);Object.assign(this,{status,code});}}
 const c=vm.createContext({URL,AbortSignal,GoogleApiError,branches:{[branch]:{name:'Fixture',storeCode:'store',locationId:'456'}},
 paginatedUrl(base,token){const u=new URL(base);if(token)u.searchParams.set('pageToken',token);return u.href;},
 async googleJson(url){calls.push(url);if(url.includes('businessinformation'))return {name:'locations/456',storeCode:'store'};const u=new URL(url);const key=u.searchParams.get('orderBy')+':'+(u.searchParams.get('pageToken')||'');assert.ok(pages[key],key);return structuredClone(pages[key]);}});
 vm.runInContext(syncCode,c);
 return {calls,run:()=>c.syncReviews([branch],'fixture-token',AbortSignal.timeout(1000),{},{[branch]:{account_id:'123',location_id:'456',store_code:'store'}})};
}
test('inconsistent Google pages recover missing IDs once with an independent order and retain existing replies',async()=>{
 const f=fixture({'updateTime desc:':{totalReviewCount:3,reviews:[row('a',{reviewReply:{comment:'Existing'}}),row('b')],nextPageToken:'next'},'updateTime desc:next':{reviews:[row('b')]},'rating desc:':{totalReviewCount:3,reviews:[row('c'),row('a',{reviewReply:{comment:'Existing'}}),row('b')]}});
 const r=await f.run();assert.equal(r.errors.length,0);assert.equal(r.branches[0].reviews.length,3);assert.equal(r.branches[0].review_count_matches,true);
 assert.equal(r.branches[0].reviews.find(r=>r.reviewId==='a').reviewReply.comment,'Existing');
 assert.equal(f.calls.filter(u=>u.includes('/reviews?')).length,3);
});
test('unresolved Google count mismatch fails closed after one retry',async()=>{
 const f=fixture({'updateTime desc:':{totalReviewCount:3,reviews:[row('a'),row('b')]},'rating desc:':{totalReviewCount:3,reviews:[row('a'),row('b')]}});
 const r=await f.run();assert.equal(r.branches.length,0);assert.equal(r.errors[0].code,'INCOMPLETE_REVIEW_SET');assert.equal(f.calls.filter(u=>u.includes('/reviews?')).length,2);
});
test('complete Google data does not cause extra reads',async()=>{
 const f=fixture({'updateTime desc:':{totalReviewCount:1,reviews:[row('a')]}});
 const r=await f.run();assert.equal(r.branches[0].reviews.length,1);assert.equal(f.calls.filter(u=>u.includes('/reviews?')).length,1);
});
test('fallback never accepts a review from another location',async()=>{
 const f=fixture({'updateTime desc:':{totalReviewCount:2,reviews:[row('a')]},'rating desc:':{totalReviewCount:2,reviews:[row('a'),row('b',{name:'accounts/123/locations/999/reviews/b'})]}});
 const r=await f.run();assert.equal(r.branches.length,0);assert.equal(r.errors[0].code,'INVALID_GOOGLE_RESPONSE');
});
test('incremental count growth cannot keep the previous complete flag',async()=>{
 const app=await readFile(new URL('../assets/app-core.js',import.meta.url),'utf8');
 const fn=app.slice(app.indexOf('function googleApplyLiveBranch('),app.indexOf('async function syncLiveGoogleReviews('));
 const b={id:branch,reviewListComplete:true};
 const data={reviews:[{id:'a',googleReviewId:'a',branchId:branch,rating:5,isReplied:true,reviewDate:'2026-12-17T12:00:00Z'}]};
 const c=vm.createContext({googleReputationData:data,googleLiveLocationId:l=>l.name.split('/').at(-1),googleLiveLocationForBranch:()=>true,googleLiveReviewModel:r=>({id:r.reviewId,googleReviewId:r.reviewId,branchId:branch,rating:5,reviewDate:r.createTime}),googleRefreshBranchMonthlyTrend:()=>{}});
 vm.runInContext(fn,c);const result=c.googleApplyLiveBranch(b,{account_id:'123',location_id:'456',location:{name:'locations/456'},incremental:true,pagination_complete:false,totalReviewCount:3,reviews:[row('b')]});
 assert.equal(result.complete,false);assert.equal(b.reviewListComplete,false);assert.equal(data.reviews.length,2);assert.equal(data.reviews[0].isReplied,true);
});
