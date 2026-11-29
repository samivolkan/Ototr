import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchReport,normalizeMetrics} from '../supabase/functions/seo-chat-settings/reporting.mjs';
function mock({deny=false,duplicate=false,paginate=false}={}){
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});const u=new URL(url);const q=u.searchParams;
  if(deny)return Response.json({error:'secret details must never be exposed'},{status:403});
  let value;
  if(u.pathname.endsWith('/ad_account'))value={id:'adacct_test',name:'Test',currency_code:'USD',timezone:'Europe/Istanbul'};
  else if(u.pathname.endsWith('/campaigns'))value={data:[{id:'cmpn_test',name:'Test',status:'active',budget:{lifetime_spend_limit_micros:25000000}}],has_more:false};
  else{
   const row={campaign_id:'cmpn_test',impressions:100,clicks:5,spend:1.25,ctr:0.05,cpc:0.3,cpm:12.5,conversions:null};
   if(q.get('time_granularity')==='daily')row.readable_time=q.get('after')?'2026-11-28':'2026-11-29';
   value={data:duplicate&&row.readable_time?[row,row]:[row],has_more:paginate&&!!row.readable_time&&!q.get('after'),last_id:'cursor'};
  }return Response.json(value);
 };return {fetcher,calls};
}
test('reports use GET only, account currency, 30-day account dates, API cost metrics and complete pagination',async()=>{
 const m=mock({paginate:true});const report=await fetchReport('fake-key',m.fetcher,new Date('2026-11-29T20:00:00Z'));
 assert.equal(report.start,'2026-10-31');assert.equal(report.end,'2026-11-29');assert.equal(report.account.currency,'USD');assert.equal(report.daily.length,2);assert.equal(report.totals.cpc,0.3);assert.equal(report.totals.conversions,null);assert.equal(report.campaigns[0].budgetMicros,25000000);
 assert.ok(m.calls.every(c=>c.options.method==='GET'&&new URL(c.url).origin==='https://api.ads.openai.com'&&c.options.redirect==='error'));
 assert.ok(m.calls.some(c=>new URL(c.url).searchParams.get('after')==='cursor'));
});
test('rejects unauthorized upstream without echoing response body',async()=>{
 await assert.rejects(fetchReport('fake-key',mock({deny:true}).fetcher),{message:'ADS_ACCOUNT_403'});
});
test('duplicate daily results are rejected, null is distinct from zero, invalid values fail',async()=>{
 await assert.rejects(fetchReport('fake-key',mock({duplicate:true}).fetcher,new Date('2026-11-29T20:00:00Z')),{message:'ADS_DUPLICATE_ROW'});
 assert.equal(normalizeMetrics({spend:0}).spend,0);assert.equal(normalizeMetrics({spend:null}).spend,null);
 for(const spend of [-1,'',true,'no',Infinity])assert.throws(()=>normalizeMetrics({spend}));
});
