import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const review=await readFile(new URL('../supabase/migrations/20261224000200_coordinator_reviews_live_comment_reports.sql',import.meta.url),'utf8');
const owner=await readFile(new URL('../supabase/migrations/20261224000300_reporter_executive_decision_owner.sql',import.meta.url),'utf8');
test('COO review distinguishes human, failure, unknown and stale source cases',()=>{
 for(const token of ['human_count>0','failed_count>0','unknown_count>0','when stale','24 hours'])assert.ok(review.includes(token),token);
});
test('COO rule review cannot publish or automatically resolve an unknown response',()=>{
 assert.match(review,/human_publish_authority',false/);
 assert.match(review,/otomatik yeniden yayın kapalı/i);
 assert.match(review,/decision_question/);
});
test('delegated review is audited and carries a rule version',()=>{
 assert.match(review,/delegated_coordinator_review/);
 assert.match(review,/COO-REV-1/);
 assert.match(review,/explicit_user_request/);
});
test('executive decision owner assignment fails closed unless exactly one active CEO exists',()=>{
 assert.match(owner,/ceo_count<>1/);
 assert.match(owner,/role='CEO'/);
 assert.match(owner,/version=version\+1/);
});
