import test from 'node:test';import assert from 'node:assert/strict';import {activeHandoffs,financeHandoffs,reviewHandoffs,reviewTeamHandoffs,reviewHandoffHistory,desks,routePath,routes} from '../ajan-ofisi/office-handoff-model.mjs';
const base={id:'r1',kind:'reply',branch_id:'branch-google-nilufer',status:'approval_pending',draft_source:'manual',review_snapshot:{rating:5}};
test('live review approvals only; published and automatic waiting do not become human transfers',()=>{assert.equal(reviewHandoffs([base]).length,1);assert.equal(reviewHandoffs([{...base,status:'published'}]).length,0);assert.equal(reviewHandoffs([{...base,draft_source:'openai',review_snapshot:{rating:5,ai_analysis:{requires_human_review:false,generation_id:'g'}}}]).length,0);});
test('a live coordinator case creates a review-agent to coordinator transfer',()=>{const row={...base,status:'publish_unknown',review_ops:{state:'coordinator',reason:'moderation'}};const [handoff]=reviewHandoffs([row]);assert.equal(handoff.from,'REV');assert.equal(handoff.to,'COO');assert.match(handoff.state,/Google yanıtı farklı/);});
test('counts are not edges; completed finance records are excluded',()=>{assert.throws(()=>financeHandoffs({finance_pending:2}));const s={checked_at:new Date().toISOString(),finance_items:[{id:'f1',franchise_case_id:'case',status:'pending'},{id:'f2',franchise_case_id:'case',status:'processed'}]};assert.equal(financeHandoffs(s).length,1);});
test('expired, invalid, simulated and duplicate transfers cannot draw extra arrows',()=>{const r=reviewHandoffs([base])[0];assert.equal(activeHandoffs({a:{status:'verified',checked:100,rows:[r,r,{...r,id:'x',to:'UNKNOWN'},{...r,id:'d',demo:true}]}},101).length,1);assert.equal(activeHandoffs({a:{status:'verified',checked:100,rows:[r]}},90101).length,0);assert.equal(activeHandoffs({a:{status:'unavailable',checked:100,rows:[r]}},101).length,0);});
test('all office desks share geometry and routing, without inventing work',()=>{for(const a of Object.keys(desks))for(const b of Object.keys(desks))if(a!==b)assert.match(routePath(a,b),/^M /);const r=reviewHandoffs([base])[0];assert.equal(routes([r,{...r,id:'r2'}]).length,1);assert.equal(routes([]).length,0);});

test('approved routes cover all eleven teams and reverse to the original start',()=>{for(const id of Object.keys(desks).filter(id=>!['COO','LEGAL'].includes(id))){const forward=routePath(id,'COO'),reverse=routePath('COO',id);const start=forward.match(/^M\s*(\d+) (\d+)/).slice(1).join(' ');assert.ok(reverse.endsWith(start),id);assert.equal((forward.match(/[CQL]/g)||[]).length,(reverse.match(/[CQL]/g)||[]).length);}});

test('only accepted live integrations contribute to the queue and counters',()=>{const r=reviewHandoffs([base])[0];const rows=activeHandoffs({reviews:{status:'verified',checked:100,rows:[r]},reporter:{status:'verified',checked:100,rows:[{...r,id:'report:1',source:'reporter',from:'GUARD'}]},franchise:{status:'verified',checked:100,rows:[{...r,id:'finance:1',source:'franchise',from:'FRA',to:'FIN'}]}},101);assert.deepEqual(rows.map(r=>r.id),[r.id]);assert.equal(activeHandoffs({reviews:{status:'unavailable',checked:100,rows:[r]}},101).length,0);});


test('pilot history uses matching source events and current coordinator receipt', () => {
 const [item] = reviewHandoffs([{
   ...base, version: 3, reply_text: 'Taslak',
   created_at: '2026-12-08T08:00:00Z', updated_at: '2026-12-08T10:00:00Z',
   review_snapshot: { ...base.review_snapshot, coordinator_receipt: {
     version: 3, received_by: 'user', received_at: '2026-12-08T10:00:00Z',
   } },
 }]);
 const now = Date.parse('2026-12-08T12:00:00Z');
 const operation = {work_item_id: item.recordId, state: 'management', opened_at: '2026-12-08T09:00:00Z', last_attempt_at: '2026-12-09T09:00:00Z'};
 const history = reviewHandoffHistory(item, operation, now);
 assert.equal(history.role, 'Genel Yönetim');
 assert.match(history.decision, /Yönetim kararı/);
 assert.equal(history.openedAt, operation.opened_at);
 assert.deepEqual(history.events.map(event => event.label), [
   'Yorum iş kaydı oluşturuldu', 'Operasyon dosyası açıldı',
   'İş kaydı son güncellendi', 'Koordinatör alındısı kaydedildi',
 ]);
 const unmatched = reviewHandoffHistory(item, {...operation, work_item_id: 'another-item'}, now);
 assert.equal(unmatched.role, 'Koordinatör kuyruğu');
 assert.equal(unmatched.openedAt, null);
});


test('open review tasks reach the responsible teams with source links', () => {
 const identity = {branch_id:'branch-google-nilufer',connection_id:'main',location_id:'1',review_id:'g1'};
 const rows = [
   {...identity,id:'reply',kind:'reply',status:'approval_pending'},
   {...identity,id:'case',kind:'complaint',status:'open'},
   {...identity,id:'branch',kind:'branch',status:'open',note:'Teknik inceleme · Şikâyet case · İncele'},
   {...identity,id:'legal',kind:'legal',status:'open',review_snapshot:{legal_hold:true}},
   {...identity,id:'closed',kind:'complaint',review_id:'g2',status:'done'},
 ];
 const projected = reviewTeamHandoffs(rows);
 assert.deepEqual(projected.map(({from,to})=>[from,to]), [['REV','COM'],['COM','OPS'],['REV','LEGAL']]);
 assert.ok(projected.every(row=>row.reviewRecordId==='reply'));
 assert.equal(projected[1].complaintRecordId,'case');
 assert.equal(activeHandoffs({reviews:{status:'verified',checked:100,rows:projected}},101).length,3);
});


test('legal desk retains unlinked cases and uses explicit documents and source reply holds', () => {
 const identity={branch_id:'branch-google-nilufer',connection_id:'main',location_id:'1'};
 const rows=reviewTeamHandoffs([
   {...identity,id:'l1',review_id:'g1',kind:'legal',status:'open',note:'Eksik belge: Teslim tutanağı'},
   {...identity,id:'r1',review_id:'g1',kind:'reply',status:'approval_pending',review_snapshot:{legal_hold:true}},
   {...identity,id:'l2',review_id:'g2',kind:'legal',status:'open',note:'Genel inceleme notu'},
   {...identity,id:'r3',review_id:'g3',kind:'reply',status:'approval_pending',review_snapshot:{legal_hold:true}},
 ]);
 assert.equal(rows.length,3);
 assert.deepEqual(rows[0].documents,{known:true,missing:['Teslim tutanağı']});
 assert.equal(rows[0].publicationHold,true);
 assert.equal(rows[1].publicationHold,null);
 assert.equal(rows[1].documents.known,false);
 assert.equal(rows[2].id,'review-hold:r3');
});


test('approved legal evidence requests appear in the destination teams without reopening complaints', () => {
 const identity={branch_id:'branch-google-nilufer',connection_id:'main',location_id:'1',review_id:'g1'};
 const rows=reviewTeamHandoffs([
   {...identity,id:'l1',kind:'legal',status:'open',review_snapshot:{office_legal_followups:{COM:'Kapanış gerekçesi',REV:'Yayın izi',FIN:'Geçersiz hedef'}}},
   {...identity,id:'c1',kind:'complaint',status:'done'},
   {...identity,id:'b1',kind:'branch',status:'open',review_snapshot:{office_legal_case_id:'l1'}},
 ]);
 assert.deepEqual(rows.map(row=>[row.from,row.to]),[['REV','LEGAL'],['LEGAL','OPS'],['LEGAL','COM'],['LEGAL','REV']]);
 assert.ok(rows.slice(1).every(row=>row.legalRecordId==='l1'));
 assert.equal(rows[2].detail,'Kapanış gerekçesi');
});
