import test from 'node:test';
import assert from 'node:assert/strict';
import { operationsHealth, renderDailyReport } from '../ajan-ofisi/review-operations.mjs';
import { openReviewItems, reviewQueue } from '../ajan-ofisi/review-queue-model.mjs';
import { reviewActions, reviewDecision } from '../ajan-ofisi/office-review-model.mjs';

test('closed work is excluded from both queues and a conflict blocks any release from the edit panel', () => {
  const common = { kind:'reply',branch_id:'branch-google-nilufer' };
  const conflict = { ...common,id:'a',status:'publish_failed',approved_at:'checked',approved_by:'actor',review_snapshot:{reply_conflict:true} };
  const rows = [conflict,{...common,id:'b',status:'reply_preserved'},{...common,id:'c',status:'published'}];
  assert.deepEqual(openReviewItems(rows),[conflict]);
  assert.deepEqual(reviewQueue(rows).map(x=>x.recordId),['a']);
  assert.deepEqual(reviewActions(conflict),{editable:false,publish:false,verify:true});
});

test('management summary shows stale health and keeps partial history distinct', () => {
  assert.equal(operationsHealth({enabled:true,status:'succeeded',last_success_at:'2026-12-07T20:00:00Z'},'2026-12-07T20:16:00Z'),'Son çalışma gecikti');
  const output = renderDailyReport({
    local_date:'2026-12-07',
    snapshot:{verified:3,coverage_since:'2026-12-07T02:00:00Z',actions:{verification_attempt:2}},
    generated_at:'2026-12-07T21:15:00Z',
  });
  assert.match(output,/3<\/strong> doğrulanmış yayın/);
  assert.match(output,/kuyruk geçmişi kısmi/);
  assert.match(output,/Google doğrulama denemesi · 2/);
});

test('review decision matrix routes every external failure without authorizing an unsafe publish', () => {
 const base={status:'approval_pending',draft_source:'openai',review_snapshot:{rating:'5',ai_analysis:{requires_human_review:false,generation_id:'g1'}}};
 assert.deepEqual(reviewDecision(base).action,'safe_publish_after_server_checks');
 assert.equal(reviewDecision({...base,review_snapshot:{...base.review_snapshot,legal_hold:true}}).route,'management');
 assert.equal(reviewDecision({...base,status:'publish_unknown'}).action,'verify_live_without_publish');
 assert.equal(reviewDecision({...base,review_snapshot:{...base.review_snapshot,google_reply_state:'PENDING'}}).action,'follow_moderation_backoff');
 assert.equal(reviewDecision({...base,status:'draft_failed',last_error:'provider_503'}).action,'retry_draft_bounded');
 assert.equal(reviewDecision({...base,status:'draft_failed',last_error:'Kalıcı yetkilendirme hatası'}).action,'inspect_draft_failure');
 assert.equal(reviewDecision(base,{liveAvailable:false}).action,'retry_live_read_bounded');
 assert.equal(reviewDecision(base,{aiAvailable:false}).action,'retry_ai_bounded');
 assert.equal(reviewDecision({...base,review_snapshot:{...base.review_snapshot,rating:'3'}}).route,'management');
 assert.equal(reviewDecision({...base,review_snapshot:{...base.review_snapshot,reply_conflict:true,current_reply:'Mevcut yanıt'}}).action,'preserve_existing_reply');
});
