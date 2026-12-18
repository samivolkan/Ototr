import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {fixture,sample,actors,installOrg,orgCall} from './fixture.mjs';
import { seedDemoUnits } from './demo-units.mjs';
import {createHandler} from '../../supabase/functions/isler-api/handler.mjs';
import { seedTaskTestRoster } from './task-user-roster.mjs';
import {setupHrFixture,hrFixtureRequest,hrTestPasswords} from './hr-directory-fixture.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const erpFlow=process.argv.includes('--erp-flow');
const hrAccounts=process.argv.includes('--hr-accounts');
if(hrAccounts)Object.assign(actors,{hq:'10000000-0000-0000-0000-000000000007',hr:'10000000-0000-0000-0000-000000000008',hqworker:'10000000-0000-0000-0000-000000000009'});
if(erpFlow)actors.reviewer='10000000-0000-0000-0000-000000000006';
const {db,call,workspace}=await fixture();
if(erpFlow){
 await db.query("update public.app_users set role='BRANCH_MANAGER',full_name='Bağımsız Onaylayıcı' where id=$1",[actors.reviewer]);
 await db.query("insert into app_private.kokpit_roles(user_id,role) values($1,'yonetici') on conflict(user_id) do update set role=excluded.role",[actors.reviewer]);
 for(const name of ['20261124002206_task2_assignment_acceptance.sql','20261124003416_task2_semantic_assignment_revision.sql','20261124003803_task2_delivery_review.sql'])await db.exec(await fs.readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
}
if (process.env.TASK_ALL_USERS === '1' || process.argv.includes('--all-users')) await seedTaskTestRoster(db, actors);
await installOrg(db);
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216003931_task2_profile_photos_and_command_budget.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216003944_task2_workspace_client_identity.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql',import.meta.url),'utf8'));
await seedDemoUnits(db);
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216014248_task2_roles_and_assignment_integrity.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216014305_task2_private_visibility_and_preferences.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216014713_task2_pending_account_assignment_guard.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216020019_task2_preserve_filtered_history_on_write.sql',import.meta.url),'utf8'));
if(erpFlow)await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261217025016_task2_workspace_controlled_closure.sql',import.meta.url),'utf8'));
if(hrAccounts)await setupHrFixture(db,actors);
if(erpFlow||hrAccounts)await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261218204703_task2_transferred_person_history.sql',import.meta.url),'utf8'));
await call('worker','POST','isler',null,{...sample(),due:new Date().toISOString().slice(0,10),title:'Yerel kontrol işi'});
const port=Number(process.argv.find(a=>a.startsWith('--port='))?.split('=')[1] || process.env.TASK_TEST_PORT || 43824),origin='http://127.0.0.1:'+port;
const actorFor=token=>{const raw=token.replace(/^Bearer\s+/,'');if(actors[raw])return raw;try{const sub=JSON.parse(Buffer.from(raw.split('.')[1],'base64url').toString()).sub;return Object.entries(actors).find(([,id])=>id===sub)?.[0]||''}catch{return ''}};
const handler=createHandler({origins:[origin],authenticate:async token=>Boolean(actorFor(token)),
  rpc:async(token,args)=>{try{const actor=actorFor(token);return {data:args.resource==='workspace'?await workspace(actor,args.method,args.payload):await call(actor,args.method,args.resource,args.task_id,args.payload)}}catch(error){return {error}}}});
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin);
    if(hrAccounts&&url.pathname==='/gm-ik2/account-endpoint.mjs'){
      res.setHeader('Content-Type','text/javascript');res.end(`export const project='${origin}';export const apikey='local-public';`);return;
    }
    if(hrAccounts&&url.pathname==='/saha-satis/erp-access.js'){
      res.setHeader('Content-Type','text/javascript');res.end(`window.OTOTRGetERPAuthSession=async()=>JSON.parse(localStorage.getItem('ototr-dealer-supabase-session-v1')||'null');document.documentElement.classList.remove('ototr-access-locked');`);return;
    }
    if(hrAccounts&&url.pathname==='/functions/v1/hr-account-management'&&req.method==='POST'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);res.setHeader('Content-Type','application/json');
      try{const value=await hrFixtureRequest(db,actors,actorFor(req.headers.authorization||''),JSON.parse(Buffer.concat(chunks).toString()));res.end(JSON.stringify(value));}
      catch(error){res.statusCode=error.code==='42501'?403:error.code==='40001'?409:400;res.end(JSON.stringify({error:error.message}));}return;
    }
    if(url.pathname==='/task-merkezi-v2/js/runtime-config.js'){
      res.setHeader('Content-Type','text/javascript');res.end(`window.OTOTR_SUPABASE_CONFIG={url:'${origin}',publishableKey:'local-public',islerApi:'${origin}/api'};`);return;
    }
    if (url.pathname === '/rest/v1/branches' && req.method === 'GET') {
      const actor = actorFor(req.headers.authorization || '');
      const current = actor === 'other'
        ? { id: '20000000-0000-0000-0000-000000000002', name: 'Test Ankara Şubesi' }
        : { id: '20000000-0000-0000-0000-000000000001', name: 'Test Bursa Şubesi' };
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(actor && actor !== 'inactive' ? [current] : []));
      return;
    }
    if(url.pathname.startsWith('/auth/v1/')){
      const actor=(req.headers.authorization||'').slice(7);
      if(url.pathname.endsWith('/logout')){res.writeHead(204);res.end();return}
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      let body={};try{body=JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{}
      const name=url.pathname.endsWith('/token')?String(body.email||body.refresh_token||'').split('@')[0]:actorFor(actor);
      if(!actors[name] || (url.pathname.endsWith('/token')&&body.password!==(hrTestPasswords.get(name)||'local-test-only'))){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'invalid_grant',error_description:'Invalid login credentials'}));return}
      const user={id:actors[name],email:name+'@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(url.pathname.endsWith('/user')?user:{access_token:name,refresh_token:name,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user}));return;
    }
    if (url.pathname === '/functions/v1/task-command-plan' && req.method === 'POST') {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'AI_UNAVAILABLE', error: 'Isolated test fixture has no model credentials.' })); return;
    }
    if (url.pathname === '/rest/v1/rpc/task2_profile_photo' && req.method === 'POST') {
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const { p_action, p_data } = JSON.parse(Buffer.concat(chunks).toString());
      res.setHeader('Content-Type', 'application/json');
      try {
        const value = await db.transaction(async (tx) => {
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [actors[actorFor(req.headers.authorization || '')] || '']);
          await tx.exec('set local role authenticated');
          return (await tx.query('select public.task2_profile_photo($1,$2) as data', [p_action, p_data])).rows[0].data;
        });
        res.end(JSON.stringify(value));
      } catch (error) { res.statusCode = error.code === '42501' ? 403 : 400; res.end(JSON.stringify({ code: error.code, message: error.message })); }
      return;
    }
    if(['/rest/v1/rpc/task2_org_action','/rest/v1/rpc/task2_org_config'].includes(url.pathname) && req.method==='POST'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const {p_action,p_data}=JSON.parse(Buffer.concat(chunks).toString());
      res.setHeader('Content-Type','application/json');
      try {res.end(JSON.stringify(await orgCall(db,actorFor(req.headers.authorization||''),p_action,p_data,'authenticated',url.pathname.endsWith('_config'))));}
      catch(error){res.statusCode=error.code==='42501'?403:400;res.end(JSON.stringify({code:error.code,message:error.message}));}
      return;
    }
    const flowRpcs={
      '/rest/v1/rpc/get_task2_assignment_receipt':{sql:'select public.get_task2_assignment_receipt($1) as data',params:b=>[b.p_task_id]},
      '/rest/v1/rpc/accept_task2_assignment':{sql:'select public.accept_task2_assignment($1,$2,$3) as data',params:b=>[b.p_task_id,b.p_revision,b.p_request_id]},
      '/rest/v1/rpc/task2_delivery_action':{sql:'select public.task2_delivery_action($1,$2,$3,$4,$5,$6) as data',params:b=>[b.p_task_id,b.p_action||'read',b.p_revision||null,b.p_version??null,b.p_request_id||null,b.p_payload||{}]},
    };
    if(erpFlow&&flowRpcs[url.pathname]&&req.method==='POST'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString());
      res.setHeader('Content-Type','application/json');
      try{
        const value=await db.transaction(async tx=>{
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actorFor(req.headers.authorization||'')]||'']);
          await tx.exec('set local role authenticated');const rpc=flowRpcs[url.pathname];return (await tx.query(rpc.sql,rpc.params(body))).rows[0].data;
        });res.end(JSON.stringify(value));
      }catch(error){res.statusCode=error.code==='42501'?403:error.code==='40001'?409:400;res.end(JSON.stringify({code:error.code,message:error.message}));}
      return;
    }
    if(url.pathname==='/rest/v1/rpc/task2_agent_intake' && req.method==='POST'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const {p_action,p_data}=JSON.parse(Buffer.concat(chunks).toString());
      res.setHeader('Content-Type','application/json');
      try{
        const result=await db.transaction(async tx=>{
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actorFor(req.headers.authorization||'')]||'']);
          await tx.exec('set local role authenticated');
          return (await tx.query('select public.task2_agent_intake($1,$2) as data',[p_action,p_data??{}])).rows[0].data;
        });
        res.end(JSON.stringify(result));
      }catch(error){res.statusCode=error.code==='42501'?403:400;res.end(JSON.stringify({code:error.code,message:error.message}));}
      return;
    }
    if(url.pathname.startsWith('/api/')){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const response=await handler(new Request(url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}));
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    let relative=decodeURIComponent(url.pathname).replace(/^\/+/, '');if(!relative||relative.endsWith('/'))relative+='index.html';
    const target=path.resolve(root,relative);
    if(!target.startsWith(root)){res.writeHead(403);res.end();return}
    const data=await fs.readFile(target);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.webmanifest':'application/manifest+json'})[path.extname(target)]||'application/octet-stream');res.end(data);
  }catch{res.writeHead(404);res.end('Not found')}
});
server.listen(port,'127.0.0.1',()=>console.log(origin+'/isler/ (isolated local test database)'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.close();process.exit()}));
