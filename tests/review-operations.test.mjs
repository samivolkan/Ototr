import test from 'node:test';
import assert from 'node:assert/strict';
import { operationsHealth, renderDailyReport } from '../ajan-ofisi/review-operations.mjs';
import { openReviewItems, reviewQueue } from '../ajan-ofisi/review-queue-model.mjs';
import { reviewActions } from '../ajan-ofisi/office-review-model.mjs';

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
