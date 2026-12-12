import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../ajan-ofisi/review-specialist.js',import.meta.url),'utf8');
const element=()=>({children:[],dataset:{},replaceChildren(...nodes){this.children=nodes;},append(...nodes){this.children.push(...nodes);},addEventListener(){}}); const profile=element();
const document={querySelector:()=>profile,createElement:element};
const branch_id='branch-google-nilufer';
const item=(id,status,other={})=>({id,review_id:'review-'+id,kind:'reply',branch_id,status,updated_at:'2026-12-02T00:00:00Z',review_snapshot:{rating:5},...other});

function office(pages, now=Date.parse('2026-12-02T03:00:00Z')) {
  const calls=[];
  const context=vm.createContext({
    document, Intl, URLSearchParams, AbortSignal,
    Date: class extends Date { static now(){return now;} },
    window:{OTOTRGetERPAuthSession:async()=>({access_token:'fixture'})},
    fetch:async (_url,options)=>{
      const body=JSON.parse(options.body);
      calls.push(body);
      return {ok:true,json:async()=>pages.shift()};
    },
  });
  vm.runInContext(source.split('metrics(null);let attempts=')[0],context);
  return {context,calls};
}

test('Bursa queue uses the same records for counters, filters and Google review links',async()=>{
  const ready='2026-12-02T01:00:00Z';
  const ai={rating:5,ai_analysis:{generation_id:'fixture',requires_human_review:false},comment:'Private content not projected'};
  const waiting=item('one','approval_pending',{draft_source:'openai',draft_ready_at:ready,auto_send_after:'2026-12-02T04:00:00Z',review_snapshot:ai});
  const manual=item('two','approval_pending',{draft_source:'openai',draft_ready_at:ready,auto_send_after:'2026-12-02T03:00:00Z',review_snapshot:{...ai,manual_replacement:true}});
  const due=item('three','approval_pending',{...manual,id:'three',review_id:'review-three',review_snapshot:ai});
  const pending=item('four','publish_unknown',{review_snapshot:{rating:5,google_reply_accepted:true,google_reply_state:'PENDING'}});
  const other=item('other','published',{branch_id:'another-branch'});
  const {context,calls}=office([{items:[waiting,manual,other],next_offset:100},{items:[due,pending,waiting],next_offset:null}]);

  const {summary,queue}=await context.loadQueue();
  assert.equal(summary.waiting,1);
  assert.equal(summary.human,1);
  assert.equal(summary.due,1);
  assert.equal(summary.unknown,1);
  assert.equal(summary.published,0);
  assert.equal(queue.length,4);
  assert.equal(queue.find(row=>row.category==='unknown').review_id,'review-four');
  assert.ok(!JSON.stringify(queue).includes('Private content'));
  const row=context.reviewQueueRow(queue.find(row=>row.category==='unknown'));
  assert.equal(row.children[3].children[0].href,'../?page=google-reviews&review=review-four#google-reviews');
  assert.deepEqual(calls.map(({action,branch_id,offset})=>[action,branch_id,offset]),[
    ['workflow_list',branch_id,0],['workflow_list',branch_id,100],
  ]);
});


test('case ownership separates coordinator decisions from automatic verification',async()=>{
  const records=[
    item('conflict','publish_unknown',{review_snapshot:{rating:5,reply_conflict:true,current_reply:'Mevcut yanıt'}}),
    item('verify','publish_unknown'),
    item('management','publish_unknown'),
    item('moderation','publish_unknown'),
    item('retry','draft_failed'),
  ];
  const cases=[
    {work_item_id:'conflict',state:'coordinator',reason:'conflict',revision:2},
    {work_item_id:'management',state:'management',reason:'verify',revision:3},
    {work_item_id:'moderation',state:'coordinator',reason:'moderation',revision:1},
    {work_item_id:'retry',state:'automatic',reason:'draft_retry',revision:1},
  ];
  const {context}=office([{items:records,next_offset:null}]);
  const {queue,summary}=await context.loadQueue({cases,can_coordinate:true},null,()=>({verify:true}));
  assert.equal(summary.human,2);
  assert.equal(summary.unknown,1);
  assert.equal(summary.management,1);
  assert.equal(summary.preparing,1);
  const byId=Object.fromEntries(queue.map(row=>[row.id,row]));
  assert.equal(byId.conflict.canEscalate,true);
  assert.equal(byId.conflict.canPreserve,true);
  assert.equal(byId.conflict.entry.revision,2);
  assert.equal(byId.verify.canEscalate,false);
  assert.equal(byId.verify.canVerify,true);
  assert.equal(byId.management.owner,'Üst yönetim');
  assert.equal(byId.management.canEscalate,false);
  assert.equal(byId.moderation.owner,'Koordinatör kuyruğu');
});
