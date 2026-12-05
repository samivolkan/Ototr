import test from 'node:test';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import {mountEvidence} from '../ajan-ofisi/seo-evidence.mjs';
const {parseHTML}=await import(pathToFileURL(process.env.OTOTR_LINKEDOM_MODULE).href);
const pause=()=>new Promise(r=>setTimeout(r,0));
test('evidence tab is explicit, clears wrong branch and never masks failed requests',async()=>{
 const {document,window}=parseHTML('<main></main>');globalThis.window=window;
 const calls=[];const root=document.querySelector('main');
 const ui=mountEvidence(root,{request:async(action,args)=>{calls.push({action,...args});if(args.mappingId==='gebze')throw Error('Scope unavailable');return {mappings:[{id:'nilufer',name:'Nilüfer',page_url:'https://ototr.com/test',verified_at:null}],categories:[],sources:[],findings:[],runs:[]};}});
 assert.equal(calls.length,0);ui.activate();await pause();assert.equal(calls.length,1);
 assert.equal(root.querySelector('[data-action="audit"]').disabled,true);
 assert.match(root.querySelector('[data-result]').textContent,/Nilüfer/);
 const select=root.querySelector('[data-branch]');Object.defineProperty(select,'value',{value:'gebze',configurable:true});select.onchange();await pause();
 assert.doesNotMatch(root.querySelector('[data-result]').textContent,/Nilüfer/);assert.match(root.querySelector('[data-message]').textContent,/Scope unavailable/);
 assert.equal(root.querySelector('[data-action="audit"]').disabled,true);delete globalThis.window;
});
