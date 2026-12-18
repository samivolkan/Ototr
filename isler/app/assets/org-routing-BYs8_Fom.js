const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./index-BHHBhwWH.js","./icons-BC5yhgd5.js","./index-CLWAfxbP.css"])))=>i.map(i=>d[i]);
import{_ as te,am as ae,e as n,bl as J,bk as ie,d as w}from"./icons-BC5yhgd5.js";import{openTaskProof as ne}from"./task-proof-BaafNlQw.js";const q={pending:"Kabul bekliyor",accepted:"İşlemde",declined:"Reddedildi",submitted:"Onay bekliyor",closed:"Kapandı",cancelled:"İptal",returned:"Düzeltme istendi"},L={create:"Atandı",accept:"Kabul et",decline:"Reddet",submit:"Sonucu teslim et",close:"Onayla ve kapat",cancel:"İptal et",return:"Düzeltmeye gönder",reassign:"Sorumluyu değiştir",extend_correction:"Ek süre ver",reassign_correction:"Yeniden ata",note:"Not ekle"},X={correction_extended:"Ek süre verildi",correction_overdue:"Düzeltme gecikmesi Koordinatöre iletildi",create:"Atandı",accept:"Kabul edildi",decline:"Reddedildi",submit:"Teslim edildi",close:"Onaylandı ve kapandı",cancel:"İptal edildi",return:"Düzeltme istendi",reassign:"Sorumlu değişti",note:"Not eklendi",risk_escalated:"Güvenlik riski önceliği yükseltildi"},G={low:"Düşük",normal:"Normal",high:"Yüksek",urgent:"Acil"},P={headquarters:"Genel merkez",dealer:"Bayi",branch:"Şube",department:"Departman",team:"Ekip"},K=h=>h?new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeZone:"Europe/Istanbul"}).format(new Date(h)):"",d=(h,u,g="")=>`<button type="button" class="btn btn-secondary" data-org-action="${u}" data-id="${n(g)}">${h}</button>`,A=h=>h.map(u=>`<option value="${n(u.id)}">${n(u.path)} · ${n(P[u.kind])}</option>`).join("");async function se(h,u={}){const g=u.demo,m=g?(await te(async()=>{const{demoDispatch:e}=await import("./index-BHHBhwWH.js").then(i=>i.o);return{demoDispatch:e}},__vite__mapDeps([0,1,2]),import.meta.url)).demoDispatch(g.id,g.name):ae;if(document.querySelector("#org-routing"))return;const c=document.createElement("dialog");c.id="org-routing",c.setAttribute("translate","no"),c.className="org-routing",c.setAttribute("aria-labelledby","org-routing-title"),c.innerHTML=`
    <header><h2 id="org-routing-title">${u.branch?"Şube görevleri":"Birimler arası işler"}</h2>${d("Kapat","dismiss")}</header>
    ${g?'<div class="dispatch-training">Demo · Merkez ve şube adımlarını aynı oturumda deneyebilirsiniz.</div>':""}
    <p class="org-error"  role="alert" hidden></p>
    <section class="org-body" aria-live="polite"><p>Görevler yükleniyor…</p></section>`,document.body.append(c),c.addEventListener("close",()=>c.remove(),{once:!0}),c.showModal();const p=c.querySelector(".org-body"),k=c.querySelector(".org-error");let f=[],C=!1,O="all",M="all",Y="",H={},b,R=!1,E=[],x=null;const N=()=>f.some(e=>e.targets.some(i=>i.kind==="branch")),I=()=>N()?`<button type="button" class="btn btn-primary" data-org-action="dispatch">${w("plus",15)}Şubelere görev ata</button>`:"";function F(e){return e.batch_id||E.some(i=>i.id===e.id)?d("Teslimleri izle","batch",e.id):""}async function U(e){const r=E.some(a=>a.id===e&&!a.batch_id)?await Promise.all(E.map(a=>m("read",{id:a.id}))):await m("batch",{id:e});V(r)}function V(e){if(!e.length)throw Error("Bu dağıtımda erişebildiğiniz iş yok.");E=e,x=e[0].id;const i=e.length,r=e.filter(l=>l.status==="closed").length,a=e.filter(l=>l.status==="submitted").length,t=e.filter(l=>["returned","declined","cancelled"].includes(l.status)).length,o=i-r-a-t,y=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul"}).format(new Date),z=e.every(l=>l.target_kind==="branch"||g);p.innerHTML=`<div class="dispatch-toolbar">
       ${d("Tüm işler","refresh")}${d("Yenile","batch",x)}${I()}</div>
       <div class="dispatch-title">
        <div class="dispatch-kicker">${w("network",14)}${n(e[0].source_name)} · ${i} ${z?"şube":"birim"}</div>
        <h3>${n(e[0].title)}</h3>
        <p>${w("calendar",14)} Son tarih ${K(e[0].due_on)} · ${n(G[e[0].priority])}</p>
        <div class="dispatch-progress"><span>Onaylanıp kapanan</span><b>${r} / ${i}</b></div>
        <progress max="${i}" value="${r}" aria-label="Kapanan işler"></progress>
       </div>
       <div class="dispatch-counts">
        ${[[o,"Teslim bekliyor"],[a,"Onay bekliyor"],[r,"Kapandı"],[t,"Düzeltme / ret / iptal"]].map(([l,s])=>`<div><b>${l}</b>${s}</div>`).join("")}
       </div>
       <section class="dispatch-rows" aria-label="Teslim takibi">
       ${e.map(l=>{const s=[...l.events||[]].reverse().find(D=>D.note&&["submit","return","cancel","decline"].includes(D.action)),$=!["closed","declined","cancelled"].includes(l.status)&&l.due_on<y,v={pending:"Kabul et",accepted:"Sonucu teslim et",returned:"Düzelterek teslim et",submitted:"Teslimi incele"}[l.status],ee=(l.actions||[]).some(D=>["accept","submit","close","return"].includes(D));return`<button type="button" data-org-action="detail" data-id="${n(l.id)}" class="dispatch-row">
           <span class="dispatch-icon">${w(z?"map-pin":"building-2",18)}</span>
           <span class="dispatch-copy"><strong>${n(l.target_name||l.target_path)}</strong>
           <small>${n(l.owner_name||"Sorumlu bekleniyor")}${$?" · Termin geçti":""}</small>
           ${s?`<small class="dispatch-proof">${n(X[s.action])} · ${n(s.note)}</small>`:""}</span>
           <span class="dispatch-state"><b class="ds-${n(l.status)}">${n(q[l.status])}</b>
           <small>${n(ee&&v||"Ayrıntılar")}</small></span>${w("chevron-right",15)}
           </button>`}).join("")}</section>
       <div class="dispatch-tip">${w("info",14)}Yalnızca erişebildiğiniz işler gösterilir. Bir hedefin teslimi veya onayı diğerlerini kapatmaz.</div>
       ${e[0].batch_id?"":'<div class="dispatch-tip">Sunucu bu dağıtıma grup kimliği vermedi. Birlikte izleme bu pencere açıkken kullanılabilir.</div>'}`}async function T(e){if(!R){R=!0,k.hidden=!0,p.inert=!0,p.setAttribute("aria-busy","true");try{await e()}catch(i){k.textContent=i.message||"İşlem tamamlanamadı.",k.hidden=!1}finally{R=!1,p.inert=!1,p.removeAttribute("aria-busy"),k.hidden?c.scrollTop=0:k.scrollIntoView({block:"nearest"})}}}async function S(e={},i=""){x=null;const r=await m("list",{direction:O,filter:M,search:Y,...e});H=r.length===30?{before_at:r.at(-1).updated_at,before_id:r.at(-1).id}:{},p.innerHTML=`
      ${i?`<p role="status">${n(i)}</p>`:""}
      ${u.branch?`<div class="dispatch-toolbar"><strong>Birimler arası işler</strong>${I()}</div>`:""}
      <form class="org-tools" data-kind="search">
        <label>Görev yönü
          <select name="direction">
            ${Object.entries({all:"Tümü",incoming:"Gelen",outgoing:"Giden"}).map(([a,t])=>`<option value="${a}" ${a===O?"selected":""}>${t}</option>`).join("")}
          </select>
        </label>
        <label>Durum
          <select name="filter">
            ${Object.entries({all:"Tümü",mine:"Sorumlu olduklarım",overdue:"Geciken",...q}).map(([a,t])=>`<option value="${a}" ${a===M?"selected":""}>${t}</option>`).join("")}
          </select>
        </label>
        <label>Görev ara<input name="search" value="${n(Y)}" maxlength="160" type="search"></label>
        <button class="btn btn-secondary">Ara</button>
        ${d("Yenile","refresh")}
        ${!u.branch&&f.some(a=>a.targets.length)?d("Yeni iş ata","new"):""}
        ${u.branch?"":I()}
      </form>
      ${u.branch&&!N()?"<p>Şu anda görev gönderebileceğiniz bir şube yok. Yetkili olduğunuz işler aşağıda listelenir.</p>":""}
      ${f.length===0?"<p>ERP hesabınıza henüz bir görev birimi tanımlanmadı.</p>":""}
      ${C?d("Birimleri ve yetkileri yönet","settings"):""}
      ${f.some(a=>a.permission==="manage")?d("Birim iş yükü","report"):""}
      ${r.length===0?"<p>Bu görünümde görev yok.</p>":""}
      <ul class="org-list">${r.map(a=>`
        <li><button type="button" data-org-action="detail" data-id="${n(a.id)}">
          <strong>${n(a.title)}</strong>
          <span>${n(a.source_name)} → ${n(a.target_name)}</span>
          <span>${n(q[a.status])} · ${n(G[a.priority])} · ${K(a.due_on)}${a.overdue?" · Termin geçti":""}</span>
        </button>${F(a)}</li>`).join("")}</ul>
      ${e.before_at?d("İlk sayfa","refresh"):""}
      ${H.before_at?d("Sonraki 30 görev","next"):""}`}async function W(){const[e,i]=await Promise.all([m("directory"),m("read",{},!0)]);f=e.sources,C=i.allowed===!0}async function Z(e){const i=f.filter(t=>t.permission==="manage"),r=e??i.find(t=>t.kind==="headquarters")?.id??i[0]?.id,a=await m("report",{unit_id:r});p.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>Birim iş yükü</h3>
      <label>Rapor kapsamı<select name="report_unit">${A(i)}</select></label>
      <ul class="org-report">${a.map(t=>`<li>
        <strong>${n(t.path)}</strong>
        <span>${t.pending} kabul bekliyor · ${t.in_progress} işlemde · ${t.submitted} onay bekliyor</span>
        <span>${t.closed} kapandı · ${t.stopped} reddedildi veya iptal edildi · ${t.overdue} gecikti</span>
      </li>`).join("")}</ul>`,p.querySelector('[name="report_unit"]').value=r}function Q(e,i){const r=e.units.filter(o=>o.active),a=A(r),t=o=>e.units.find(y=>y.id===o)?.path;p.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>Birimleri ve yetkileri yönet</h3>
      ${i?'<p role="status">Yapılandırma kaydedildi.</p>':""}
      <details ${!i||i==="create_unit"?"open":""}><summary>Birim oluştur</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="create_unit">
          <label>Birim adı<input name="name" maxlength="120" required></label>
          <label>Birim türü<select name="kind">${Object.entries(P).map(([o,y])=>`<option value="${o}">${y}</option>`).join("")}</select></label>
          <label>Üst birim<select name="unit_id"><option value="">Genel merkez için boş bırak</option>${a}</select></label>
          <button class="btn btn-primary">Birim oluştur</button>
        </form>
      </details>
      <details ${i==="rename_unit"?"open":""}><summary>Birim adını değiştir</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="rename_unit">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${A(e.units)}</select></label>
          <label>Yeni ad<input name="name" maxlength="120" required></label>
          <button class="btn btn-primary">Adı kaydet</button>
        </form>
      </details>
      <details ${i?.endsWith("_member")?"open":""}><summary>ERP hesabına birim yetkisi ver veya kaldır</summary>
        <form class="org-form" data-kind="config">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${A(e.units)}</select></label>
          <label>ERP e-posta adresi<input type="email" name="email" required></label>
          <label>Yetki<select name="permission">
            <option value="view">İzleyici</option><option value="dispatch">Atama ve yürütme</option><option value="manage">Birim yöneticisi</option>
          </select></label>
          <div class="org-tools">
            <button class="btn btn-primary" name="operation" value="grant_member">Yetkiyi kaydet</button>
            <button class="btn btn-secondary" name="operation" value="revoke_member">Yetkiyi kaldır</button>
          </div>
        </form>
        <ul aria-label="Mevcut üyelikler">${e.members.map(o=>`<li>${n(t(o.unit_id))} · ${n(o.name)} · ${n({view:"İzleyici",dispatch:"Atama ve yürütme",manage:"Birim yöneticisi"}[o.permission])}${o.active?"":" · Hesap pasif"}</li>`).join("")}</ul>
      </details>
      <details ${i?.endsWith("_route")?"open":""}><summary>Yönlü atama izni tanımla</summary>
        <form class="org-form" data-kind="config">
          <label>Gönderen birim<select name="unit_id" required><option value="">Seçin</option>${a}</select></label>
          <label>Alıcı birim<select name="target_id" required><option value="">Seçin</option>${a}</select></label>
          <div class="org-tools">
            <button class="btn btn-primary" name="operation" value="grant_route">Atama izni ver</button>
            <button class="btn btn-secondary" name="operation" value="revoke_route">Atama iznini kaldır</button>
          </div>
        </form>
        <ul aria-label="Ek atama izinleri">${e.routes.map(o=>`<li>${n(t(o.source_id))} → ${n(t(o.target_id))}</li>`).join("")}</ul>
      </details>`}async function _(e){const i=g?[]:await ie(e.id),r=[...e.events,...i.map(t=>({action:"correction_overdue",actor_name:"TASK2 Ajanı",occurred_at:t.occurred_at,note:"Düzeltme teslimi gecikti. Görev Koordinatör kuyruğuna alındı."}))].sort((t,o)=>Date.parse(t.occurred_at)-Date.parse(o.occurred_at)),a=e.status==="returned"&&i.length?await J(e.id):null;b={...e,intervention:a},p.innerHTML=`
      <div class="dispatch-toolbar">${d("Listeye dön","refresh")}${F(e)}</div>
      <h3>${n(e.title)}</h3>
      <p>${n(e.source_path)} → ${n(e.target_path)}</p>
      <p>${n(q[e.status])} · ${n(G[e.priority])} · Termin ${K(e.due_on)}</p>
      ${e.restricted?"<p>Kısıtlı erişim</p>":""}
      ${e.owner_name?`<p>Sorumlu · ${n(e.owner_name)}</p>`:""}
      <p class="org-text">${n(e.description)}</p>
      ${e.child_counts.total?`<p>Alt işler · ${e.child_counts.open} açık / ${e.child_counts.total} toplam</p>`:""}
      ${e.children.length?`<ul class="org-list" aria-label="Erişebildiğiniz alt işler">${e.children.map(t=>`<li>${d(n(t.title)+" · "+n(q[t.status]),"detail",t.id)}</li>`).join("")}</ul>`:""}
      <div class="org-tools">
        ${a?d(L.extend_correction,"transition","extend_correction"):""}
        ${a?.eligible_owners.length?d(L.reassign_correction,"transition","reassign_correction"):""}
        ${e.actions.map(t=>d(L[t],"transition",t)).join("")}
        ${e.can_delegate?d("Alt iş ata","delegate"):""}
        ${g?"":d("Kanıt dosyaları","proof")}
      </div>
      <ol class="org-history" aria-label="İşlem geçmişi">${r.map(t=>`<li>${n(X[t.action])} · ${n(t.actor_name)} · ${K(t.occurred_at)}
          ${t.owner_name?`<p>Sorumlu · ${n(t.owner_name)}</p>`:""}
          ${t.note?`<p class="org-text">${n(t.note)}</p>`:""}</li>`).join("")}</ol>`}function B(e,i=!1){const a=(i?f.map(l=>({...l,targets:l.targets.filter(s=>s.kind==="branch")})):f).filter(l=>l.targets.length&&(!e||e.target_id===l.id));p.innerHTML=`
      ${d("Geri",e?"current":x?"batch":"refresh",x||"")}
      <h3>${e?"Alt iş ata":i?"Şubelere görev ata":"Birimler arası iş ata"}</h3>
      <form class="org-form ${i?"dispatch-form":""}" data-kind="create">
        <label>Gönderen birim<select name="source_id" required>${A(a)}</select></label>
        <fieldset class="org-targets"><legend>${i?"Şubeler":"Alıcı birimler"}</legend>
        ${i?`<div class="dispatch-toolbar"><button class="btn btn-secondary" type="button" data-select-all>Tümünü seç</button>
          <span role="status" data-selected></span></div>`:""}
        <div data-targets></div></fieldset>
        <label>Görev başlığı<input name="title" maxlength="160" required></label>
        <label>Beklenen sonuç ve açıklama<textarea name="description" rows="3" maxlength="5000"></textarea></label>
        <label class="term-field">Termin<input name="due_on" type="date" required ${e?`max="${n(e.due_on)}"`:""}></label>
        <label class="priority-field">Öncelik<select name="priority">${Object.entries(G).map(([l,s])=>`<option value="${l}" ${l==="normal"?"selected":""}>${s}</option>`).join("")}</select></label>
        <label class="org-check" ${g?'hidden style="display:none"':""}><input name="restricted" type="checkbox" value="true" ${e?.restricted?"checked disabled":""}>
          <span>Erişimi gönderen, sorumlu ve ilgili birim yöneticileriyle sınırla</span></label>
        ${e?`<input type="hidden" name="parent_id" value="${n(e.id)}">`:""}
        ${i?'<div class="dispatch-tip">Her şube için ayrı kabul, teslim, düzeltme ve onay kaydı açılır.</div>':""}
        <button class="btn btn-primary" type="submit" ${a.length?"":"disabled"}>Görevi ata</button>
      </form>`;const t=p.querySelector("form"),o=()=>[...t.querySelectorAll("input[name=target]")];function y(){if(!i)return;const l=o(),s=l.filter(v=>v.checked).length;t.querySelector("[data-selected]").textContent=`${s} / ${l.length} şube seçildi · En fazla 20`,t.querySelector("[data-select-all]").textContent=s===l.length||s===20?"Seçimi temizle":l.length>20?"İlk 20 şubeyi seç":"Tümünü seç";for(const v of l)v.disabled=!v.checked&&s>=20;const $=t.querySelector("button[type=submit]");$.disabled=!s,$.textContent=s?`${s} şubeye ata`:"Şube seçin"}i&&(t.querySelector("[data-select-all]").addEventListener("click",()=>{const l=o(),s=l.some($=>!$.checked)&&l.filter($=>$.checked).length!==20;l.forEach(($,v)=>{$.checked=s&&v<20}),y()}),t.addEventListener("change",y));const z=()=>{const l=a.find(s=>s.id===t.elements.source_id.value)?.targets??[];t.querySelector("[data-targets]").innerHTML=l.map(s=>`<label><input type="checkbox" name="target" value="${n(s.id)}" data-request="${crypto.randomUUID()}">
          <span>${n(s.path)} · ${n(P[s.kind])}</span></label>`).join(""),y()};t.elements.source_id.addEventListener("change",z),z()}function j(e){const i=["decline","submit","return","cancel","reassign","note","extend_correction","reassign_correction"].includes(e),r=e==="reassign_correction"?b.intervention.eligible_owners:b.eligible_owners;p.innerHTML=`
      ${d("Geri","current")}
      <h3>${n(L[e])}</h3>
      <p>${n(b.title)} · ${n(b.target_name)}</p>
      <form class="org-form" data-kind="${n(e)}">
        ${e==="extend_correction"?'<label>Ek süre (saat)<input type="number" name="hours" min="1" max="168" value="24" required></label>':""}
        ${["accept","reassign","reassign_correction"].includes(e)?`<label>Sorumlu<select name="owner_id" ${e!=="accept"?"required":""}>
          <option value="">${e==="accept"?"Kendim":"Sorumluyu seçin"}</option>
          ${r.map(a=>`<option value="${n(a.id)}">${n(a.name)}</option>`).join("")}
        </select></label>`:""}
        <label>${e==="submit"?"Sonuç ve kanıt açıklaması":"İşlem açıklaması"}
          <textarea name="note" rows="4" maxlength="5000" ${i?"required":""}></textarea>
        </label>
        <button class="btn btn-primary">İşlemi kaydet</button>
      </form>`}c.addEventListener("click",e=>{const i=e.target.closest("[data-org-action]");if(!i)return;const{orgAction:r,id:a}=i.dataset;if(r==="dismiss"){c.close();return}T(async()=>{r==="refresh"&&(await W(),await S()),r==="settings"&&Q(await m("read",{},!0)),r==="report"&&await Z(),r==="next"&&await S(H),r==="detail"&&await _(await m("read",{id:a})),r==="new"&&B(),r==="dispatch"&&B(null,!0),r==="batch"&&await U(a),r==="delegate"&&B(b),r==="current"&&await _(await m("read",{id:b.id})),r==="transition"&&j(a),r==="proof"&&await ne("unit",b.id)})}),c.addEventListener("change",e=>{if(e.target.name==="report_unit"){T(()=>Z(e.target.value));return}if(e.target.name==="direction")O=e.target.value;else if(e.target.name==="filter")M=e.target.value;else return;T(()=>S())}),c.addEventListener("submit",e=>{e.preventDefault();const{kind:i}=e.target.dataset,r=Object.fromEntries(new FormData(e.target,e.submitter));r.owner_id===""&&delete r.owner_id,T(async()=>{if(i==="search"){Y=r.search.trim(),await S();return}if(i==="config"){const{operation:a,...t}=r;t.unit_id===""&&delete t.unit_id,Q(await m(a,t,!0),a);return}if(i==="create"){const a=[...e.target.querySelectorAll('input[name="target"]:checked')].map(o=>({id:o.dataset.request,target_id:o.value}));if(a.length<1||a.length>20)throw Error("Bir defada 1–20 farklı birim seçin.");delete r.target;const t=await m("create_batch",{...r,targets:a});u.branch||t.length>1?V(t):await _(t[0]);return}if(i==="extend_correction"||i==="reassign_correction"){await _(await J(b.id,i==="extend_correction"?"extend":"reassign",{...r,version:b.version}));return}await _(await m(i,{id:b.id,version:b.version,...r}))})}),await T(async()=>{if(await W(),h)await _(await m("read",{id:h}));else if(u.branch&&g){const e=await m("list",{direction:"outgoing",filter:"all",search:""});e.length?await U(e[0].id):B(null,!0)}else await S()}),k.hidden||(p.innerHTML=d("Tekrar dene","refresh"))}export{se as openOrgRouting,q as statuses};
