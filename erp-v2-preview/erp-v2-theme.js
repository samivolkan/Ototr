/* Isolated appearance preference. No network, no auth/session reads, no app state changes. */
(()=>{
'use strict';
const key='ototr.erp.appearance.v2';
const themes=[
 ['kiyi','Kıyı','#144e5d','#d9eeec'],['bulut','Mavi Saat','#273e64','#dfe7f7'],
 ['cam','Çam','#184e46','#dcefe3'],['aksam','Gün Batımı','#603d44','#f0ded8'],
 ['gumus','Klasik','#30343b','#e6e9ed'],['buz','Buz Mavisi','#426b96','#dbe9f8'],
 ['ada','Adaçayı','#52796f','#dbeae2'],['mercan','Mercan','#955449','#f4e1da']
];
const valid=x=>themes.some(t=>t[0]===x);
const read=()=>{try{return localStorage.getItem(key)}catch{return null}};
const root=document.documentElement;
const path=location.pathname;
const groups=[[/\/radar\//,'radar'],[/\/(gm-ik2?|ik-ototr)\//,'ik'],[/\/(isler|task-merkezi(?:-v2)?|task4)\//,'tasks'],[/\/muhasebe-v2\//,'finance'],[/\/ajan-ofisi\//,'office'],[/\/kokpit\//,'kokpit']];
root.dataset.ototrModule=groups.find(([re])=>re.test(path))?.[1]||'generic';
let current=valid(read())?read():'kiyi',control;
function apply(t,persist=false){
 if(!valid(t))return;
 current=t;root.dataset.ototrAppearance=t;
 if(persist)try{localStorage.setItem(key,t)}catch{}
 control?.querySelectorAll('button[data-appearance]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.appearance===t)));
}
apply(current);
addEventListener('storage',e=>{if(e.key===key)apply(valid(e.newValue)?e.newValue:'kiyi')});
addEventListener('pageshow',()=>{const value=read();if(valid(value))apply(value)});
function mount(){
 if(window.self!==window.top||control||document.getElementById('ototr-appearance-control'))return;
 if(root.classList.contains('ototr-presentation-mode'))return;
 control=document.createElement('details');control.id='ototr-appearance-control';
 const summary=document.createElement('summary');summary.textContent='Görünüm';summary.setAttribute('aria-label','Tasarım ve renk seçimi');
 const palette=document.createElement('div');palette.className='ototr-palette';
 const title=document.createElement('strong');title.textContent='Tasarım ve renk';
 const options=document.createElement('div');options.className='ototr-options';options.setAttribute('role','group');options.setAttribute('aria-label','Sekiz renk seçeneği');
 for(const [id,label,dark,light] of themes){
  const b=document.createElement('button');b.type='button';b.dataset.appearance=id;b.setAttribute('aria-pressed',String(current===id));
  const dot=document.createElement('span');dot.className='ototr-dot';dot.setAttribute('aria-hidden','true');dot.style.setProperty('--dot-light',light);dot.style.setProperty('--dot-dark',dark);
  b.append(dot,document.createTextNode(label));b.addEventListener('click',()=>apply(id,true));options.append(b);
 }
 palette.append(title,options);control.append(summary,palette);document.body.append(control);
 document.addEventListener('pointerdown',e=>{if(control.open&&!control.contains(e.target))control.open=false});
 control.addEventListener('keydown',e=>{if(e.key==='Escape'){control.open=false;summary.focus()}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
