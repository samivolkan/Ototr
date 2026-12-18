import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../assets/google-review-ai.js',import.meta.url),'utf8');
const functions=source.slice(source.indexOf('  function effectiveReview'),source.indexOf('  async function refreshWorkflow'));
const branch={id:'branch-one',googleBusinessLocationId:'123',googleBusinessAccountId:'new-account'};
const review={id:'ui-one',googleReviewId:'api-one',branchId:branch.id,reviewReplyUrl:'https://business.google.com/n/123/reviews/maps-one'};
const observation={branch_id:branch.id,location_id:'123',maps_review_id:'maps-one',observed_reply:'Existing reply',publication_evidence_at:'2026-12-18T22:00:00Z'};
function fixture(rows=[observation],items=[]){const c=vm.createContext({URL,workflow:{observations:rows,items}});vm.runInContext(functions,c);return c;}
test('confirmed owner publication overlays stale API review without mutating it',()=>{const c=fixture();const r=c.effectiveReview(review,branch);assert.equal(r.isReplied,true);assert.equal(r.replyText,observation.observed_reply);assert.equal(review.isReplied,undefined);});
test('newer remote Google reply is always preserved',()=>{const r={...review,isReplied:true,replyText:'Newer Google reply'};assert.equal(fixture().effectiveReview(r,branch),r);});
test('no publication proof, wrong branch/location or ambiguous source cannot close review',()=>{for(const rows of [[{...observation,publication_evidence_at:null}],[{...observation,branch_id:'other'}],[{...observation,location_id:'456'}],[observation,observation]])assert.equal(fixture(rows).effectiveReview(review,branch),review);});
test('host, exact Maps id and location are required; no author matching',()=>{for(const link of ['https://evil.test/n/123/reviews/maps-one','https://business.google.com/n/456/reviews/maps-one','https://business.google.com/n/123/reviews/maps-one-extra']){const r={...review,reviewReplyUrl:link};assert.equal(fixture().effectiveReview(r,branch),r);}});
test('existing account is used only for the exact scoped work item',()=>{const item={kind:'reply',branch_id:branch.id,location_id:'123',review_id:'api-one',account_id:'stored-account'};assert.equal(fixture([],[item]).identityFor(review,branch).account_id,'stored-account');for(const patch of [{branch_id:'other'},{location_id:'456'},{review_id:'other'}])assert.equal(fixture([],[{...item,...patch}]).identityFor(review,branch).account_id,'new-account');});
test('server reconciliation never publishes, requires worker auth and exact remote reply',()=>{const s=readFileSync(new URL('../supabase/functions/google-business-oauth/index.ts',import.meta.url),'utf8');const c=s.slice(s.indexOf("if (body.action === 'reconcile_source_replies')"),s.indexOf("if(body.action==='automation_probe')"));assert.match(c,/await verifyWorker/);assert.match(c,/observedApiMatch/);assert.match(c,/sameGoogleReply/);assert.match(c,/reviewReplyState !== 'APPROVED'/);assert.match(c,/eq\('version',item.version\)/);assert.match(c,/!item.attempt_id/);assert.doesNotMatch(c,/publishReply|method:\s*['"]PUT|prepareDraft/);});
