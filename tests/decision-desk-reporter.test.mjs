import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reportActionAllowed,reportPayload} from '../ajan-ofisi/decision-desk-reporter.mjs';

test('returned live reports can be reviewed again but cannot skip review into management',()=>{
  const report={period:'live',id:'report-1',version:3,status:'revision_requested',reviewed_at:null};
  assert.equal(reportActionAllowed(report,'review',false),true);
  assert.equal(reportActionAllowed(report,'present',true),false);
  assert.equal(reportActionAllowed(report,'return',true),false);
  const ready={...report,status:'coordinator_pending',reviewed_at:'2026-12-02T10:00:00Z',version:4};
  assert.equal(reportActionAllowed(ready,'present',false),true);
  assert.equal(reportActionAllowed(ready,'return',false),true);
  const pending={...ready,status:'decision_pending'};
  assert.equal(reportActionAllowed(pending,'decide',false),false);
  assert.equal(reportActionAllowed(pending,'decide',true),true);
});

test('review and revision use the selected report version and only the fields allowed by the existing RPC',()=>{
  const report={id:'report-1',version:3};
  assert.deepEqual(reportPayload(report,'return',{note:' Bu sürümü düzeltin. ',version:900}),{id:'report-1',version:3,note:'Bu sürümü düzeltin.'});
  assert.deepEqual(reportPayload({...report,version:4},'review',{analysis:'Canlı ölçümler incelendi.',directions:'Rapor takipte.'}),{
    id:'report-1',version:4,analysis:'Canlı ölçümler incelendi.',directions:'Rapor takipte.',question:''
  });
});
