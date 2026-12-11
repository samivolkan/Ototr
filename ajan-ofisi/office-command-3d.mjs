import {officeStations} from './office-stations-model.mjs?v=legal-desk-1';
import {routes} from './office-handoff-model.mjs?v=radar-arrows-20261130-2';
const host=document.querySelector('#office3d');host.innerHTML='<div id="threeLabels"></div><div class="three-navigation"><button data-three-turn="-1" aria-label="Ofisi sola döndür">Sola döndür</button><button data-three-reset>Önden görünüm</button><button data-three-turn="1" aria-label="Ofisi sağa döndür">Sağa döndür</button><button data-three-zoom="-1" aria-label="Ofisi yakınlaştır">+</button><button data-three-zoom="1" aria-label="Ofisi uzaklaştır">−</button></div><p class="three-help">Sürükle: döndür · İki parmak: yakınlaş · İstasyon veya oka tıkla: işi aç</p><p id="threeError" role="status"></p>';
const labels=host.querySelector('#threeLabels'),points=[],pickables=[],stationPoints=new Map();
let THREE,OrbitControls;
let floorOrbit,scene,camera,renderer,controls,visible=false,started=false,frame=0,flows=[],latestRows=[],flowStamp='',failed=false;
const positions={HR:[-7,-5],FIN:[-2.4,-5],FRA:[2.4,-5],PERF:[7,-5],GUARD:[-6,0],COO:[0,0],TASK:[4.5,0],LEGAL:[8.5,0],REV:[-8,5],OPS:[-4,5],SALE:[0,5],COM:[4,5],SEO:[8,5]};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function material(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.72,...extra});}
function box(parent,w,h,d,x,y,z,color){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),typeof color==='object'?color:material(color));o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function sphere(parent,r,x,y,z,color,sx=1,sy=1,sz=1){const o=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),material(color));o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;parent.add(o);return o;}
function cylinder(parent,rt,rb,h,x,y,z,color){const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,16),material(color));o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o;}
function plant(x,z){cylinder(scene,.19,.14,.34,x,.32,z,0xc8ad89);for(let i=0;i<6;i++){let a=i*Math.PI/3;sphere(scene,.22,x+Math.cos(a)*.16,.72+(i%2)*.23,z+Math.sin(a)*.16,0x71805a,.8,1.7,.5);}}
function desk(id,name,x,z,color){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
 box(g,2.5,.12,1.05,0,.96,0,0x30343b);for(const dx of [-1.06,1.06])box(g,.08,.8,.86,dx,.52,0,0x3e4947);
 box(g,.84,.55,.055,0,1.4,-.23,0x283536);box(g,.75,.44,.012,0,1.4,-.196,0x345263);box(g,.06,.22,.06,0,1.08,-.23,0x455452);box(g,.35,.025,.2,0,1.025,-.23,0x455452);
 box(g,.54,.025,.19,0,1.035,.2,0xe7e7dc);box(g,.12,.035,.15,.45,1.04,.2,0xdddcd0);
 cylinder(g,.09,.07,.12,-.8,1.08,.12,0xf3eee0);box(g,.28,.04,.36,.84,1.04,.05,0x40594c);
 // Seated body: chair behind desk, knees under tabletop, hands at keyboard.
 box(g,.65,.12,.58,0,.62,.93,0x424e49);box(g,.65,.65,.12,0,.96,1.2,0x424e49);cylinder(g,.055,.055,.48,0,.36,.95,0x39433c);
 box(g,.62,.04,.06,0,.2,.95,0x3b453e);box(g,.06,.04,.6,0,.2,.95,0x3b453e);
 const profiles={
 FIN:{skin:0xd3aa87,hair:0x504638,width:1.12,height:1,style:'short',glasses:true,shirt:0x40516a},
 FRA:{skin:0xb9805f,hair:0x292626,width:1.06,height:1.06,style:'short',beard:true,shirt:0x785845},
 HR:{skin:0xe1b392,hair:0x553528,width:.88,height:1.02,style:'bun',shirt:0x8c5263},
 COM:{skin:0x956b50,hair:0x272323,width:.96,height:.96,style:'curls',shirt:0x54766f},
 REV:{skin:0xd6a07a,hair:0x342924,width:.9,height:1,style:'long',glasses:true,shirt:0x436f86},
 SALE:{skin:0xbf8969,hair:0x6b4e32,width:1.18,height:1.04,style:'short',beard:true,shirt:0x9c7440},
 SEO:{skin:0xe2bc9c,hair:0xa67843,width:.86,height:.98,style:'curls',glasses:true,shirt:0x646089},
 COO:{skin:0xc99575,hair:0x77746e,width:1.14,height:1.08,style:'short',shirt:0x33483f},
 GUARD:{skin:0xa77b5e,hair:0xaaa59c,width:1,height:1.02,style:'bun',glasses:true,shirt:0x746348}
 };
 const p=profiles[id]||profiles.HR, person=new THREE.Group();person.name='character-'+id;person.userData.profile=p;g.add(person);
 // Scale the upper body around the seated hip, leaving hands and feet at their work surfaces.
 const upper=new THREE.Group();upper.position.set(0,.7,.94);upper.scale.set(p.width,p.height,1);person.add(upper);
 sphere(upper,.27,0,.32,0,p.shirt,1,1.45,.65);
 cylinder(upper,.075,.085,.13,0,.65,-.02,p.skin);
 sphere(upper,.17,0,.84,-.03,p.skin,.94,1.18,.95);
 sphere(upper,.18,0,.94,0,p.hair,1,.65,1);
 if(p.style==='long')sphere(upper,.19,0,.77,.09,p.hair,1.2,1.6,.55);
 if(p.style==='bun')sphere(upper,.105,0,1.04,.09,p.hair);
 if(p.style==='curls')for(let i=0;i<9;i++){const a=i*Math.PI*2/9;sphere(upper,.065,Math.cos(a)*.14,.96+((i%3)*.025),Math.sin(a)*.12,p.hair);}
 sphere(upper,.035,0,.82,-.188,p.skin,.75,1,1.1);
 for(const x of [-.062,.062]){sphere(upper,.019,x,.87,-.18,0x242b30,1,.8,.5);sphere(upper,.036,x*2.7,.83,-.02,p.skin,.5,1,.65);}
 box(upper,.055,.012,.012,0,.76,-.178,0x87584b);
 if(p.beard)sphere(upper,.11,0,.735,-.08,p.hair,1,.55,1);
 if(p.glasses){for(const x of [-.067,.067]){const lens=box(upper,.105,.073,.013,x,.87,-.193,material(0xa8d5e0,{transparent:true,opacity:.45}));for(const y of [.832,.908])box(upper,.115,.009,.017,x,y,-.2,0x303b40);for(const dx of [-.055,.055])box(upper,.009,.076,.017,x+dx,.87,-.2,0x303b40);}box(upper,.03,.01,.02,0,.875,-.2,0x303b40);}
 // Shirt front and lapels distinguish outfits at normal office zoom.
 box(upper,.095,.32,.015,0,.4,-.171,0xe8e4db);
 for(const dx of [-.2,.2]){box(person,.16,.15,.55,dx,.69,.64,0x343e49);box(person,.14,.45,.14,dx,.43,.43,0x343e49);box(person,.17,.1,.3,dx,.21,.34,0x242c2a);const arm=box(person,.12,.14,.48,dx*1.4,1.08,.59,p.shirt);arm.rotation.x=-.18;sphere(person,.07,dx*1.4,1.04,.32,p.skin);}
 const b=document.createElement('button');b.textContent=name;b.dataset.officeStation=id;b.setAttribute('aria-label',name+' istasyonunu aç');b.setAttribute('aria-pressed','false');labels.append(b);points.push({id,position:new THREE.Vector3(x,2.2,z+.4),button:b});g.traverse(o=>{if(o.isMesh)o.userData.station=id;});return g;
}
function lift(x,z,index){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);g.userData.station='OPS';
 for(const dx of [-.77,.77]){box(g,.12,2.6,.16,dx,1.3,0,0xb62b2b);box(g,.5,.08,.6,dx,.05,0,0x434851);box(g,.14,.08,2.4,dx,1.25,0,0x606875);}
 box(g,1.3,.38,2.6,0,1.6,0,index?0x314c65:0xbcc2c9);box(g,1.12,.38,1.35,0,1.94,-.1,material(0x182b36,{metalness:.4}));
 for(const dx of [-.7,.7])for(const dz of [-.85,.85]){const wheel=cylinder(g,.23,.23,.16,dx,1.4,dz,0x15171a);wheel.rotation.z=Math.PI/2;}
 const light=box(g,1.7,.04,.04,0,2.65,0,material(0xb989f4,{emissive:0x8b3be3,emissiveIntensity:2}));
 cylinder(g,.15,.19,.5,.15,.85,.8,0x3d4249);sphere(g,.13,.15,1.25,.8,index?0x9f7358:0xd4b08b);for(const dx of [-.12,.12])box(g,.1,.5,.12,.15+dx,.36,.8,0x22262c);
 const arm=box(g,.1,.6,.1,.4,1.14,.8,0x42474f);arm.rotation.z=-.55;g.traverse(o=>{if(o.isMesh)o.userData.station='OPS';});pickables.push(g);
}
function init(){scene=new THREE.Scene();scene.background=new THREE.Color(0x11151b);camera=new THREE.PerspectiveCamera(38,1,.1,150);camera.position.set(0,19,25);
 renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.outputColorSpace=THREE.SRGBColorSpace;host.prepend(renderer.domElement);renderer.domElement.setAttribute('aria-label','Döndürülebilir OTOTR ofisi');
 controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.4,0);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=12;controls.maxDistance=42;controls.minPolarAngle=.25;controls.maxPolarAngle=1.35;controls.saveState();
 scene.add(new THREE.HemisphereLight(0xe4edff,0x323740,2.6));const sun=new THREE.DirectionalLight(0xfff0dd,3.5);sun.position.set(-7,20,14);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15});scene.add(sun);
 box(scene,23,.12,18,0,-.06,0,material(0x292e35,{metalness:.15}));
 for(let x=-11;x<=11;x++)box(scene,.012,.007,18,x,.005,0,0x444b55);for(let z=-9;z<=9;z++)box(scene,23,.007,.012,0,.005,z,0x444b55);
 box(scene,23,3.5,.18,0,1.75,-8.8,0x20252c);for(let x=-10;x<=10;x+=.35)box(scene,.04,3.4,.04,x,1.75,-8.65,0x373d45);
 for(const x of [-11.4,11.4]){box(scene,.08,3.4,17,x,1.7,0,material(0x8ca3b8,{transparent:true,opacity:.12,depthWrite:false}));for(let z=-8;z<=8;z+=2)box(scene,.06,3.5,.06,x,1.75,z,0x6e7782);}
 const tex=new THREE.TextureLoader().load('assets/ototr-official-logo.png');tex.colorSpace=THREE.SRGBColorSpace;const logo=new THREE.Mesh(new THREE.PlaneGeometry(3.8,1.3),new THREE.MeshBasicMaterial({map:tex}));logo.position.set(0,2.4,-8.5);scene.add(logo);
 for(const s of officeStations){const [x,z]=positions[s.id];stationPoints.set(s.id,new THREE.Vector3(x,1.8,z));if(s.id==='OPS'){lift(x-.95,z,0);lift(x+.95,z,1);const b=document.createElement('button');b.textContent=s.name;b.dataset.officeStation=s.id;b.setAttribute('aria-label',s.name+' istasyonunu aç');labels.append(b);points.push({id:s.id,position:new THREE.Vector3(x,2.9,z+1.2),button:b});continue;}
 const g=desk(s.id,s.name,x,z,0x303840);pickables.push(g);
 if(s.id==='COO'){g.rotation.y=Math.PI;const shell=new THREE.Mesh(new THREE.CylinderGeometry(2.05,2.05,.6,64,1,true,Math.PI/2,Math.PI*1.45),material(0x2c313b,{side:THREE.DoubleSide,metalness:.4}));shell.position.set(0,.92,0);scene.add(shell);floorOrbit=new THREE.Group();floorOrbit.rotation.x=Math.PI/2;floorOrbit.position.y=.055;for(const angle of [0,Math.PI]){const arc=new THREE.Mesh(new THREE.TorusGeometry(2.12,.035,8,48,1.4),new THREE.MeshBasicMaterial({color:0xf2382d}));arc.rotation.z=angle;floorOrbit.add(arc);}scene.add(floorOrbit);for(const a of [-1.1,-.5,.1,.7,1.3]){const monitor=box(scene,.9,.5,.055,Math.sin(a)*1.65,1.5,Math.cos(a)*1.65,0x233d51);monitor.rotation.y=a;}points.at(-1).position.set(0,2.4,1.9);}
 }
 for(const x of [-10.5,10.5])for(const z of [-7.5,7.6])plant(x,z);
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();});
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
 renderer.domElement.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY});renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return;const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects([...flows.map(f=>f.tube),...pickables],true)[0];if(!hit)return;const route=hit.object.userData.route,id=hit.object.userData.station;if(route)window.dispatchEvent(new CustomEvent('office-open-handoff',{detail:{route}}));else if(id)document.querySelector(`.station-directory [data-office-station="${id}"]`)?.click();});
 for(const p of points){p.button.setAttribute('aria-controls','stationPanel');p.button.setAttribute('aria-pressed',document.querySelector('.station-directory [data-office-station='+p.id+']')?.getAttribute('aria-pressed')||'false');} new ResizeObserver(resize).observe(host);started=true;syncFlows(true);resize();
}
function disposeFlows(){for(const f of flows){for(const o of [f.tube,...f.arrows]){scene.remove(o);o.traverse(n=>{n.geometry?.dispose();if(n.material)for(const m of [].concat(n.material))m.dispose();});}f.button.remove();}flows=[];}
function syncFlows(force=false){if(!scene)return;const groups=routes(latestRows),stamp=JSON.stringify(groups.map(g=>[g.key,g.items.map(i=>i.id)]));if(!force&&stamp===flowStamp)return;flowStamp=stamp;disposeFlows();for(const g of groups){const a=stationPoints.get(g.from),b=stationPoints.get(g.to);if(!a||!b)continue;const mid=a.clone().lerp(b,.5);mid.y=3.7;const curve=new THREE.QuadraticBezierCurve3(a.clone(),mid,b.clone());const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,36,.035,6,false),new THREE.MeshBasicMaterial({color:g.to==='COO'?0xef302b:0xf28b42,transparent:true,opacity:g.to==='COO'?.95:.55}));tube.userData.route=g.key;scene.add(tube);const arrows=Array.from({length:3},()=>{const arrow=new THREE.ArrowHelper(new THREE.Vector3(0,0,1),a.clone(),.75,g.to==='COO'?0xef302b:0xffb66c,.35,.22);scene.add(arrow);return arrow;});const button=document.createElement('button');button.className='three-flow-label';button.dataset.threeRoute=g.key;button.textContent=`${officeStations.find(s=>s.id===g.from).name} → ${officeStations.find(s=>s.id===g.to).name} · ${g.items.length} iş`;button.onclick=()=>window.dispatchEvent(new CustomEvent('office-open-handoff',{detail:{route:g.key}}));labels.append(button);flows.push({tube,arrows,curve,button});}}
function project(position,button){const v=position.clone().project(camera);button.style.left=((v.x+1)/2*host.clientWidth)+'px';button.style.top=((-v.y+1)/2*host.clientHeight)+'px';button.hidden=v.z>1||v.z< -1||Math.abs(v.x)>1||Math.abs(v.y)>1;}
function resize(){if(!renderer||!visible)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);for(const p of points){const name=officeStations.find(s=>s.id===p.id).name;const compact={PERF:'KPI ve Performans',OPS:'Ekspertiz',SEO:'SEO / Web / Ads',REV:'Yorumlar',COM:'Şikayetler',FRA:'Franchise Yönetimi',TASK:'Görev'};p.button.textContent=w<600?(compact[p.id]||name):name;}camera.aspect=w/h;camera.fov=w/h<1?55:38;camera.updateProjectionMatrix();}
function draw(time){if(!visible||document.hidden)return;controls.update();if(floorOrbit)floorOrbit.rotation.z=reduced.matches?0:time*.001;for(const p of points)project(p.position,p.button);for(const f of flows){f.arrows.forEach((a,i)=>{const t=reduced.matches ? .5 :((time*.00013+i/3)%1);a.position.copy(f.curve.getPoint(t));a.setDirection(f.curve.getTangent(t).normalize());});project(f.curve.getPoint(.5),f.button);}renderer.render(scene,camera);frame=requestAnimationFrame(draw);}
function fallback(){failed=true;switchView(false);document.querySelector('#view3d').disabled=true;document.querySelector('.three-version').textContent='3D açılamadı · Resimli ofis açık';}
function switchView(on){if(on&&failed)return;visible=on;host.hidden=!on;document.querySelector('#sceneViewport').hidden=on;document.body.classList.toggle('office-3d-active',on);document.querySelector('#view3d').setAttribute('aria-pressed',String(on));document.querySelector('#viewIllustrated').setAttribute('aria-pressed',String(!on));cancelAnimationFrame(frame);if(on){try{if(!started)init();resize();frame=requestAnimationFrame(draw);}catch(e){fallback();}}}
const version=document.createElement('span');version.className='three-version';version.textContent='3D Ofis · v2026.11.29.2';document.querySelector('.office-controls').append(version);
const old=document.querySelector('.view-switch');old.setAttribute('aria-label','Görünüm seçimi');document.querySelector('#view3d').textContent='Canlı 3D ofis';const view3d=document.querySelector('#view3d');
view3d.onclick=async()=>{
 if(started){switchView(true);return;}
 view3d.disabled=true;
 view3d.setAttribute('aria-busy','true');
 try{
  const [three,orbit]=await Promise.all([
   import('./assets/three/three.module.min.js'),
   import('./assets/three/OrbitControls.js'),
  ]);
  THREE=three;
  OrbitControls=orbit.OrbitControls;
  switchView(true);
 }catch{
  fallback();
 }finally{
  view3d.removeAttribute('aria-busy');
  view3d.disabled=failed;
 }
};
document.querySelector('#viewIllustrated').onclick=()=>switchView(false);
host.addEventListener('click',e=>{if(e.target.closest('[data-three-reset]'))controls?.reset();const turn=e.target.closest('[data-three-turn]'),zoom=e.target.closest('[data-three-zoom]');if(!camera)return;if(turn){const offset=camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0,1,0),Number(turn.dataset.threeTurn)*Math.PI/8);camera.position.copy(controls.target).add(offset);}if(zoom){const offset=camera.position.clone().sub(controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*(Number(zoom.dataset.threeZoom)>0?1.15:.85),12,42));camera.position.copy(controls.target).add(offset);}controls.update();});
window.addEventListener('office-handoffs-updated',e=>{latestRows=e.detail.rows;syncFlows();});
document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frame);if(visible&&!document.hidden)frame=requestAnimationFrame(draw);});
// Her açılışta resimli ofis; 3D yalnız kullanıcı seçtiğinde açılır.
switchView(false);



