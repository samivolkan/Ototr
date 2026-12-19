import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../gm-franchise/erp-nav-integration.js',import.meta.url),'utf8');
class Node {
  constructor(){this.children=[];this.attrs={};this.className='';this.textContent='';}
  get classList(){return {contains:x=>this.className.split(' ').includes(x)};}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){this[k]=fn;}
  appendChild(n){n.parent=this;this.children.push(n);return n;}
  append(...ns){ns.forEach(n=>this.appendChild(n));}
  insertBefore(n,ref){n.parent=this;const i=this.children.indexOf(ref);this.children.splice(i<0?this.children.length:i,0,n);}
  after(n){this.parent.insertBefore(n,this.nextElementSibling);}
  get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null;}
  querySelectorAll(){return this.children.filter(n=>n.classList.contains('nav-title'));}
  querySelector(){return this.children.flatMap(n=>n.children).find(n=>'data-gm-franchise-link' in n.attrs);}
}
for(const existing of [true,false])test('hukuk menüsü '+(existing?'mevcut grupta':'yeni grupta'),()=>{
  const nav=new Node(), heading=new Node(); heading.className='nav-title';heading.textContent='Bayi ve Franchise';
  if(existing)nav.append(heading);
  const routes=[];
  const document={readyState:'complete',baseURI:'https://example.org/erp/',getElementById:id=>id==='nav'?nav:null,
    createElement:()=>new Node(),querySelector:()=>null};
  const window={location:{assign:u=>routes.push(String(u))},addEventListener:()=>{}};
  const location={hostname:'example.org'};
  vm.runInNewContext(source,{document,window,location,URL,MutationObserver:class{observe(){}}});
  const legal=nav.children.flatMap(n=>n.children).find(n=>n.innerHTML?.includes('Franchise Hukuk İncelemesi'));
  assert.ok(legal);legal.click();
  assert.equal(routes[0],'https://example.org/erp/gm-franchise/legal-review.html');
});
test('kabul sunucuda da ilk öneri ile sınırlı',()=>{
  const sql=readFileSync(new URL('../supabase/migrations/20261219090100_franchise_legal_acceptance_guard.sql',import.meta.url),'utf8');
  assert.match(sql,/choice is not null and choice = 0/);
});
test('ERP oturumu otomatik kullanılır; ayrı parola formu yok',()=>{
  const html=readFileSync(new URL('../gm-franchise/legal-review.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../gm-franchise/legal-review.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(html,/type="password"|login-form/);
  assert.match(js,/franchiseLiveClient\.getSession\(\)/);
  assert.match(js,/useErpSession\(\);\s*$/);
  assert.match(source,/franchise-legal-panel/);
});
