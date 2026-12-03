import test from 'node:test';import assert from 'node:assert/strict';
import {reviewReasons,reviewActions,savePayload,reviewComment} from '../ajan-ofisi/office-review-model.mjs';
const item={id:'test',version:4,branch_id:'branch',account_id:'1',location_id:'2',review_id:'r',kind:'reply',status:'approval_pending',draft_source:'manual',reply_text:'Kayıtlı cevap',review_snapshot:{rating:3}};
test('failed draft shows only its recorded error and can be saved without publishing',()=>{
 const failed={...item,status:'draft_failed',reply_text:'',last_error:'Taslak servisi yanıt vermedi.'};
 assert.deepEqual(reviewReasons(failed),[failed.last_error]);
 assert.deepEqual(reviewActions(failed),{editable:true,publish:false,verify:false});
 assert.deepEqual(reviewReasons({...failed,last_error:null}),[]);
});
test('review display keeps the original text and omits the appended translation',()=>{
 assert.equal(reviewComment('Çok memnun kaldım.\n\n(Translated by Google)\nVery happy.'),'Çok memnun kaldım.');
 assert.equal(reviewComment('Great service.'),'Great service.');
});
test('review decisions show source-backed reasons and preserve version identity',()=>{assert.match(reviewReasons(item).join(' '),/elle düzenlenmiş/);assert.match(reviewReasons(item).join(' '),/4–5/);assert.equal(savePayload(item,' Yeni metin ').expected_version,4);assert.equal(savePayload(item,' Yeni metin ').reply_text,'Yeni metin');assert.equal(reviewActions(item).publish,true);});
test('legal hold, rejection, conflict, and uncertain publish never allow approval',()=>{for(const flag of ['legal_hold','rejection','reply_conflict'])assert.equal(reviewActions({...item,review_snapshot:{[flag]:true}}).publish,false);for(const status of ['publishing','publish_unknown']){const a=reviewActions({...item,status});assert.equal(a.publish,false);assert.equal(a.verify,true);assert.equal(a.editable,false);}assert.equal(reviewActions({...item,status:'publish_failed',approved_at:'2026-11-29'}).publish,false);});
