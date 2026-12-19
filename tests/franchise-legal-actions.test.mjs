import test from 'node:test';
import assert from 'node:assert/strict';
import {legalReviewActions} from '../gm-franchise/legal-review-actions.mjs';

test('lawyer and dealer approvals are distinct',()=>{
  assert.equal(legalReviewActions('lawyer')[1][0],'accepted');
  assert.equal(legalReviewActions('dealer')[1][0],'commercial_accepted');
  assert.deepEqual(legalReviewActions('manager').map(a=>a[0]),['suggested','manager_accepted','changes']);
  assert.deepEqual(legalReviewActions('viewer'),[]);
  assert.deepEqual(legalReviewActions('unknown'),[]);
});
