import test from 'node:test';
import assert from 'node:assert/strict';
import {PROPERTY,findProperty,findRows,runMcp,testPeriod} from './mcp.mjs';
test('extracts only the OTOTR property from MCP text content',()=>{
  assert.equal(findProperty({content:[{text:JSON.stringify({siteEntry:[{siteUrl:'sc-domain:other.test'},{siteUrl:PROPERTY,permissionLevel:'siteOwner'}]})}]}).permissionLevel,'siteOwner');
  assert.equal(findProperty({siteUrl:'sc-domain:other.test'}),null);
});
test('reads structured or text JSON rows',()=>{
  assert.equal(findRows({content:[{text:'{"rows":[{"keys":["page"],"clicks":2}]}'}]})[0].clicks,2);
});
test('MCP pilot limits its query and handles RPC failures',async()=>{
  const calls=[];
  const fetcher=async(url,opt)=>{
    const body=JSON.parse(opt.body);calls.push(body);
    assert.equal(opt.headers.Authorization,'Bearer test-token');
    const result=body.method==='initialize'?{serverInfo:{name:'test'}}:
      body.params.name==='sites_list'?{structuredContent:{siteEntry:[{siteUrl:PROPERTY,permissionLevel:'siteOwner'}]}}:
      {structuredContent:{rows:[{keys:['https://ototr.com/'],clicks:1,impressions:2}]}};
    return Response.json({jsonrpc:'2.0',id:body.id,result});
  };
  const result=await runMcp('test-token',fetcher);
  assert.equal(calls.length,3);assert.equal(calls[2].params.arguments.rowLimit,5);
  assert.equal(calls[2].params.arguments.siteUrl,PROPERTY);
  assert.equal(result.rows[0].clicks,1);assert.equal(result.permission,'siteOwner');
  await assert.rejects(runMcp('test-token',async()=>new Response('',{status:401})),/MCP_HTTP_401/);
});
test('uses a settled seven-day period',()=>{
  assert.deepEqual(testPeriod(Date.parse('2026-12-24T00:00:00Z')),{startDate:'2026-12-14',endDate:'2026-12-20'});
});
