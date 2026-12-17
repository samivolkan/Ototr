import test from 'node:test';import assert from 'node:assert/strict';
import {erpTaskView,assertErpIntent,assertErpClientTransitions} from '../../isler/gr8r/src/features/erp-task-view.mjs';
const task={status:'todo'},receipt={accepted:false},delivery={is_owner:true,is_manager:false,is_producer:false,current:false,state:'not_submitted',source_revision:'a'.repeat(32),version:0};
const view=(t=task,r=receipt,d=delivery,options={})=>erpTaskView(t,r,d,{fresh:true,writer:true,...options});
test('ERP assignee accepts before work and delivers against an acknowledged receipt',()=>{
 assert.deepEqual(view().actions,['accept']);assert.deepEqual(view({status:'progress'},{accepted:true}).actions,['submit']);
 assert.deepEqual(view({status:'progress'},{accepted:false}).actions,['accept']);
 assert.deepEqual(view({status:'review'},{accepted:true},{...delivery,current:true,state:'submitted',is_producer:true}).actions,[]);
});
test('independent review, requested correction and manager closure remain distinct',()=>{
 const d={...delivery,current:true,is_owner:false,is_manager:true,state:'submitted'};
 assert.deepEqual(view({status:'review'},receipt,d).actions,['approve','reject']);
 assert.deepEqual(view({status:'review'},receipt,{...d,is_producer:true}).actions,[]);
 assert.deepEqual(view({status:'review'},receipt,{...d,state:'reviewed'}).actions,['close']);
 assert.equal(view({status:'progress'},{accepted:true},{...delivery,current:true,state:'rejected'}).stage,'correction');
 assert.deepEqual(view({status:'done'},receipt,{...d,state:'closed'}).actions,[]);
});
test('viewer, pending read, busy, offline and archived views cannot expose an enabled task write',()=>{
 assert.deepEqual(view(task,receipt,delivery,{writer:false}).actions,[]);
 assert.deepEqual(view(task,receipt,delivery,{fresh:false}).actions,['refresh']);
 assert.equal(view(task,receipt,delivery,{busy:true}).disabled,true);
 assert.equal(view(task,receipt,delivery,{offline:true}).disabled,true);
 assert.deepEqual(view({...task,archived:true}).actions,[]);
});
test('managed agent workflows cannot bypass their own protocol through ordinary ERP delivery',()=>{
 for(const status of ['todo','progress','review']){
  const result=view({status,workflowMeta:{managed:true}},{accepted:true},{...delivery,is_manager:true,current:true,state:'submitted'});
  assert.equal(result.managed,true);assert.deepEqual(result.actions,[]);
 }
});
test('stale review source returns to acceptance and never reuses approval intent',()=>{
 assert.deepEqual(view({status:'review'},receipt,delivery).actions,['accept']);
 assert.doesNotThrow(()=>assertErpIntent({revision:delivery.source_revision,version:'0'},delivery));
 assert.throws(()=>assertErpIntent({revision:'b'.repeat(32),version:'0'},delivery),/değişti/);
 assert.throws(()=>assertErpIntent({revision:delivery.source_revision,version:'1'},delivery),/değişti/);
});

test('ordinary edits and archived history survive; new or bulk raw closure cannot impersonate server review',()=>{
 assert.doesNotThrow(()=>assertErpClientTransitions([{id:'one',status:'progress'}],[{id:'one',status:'progress',title:'Updated'}]));
 assert.doesNotThrow(()=>assertErpClientTransitions([{id:'old',status:'done'}],[{id:'old',status:'done',archived:true}]));
 assert.throws(()=>assertErpClientTransitions([{id:'one',status:'progress'}],[{id:'one',status:'done'}]),/Kapanış/);
 assert.throws(()=>assertErpClientTransitions([],[{id:'new',status:'done'}]),/Kapanış/);
});
