import test from 'node:test';import assert from 'node:assert/strict';
import {hrAccountLink,taskReturnLink,hrTaskIntent,publishPersonnelChange,listenPersonnelChanges,PERSONNEL_CHANNEL,PERSONNEL_SIGNAL_KEY} from '../../gm-ik2/task-connection.mjs';
import {assertAccountDirectoryEdits} from '../../isler/gr8r/src/features/account-directory.mjs';
import {assignProject} from '../../isler/gr8r/src/features/org-model.js';
const uuid='10000000-0000-4000-8000-000000000001';
test('TASK create/update/invite entry links reuse central HR and preserve a clean local return',()=>{
 for(const prefix of ['/Ototr',''])for(const intent of ['create','update','invite','list']){
  const href=hrAccountLink('https://erp.test'+prefix+'/isler/app/?v=old&gorev=secret&mobil=1#organization',{intent,id:uuid});
  const url=new URL(href);assert.equal(url.pathname,prefix+'/gm-ik2/accounts.html');assert.equal(hrTaskIntent(href).action,intent);assert.equal(hrTaskIntent(href).id,uuid);
  assert.equal(taskReturnLink(href),'https://erp.test'+prefix+'/isler/app/?mobil=1#organization');assert.doesNotMatch(href,/secret|old/);
 }
});
test('malformed identities, open redirects and arbitrary return paths are ignored',()=>{
 const href=hrAccountLink('https://erp.test/Ototr/isler/app/',{id:'<script>',intent:'password'});assert.equal(hrTaskIntent(href).action,'list');assert.equal(hrTaskIntent(href).id,null);
 for(const target of ['https://evil.test/Ototr/isler/app/','javascript:alert(1)','/Ototr/admin/','//evil.test/isler/app/'])assert.equal(taskReturnLink('https://erp.test/Ototr/gm-ik2/accounts.html?taskReturn='+encodeURIComponent(target)),null);
 assert.throws(()=>hrAccountLink('https://erp.test/unrelated/'));
});
test('organization navigation and default return carry no create or invitation action',()=>{
 const href=hrAccountLink('https://erp.test/Ototr/isler/app/#tasks',{organization:true,intent:'create',id:uuid});assert.equal(new URL(href).pathname,'/Ototr/gm-ik2/personnel.html');assert.equal(hrTaskIntent(href).action,'list');assert.equal(hrTaskIntent(href).id,null);
});
test('authoritative directory rejects local person creation, removal, renaming, role and status edits',()=>{
 const original=[{id:uuid,name:'Çalışan',role:'Member',status:'active',email:''}];
 assert.doesNotThrow(()=>assertAccountDirectoryEdits(original,[{...original[0],c:'#123',title:'Görünüm',last:123}]));
 for(const patch of [{name:'Başka ad'},{role:'Owner'},{status:'active-no-login'},{email:'new@example.invalid'}])assert.throws(()=>assertAccountDirectoryEdits(original,[{...original[0],...patch}]),/İK/);
 assert.throws(()=>assertAccountDirectoryEdits(original,[]),/İK/);assert.throws(()=>assertAccountDirectoryEdits(original,[...original,{id:'ghost'}]),/İK/);
});
test('new active HR account can receive work in a public project without opening private projects',()=>{
 const person={accountId:uuid,units:[]},actor={id:'actor',role:'Owner',status:'active'},member={id:uuid,role:'Member',status:'active'};
 const privateProject={id:'secret',private:true,members:[actor.id]},publicProject={id:'public',private:false,members:[actor.id]};
 assert.equal(assignProject(person,actor,member,[privateProject]),null);assert.equal(assignProject(person,actor,member,[privateProject,publicProject]),publicProject);
 for(const status of ['invited','deactivated'])assert.equal(assignProject(person,actor,{...member,status},[publicProject]),null);
 assert.equal(assignProject(person,actor,{...member,role:'Guest'},[publicProject]),null);
});
function surface(){
 const listeners=new Map(),stored=[],messages=[];let post;
 class CustomEvent{constructor(type,options){this.type=type;this.detail=options.detail;}}
 class BroadcastChannel{constructor(){}postMessage(value){messages.push(value);}close(){}addEventListener(_,fn){post=fn;}}
 const target={CustomEvent,BroadcastChannel,crypto:{randomUUID:()=>uuid},localStorage:{setItem:(key,value)=>stored.push({key,value})},addEventListener:(type,fn)=>listeners.set(type,fn),removeEventListener:type=>listeners.delete(type),dispatchEvent:event=>listeners.get(event.type)?.(event)};
 return {target,listeners,stored,messages,post:value=>post({data:value})};
}
test('cross-tab invalidation contains no account data and duplicate transports cause one reread',()=>{
 const s=surface();let reads=0;const close=listenPersonnelChanges(()=>reads++,s.target);publishPersonnelChange(s.target);
 assert.equal(reads,1);assert.equal(s.stored[0].key,PERSONNEL_SIGNAL_KEY);assert.deepEqual(Object.keys(s.messages[0]).sort(),['at','nonce','type']);s.post(s.messages[0]);s.listeners.get('storage')({key:PERSONNEL_SIGNAL_KEY,newValue:s.stored[0].value});assert.equal(reads,1);close();assert.equal(s.listeners.size,0);
});
test('corrupt, expired and unrelated notifications never mutate or refresh account authority',()=>{
 const s=surface();let reads=0;const close=listenPersonnelChanges(()=>reads++,s.target);
 for(const value of [null,{}, {type:'other',nonce:'1',at:Date.now()},{type:'personnel-changed',nonce:'2',at:0}])s.post(value);
 s.listeners.get('storage')({key:PERSONNEL_SIGNAL_KEY,newValue:'broken'});assert.equal(reads,0);assert.ok(s.listeners.has(PERSONNEL_CHANNEL));close();
});
