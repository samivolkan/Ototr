import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {fixture,sample,actors,installOrg,orgCall} from './fixture.mjs';
import { seedDemoUnits } from './demo-units.mjs';
import { demoPage, demoRoleScript, seedHierarchy, seedAgentWorkload } from './hierarchy-demo.mjs';
import { seedBranchSlaDemo, slaDemoPeople } from './branch-sla-demo.mjs';
import { departmentPeople, departmentMemberGroups, departmentRosterPage, seedDepartmentRoster } from './department-roster-demo.mjs';
import { installSourceFixtures } from './source-fixture.mjs';
import { seedSourceParityDemo } from './source-parity-demo.mjs';
import {createHandler} from '../../supabase/functions/isler-api/handler.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const {db,call,workspace}=await fixture();
await installOrg(db);
await db.exec(await fs.readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql',import.meta.url),'utf8'));
const hierarchyDemo=process.argv.includes('--hierarchy');
const demoBuild=process.env.TASK2_DEMO_BUILD;
const branchSla=process.argv.includes('--branch-sla');
const departmentRoster=process.argv.includes('--department-roster');
const sourceParity=process.argv.includes('--source-parity');
if(hierarchyDemo) {
  await seedHierarchy(db);
  if (process.argv.includes('--agent-workload')) await seedAgentWorkload(db);
  if (branchSla || sourceParity) await installSourceFixtures(db);
  if (branchSla) await seedBranchSlaDemo(db);
  if (departmentRoster) await seedDepartmentRoster(db);
  if (sourceParity) await seedSourceParityDemo(db);
} else await seedDemoUnits(db);
await call('worker','POST','isler',null,{...sample(),due:new Date().toISOString().slice(0,10),title:'Yerel kontrol işi'});
const port=Number(process.env.TASK2_DEMO_PORT ?? (hierarchyDemo?43825:43824)),origin='http://127.0.0.1:'+port;
const actorFor=token=>{const raw=token.replace(/^Bearer\s+/,'');if(actors[raw])return raw;try{const sub=JSON.parse(Buffer.from(raw.split('.')[1],'base64url').toString()).sub;return Object.entries(actors).find(([,id])=>id===sub)?.[0]||''}catch{return ''}};
const handler=createHandler({origins:[origin],authenticate:async token=>Boolean(actorFor(token)),
  rpc:async(token,args)=>{try{const actor=actorFor(token);return {data:args.resource==='workspace'?await workspace(actor,args.method,args.payload):await call(actor,args.method,args.resource,args.task_id,args.payload)}}catch(error){return {error}}}});
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin);
    if(hierarchyDemo && url.pathname==='/hierarchy-demo/'){
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.setHeader('Cache-Control','no-store');
      res.end(demoPage());
      return;
    }
    if(hierarchyDemo && departmentRoster && url.pathname==='/hierarchy-demo/birimler/'){
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end(departmentRosterPage());
      return;
    }
    if(hierarchyDemo && url.pathname==='/hierarchy-demo/roles.js'){
      res.setHeader('Content-Type','text/javascript; charset=utf-8');
      res.setHeader('Cache-Control','no-store');
      res.end(demoRoleScript({...(branchSla ? slaDemoPeople : {}),...(departmentRoster ? departmentPeople : {})}, departmentRoster ? departmentMemberGroups : []));
      return;
    }
    if(url.pathname==='/task-merkezi-v2/js/runtime-config.js'){
      res.setHeader('Content-Type','text/javascript');res.end(`window.OTOTR_SUPABASE_CONFIG={url:'${origin}',publishableKey:'local-public',islerApi:'${origin}/api'};`);return;
    }
    if(url.pathname.startsWith('/auth/v1/')){
      const actor=(req.headers.authorization||'').slice(7);
      if(url.pathname.endsWith('/logout')){res.writeHead(204);res.end();return}
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      let body={};try{body=JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{}
      const name=url.pathname.endsWith('/token')?String(body.email||body.refresh_token||'').split('@')[0]:actorFor(actor);
      if(!actors[name] || (url.pathname.endsWith('/token')&&body.password!=='local-test-only')){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'invalid_grant',error_description:'Invalid login credentials'}));return}
      const user={id:actors[name],email:name+'@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(url.pathname.endsWith('/user')?user:{access_token:name,refresh_token:name,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user}));return;
    }
    if(['/rest/v1/rpc/task2_org_action','/rest/v1/rpc/task2_org_config'].includes(url.pathname) && req.method==='POST'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const {p_action,p_data}=JSON.parse(Buffer.concat(chunks).toString());
      res.setHeader('Content-Type','application/json');
      try {res.end(JSON.stringify(await orgCall(db,actorFor(req.headers.authorization||''),p_action,p_data,'authenticated',url.pathname.endsWith('_config'))));}
      catch(error){res.statusCode=error.code==='42501'?403:400;res.end(JSON.stringify({code:error.code,message:error.message}));}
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
    const asset=demoBuild && relative.startsWith('isler/app/')
      ? path.join(demoBuild, relative.slice('isler/app/'.length)) : relative;
    const target=path.resolve(root,asset);
    if(path.relative(root,target).startsWith('..')){res.writeHead(403);res.end();return}
    const data=await fs.readFile(target);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'})[path.extname(target)]||'application/octet-stream');
    if(hierarchyDemo && relative==='isler/app/index.html'){
      res.setHeader('Cache-Control','no-store');
      const html=data.toString('utf8');
      res.end(html.replace('</head>','<script src="/hierarchy-demo/roles.js"></script></head>'));
    }else res.end(data);
  }catch{res.writeHead(404);res.end('Not found')}
});
server.listen(port,'127.0.0.1',()=>console.log(origin+(hierarchyDemo?'/hierarchy-demo/':'/isler/')+' (isolated local test database)'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.close();process.exit()}));
