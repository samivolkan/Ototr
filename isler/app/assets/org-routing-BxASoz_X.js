const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./index-BXzN-xDw.js","./erp-bridge-CXCdPhJ7.js","./index-BdlgbZew.css"])))=>i.map(i=>d[i]);
import{_ as ee,ak as te,e as a,i as _}from"./erp-bridge-CXCdPhJ7.js";const B={pending:"Kabul bekliyor",accepted:"İşlemde",declined:"Reddedildi",submitted:"Onay bekliyor",closed:"Kapandı",cancelled:"İptal",returned:"Düzeltme istendi"},J={create:"Atandı",accept:"Kabul et",decline:"Reddet",submit:"Sonucu teslim et",close:"Onayla ve kapat",cancel:"İptal et",return:"Düzeltmeye gönder",reassign:"Sorumluyu değiştir",note:"Not ekle"},Q={create:"Atandı",accept:"Kabul edildi",decline:"Reddedildi",submit:"Teslim edildi",close:"Onaylandı ve kapandı",cancel:"İptal edildi",return:"Düzeltme istendi",reassign:"Sorumlu değişti",note:"Not eklendi",risk_escalated:"Güvenlik riski önceliği yükseltildi"},L={low:"Düşük",normal:"Normal",high:"Yüksek",urgent:"Acil"},I={headquarters:"Genel merkez",dealer:"Bayi",branch:"Şube",department:"Departman",team:"Ekip"},G=g=>g?new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeZone:"Europe/Istanbul"}).format(new Date(g)):"",d=(g,u,$="")=>`<button type="button" class="btn btn-secondary" data-org-action="${u}" data-id="${a($)}">${g}</button>`,A=g=>g.map(u=>`<option value="${a(u.id)}">${a(u.path)} · ${a(I[u.kind])}</option>`).join("");async function ie(g,u={}){const $=u.demo,m=$?(await ee(async()=>{const{demoDispatch:e}=await import("./index-BXzN-xDw.js").then(t=>t.o);return{demoDispatch:e}},__vite__mapDeps([0,1,2]),import.meta.url)).demoDispatch($.id,$.name):te;if(document.querySelector("#org-routing"))return;const c=document.createElement("dialog");c.id="org-routing",c.setAttribute("translate","no"),c.className="org-routing",c.setAttribute("aria-labelledby","org-routing-title"),c.innerHTML=`
    <header><h2 id="org-routing-title">${u.branch?"Şube görevleri":"Birimler arası işler"}</h2>${d("Kapat","dismiss")}</header>
    ${$?'<div class="dispatch-training">Demo · Bu dağıtımda üç örnek şube var. Merkez ve şube adımlarını aynı oturumda deneyebilirsiniz.</div>':""}
    <p class="org-error"  role="alert" hidden></p>
    <section class="org-body" aria-live="polite"><p>Görevler yükleniyor…</p></section>`,document.body.append(c),c.addEventListener("close",()=>c.remove(),{once:!0}),c.showModal();const p=c.querySelector(".org-body"),k=c.querySelector(".org-error");let y=[],P=!1,O="all",M="all",H="",Y={},f,K=!1,x=[],w=null;const C=()=>y.some(e=>e.targets.some(t=>t.kind==="branch")),R=()=>C()?`<button type="button" class="btn btn-primary" data-org-action="dispatch">${_("plus",15)}Şubelere görev ata</button>`:"";function N(e){return e.batch_id||x.some(t=>t.id===e.id)?d("Teslimleri izle","batch",e.id):""}async function F(e){const n=x.some(i=>i.id===e&&!i.batch_id)?await Promise.all(x.map(i=>m("read",{id:i.id}))):await m("batch",{id:e});U(n)}function U(e){if(!e.length)throw Error("Bu dağıtımda erişebildiğiniz iş yok.");x=e,w=e[0].id;const t=e.length,n=e.filter(r=>r.status==="closed").length,i=e.filter(r=>r.status==="submitted").length,l=e.filter(r=>["returned","declined","cancelled"].includes(r.status)).length,o=t-n-i-l,h=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul"}).format(new Date),z=e.every(r=>r.target_kind==="branch"||$);p.innerHTML=`<div class="dispatch-toolbar">
       ${d("Tüm işler","refresh")}${d("Yenile","batch",w)}${R()}</div>
       <div class="dispatch-title">
        <div class="dispatch-kicker">${_("network",14)}${a(e[0].source_name)} · ${t} ${z?"şube":"birim"}</div>
        <h3>${a(e[0].title)}</h3>
        <p>${_("calendar",14)} Son tarih ${G(e[0].due_on)} · ${a(L[e[0].priority])}</p>
        <div class="dispatch-progress"><span>Onaylanıp kapanan</span><b>${n} / ${t}</b></div>
        <progress max="${t}" value="${n}" aria-label="Kapanan işler"></progress>
       </div>
       <div class="dispatch-counts">
        ${[[o,"Teslim bekliyor"],[i,"Onay bekliyor"],[n,"Kapandı"],[l,"Düzeltme / ret / iptal"]].map(([r,s])=>`<div><b>${r}</b>${s}</div>`).join("")}
       </div>
       <section class="dispatch-rows" aria-label="Teslim takibi">
       ${e.map(r=>{const s=[...r.events||[]].reverse().find(D=>D.note&&["submit","return","cancel","decline"].includes(D.action)),b=!["closed","declined","cancelled"].includes(r.status)&&r.due_on<h,v={pending:"Kabul et",accepted:"Sonucu teslim et",returned:"Düzelterek teslim et",submitted:"Teslimi incele"}[r.status],j=(r.actions||[]).some(D=>["accept","submit","close","return"].includes(D));return`<button type="button" data-org-action="detail" data-id="${a(r.id)}" class="dispatch-row">
           <span class="dispatch-icon">${_(z?"map-pin":"building-2",18)}</span>
           <span class="dispatch-copy"><strong>${a(r.target_name||r.target_path)}</strong>
           <small>${a(r.owner_name||"Sorumlu bekleniyor")}${b?" · Termin geçti":""}</small>
           ${s?`<small class="dispatch-proof">${a(Q[s.action])} · ${a(s.note)}</small>`:""}</span>
           <span class="dispatch-state"><b class="ds-${a(r.status)}">${a(B[r.status])}</b>
           <small>${a(j&&v||"Ayrıntılar")}</small></span>${_("chevron-right",15)}
           </button>`}).join("")}</section>
       <div class="dispatch-tip">${_("info",14)}Yalnızca erişebildiğiniz işler gösterilir. Bir hedefin teslimi veya onayı diğerlerini kapatmaz.</div>
       ${e[0].batch_id?"":'<div class="dispatch-tip">Sunucu bu dağıtıma grup kimliği vermedi. Birlikte izleme bu pencere açıkken kullanılabilir.</div>'}`}async function S(e){if(!K){K=!0,k.hidden=!0,p.inert=!0,p.setAttribute("aria-busy","true");try{await e()}catch(t){k.textContent=t.message||"İşlem tamamlanamadı.",k.hidden=!1}finally{K=!1,p.inert=!1,p.removeAttribute("aria-busy"),k.hidden?c.scrollTop=0:k.scrollIntoView({block:"nearest"})}}}async function T(e={},t=""){w=null;const n=await m("list",{direction:O,filter:M,search:H,...e});Y=n.length===30?{before_at:n.at(-1).updated_at,before_id:n.at(-1).id}:{},p.innerHTML=`
      ${t?`<p role="status">${a(t)}</p>`:""}
      ${u.branch?`<div class="dispatch-toolbar"><strong>Birimler arası işler</strong>${R()}</div>`:""}
      <form class="org-tools" data-kind="search">
        <label>Görev yönü
          <select name="direction">
            ${Object.entries({all:"Tümü",incoming:"Gelen",outgoing:"Giden"}).map(([i,l])=>`<option value="${i}" ${i===O?"selected":""}>${l}</option>`).join("")}
          </select>
        </label>
        <label>Durum
          <select name="filter">
            ${Object.entries({all:"Tümü",mine:"Sorumlu olduklarım",overdue:"Geciken",...B}).map(([i,l])=>`<option value="${i}" ${i===M?"selected":""}>${l}</option>`).join("")}
          </select>
        </label>
        <label>Görev ara<input name="search" value="${a(H)}" maxlength="160" type="search"></label>
        <button class="btn btn-secondary">Ara</button>
        ${d("Yenile","refresh")}
        ${!u.branch&&y.some(i=>i.targets.length)?d("Yeni iş ata","new"):""}
        ${u.branch?"":R()}
      </form>
      ${u.branch&&!C()?"<p>Şu anda görev gönderebileceğiniz bir şube yok. Yetkili olduğunuz işler aşağıda listelenir.</p>":""}
      ${y.length===0?"<p>ERP hesabınıza henüz bir görev birimi tanımlanmadı.</p>":""}
      ${P?d("Birimleri ve yetkileri yönet","settings"):""}
      ${y.some(i=>i.permission==="manage")?d("Birim iş yükü","report"):""}
      ${n.length===0?"<p>Bu görünümde görev yok.</p>":""}
      <ul class="org-list">${n.map(i=>`
        <li><button type="button" data-org-action="detail" data-id="${a(i.id)}">
          <strong>${a(i.title)}</strong>
          <span>${a(i.source_name)} → ${a(i.target_name)}</span>
          <span>${a(B[i.status])} · ${a(L[i.priority])} · ${G(i.due_on)}${i.overdue?" · Termin geçti":""}</span>
        </button>${N(i)}</li>`).join("")}</ul>
      ${e.before_at?d("İlk sayfa","refresh"):""}
      ${Y.before_at?d("Sonraki 30 görev","next"):""}`}async function V(){const[e,t]=await Promise.all([m("directory"),m("read",{},!0)]);y=e.sources,P=t.allowed===!0}async function W(e){const t=y.filter(l=>l.permission==="manage"),n=e??t.find(l=>l.kind==="headquarters")?.id??t[0]?.id,i=await m("report",{unit_id:n});p.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>Birim iş yükü</h3>
      <label>Rapor kapsamı<select name="report_unit">${A(t)}</select></label>
      <ul class="org-report">${i.map(l=>`<li>
        <strong>${a(l.path)}</strong>
        <span>${l.pending} kabul bekliyor · ${l.in_progress} işlemde · ${l.submitted} onay bekliyor</span>
        <span>${l.closed} kapandı · ${l.stopped} reddedildi veya iptal edildi · ${l.overdue} gecikti</span>
      </li>`).join("")}</ul>`,p.querySelector('[name="report_unit"]').value=n}function Z(e,t){const n=e.units.filter(o=>o.active),i=A(n),l=o=>e.units.find(h=>h.id===o)?.path;p.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>Birimleri ve yetkileri yönet</h3>
      ${t?'<p role="status">Yapılandırma kaydedildi.</p>':""}
      <details ${!t||t==="create_unit"?"open":""}><summary>Birim oluştur</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="create_unit">
          <label>Birim adı<input name="name" maxlength="120" required></label>
          <label>Birim türü<select name="kind">${Object.entries(I).map(([o,h])=>`<option value="${o}">${h}</option>`).join("")}</select></label>
          <label>Üst birim<select name="unit_id"><option value="">Genel merkez için boş bırak</option>${i}</select></label>
          <button class="btn btn-primary">Birim oluştur</button>
        </form>
      </details>
      <details ${t==="rename_unit"?"open":""}><summary>Birim adını değiştir</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="rename_unit">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${A(e.units)}</select></label>
          <label>Yeni ad<input name="name" maxlength="120" required></label>
          <button class="btn btn-primary">Adı kaydet</button>
        </form>
      </details>
      <details ${t?.endsWith("_member")?"open":""}><summary>ERP hesabına birim yetkisi ver veya kaldır</summary>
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
        <ul aria-label="Mevcut üyelikler">${e.members.map(o=>`<li>${a(l(o.unit_id))} · ${a(o.name)} · ${a({view:"İzleyici",dispatch:"Atama ve yürütme",manage:"Birim yöneticisi"}[o.permission])}${o.active?"":" · Hesap pasif"}</li>`).join("")}</ul>
      </details>
      <details ${t?.endsWith("_route")?"open":""}><summary>Yönlü atama izni tanımla</summary>
        <form class="org-form" data-kind="config">
          <label>Gönderen birim<select name="unit_id" required><option value="">Seçin</option>${i}</select></label>
          <label>Alıcı birim<select name="target_id" required><option value="">Seçin</option>${i}</select></label>
          <div class="org-tools">
            <button class="btn btn-primary" name="operation" value="grant_route">Atama izni ver</button>
            <button class="btn btn-secondary" name="operation" value="revoke_route">Atama iznini kaldır</button>
          </div>
        </form>
        <ul aria-label="Ek atama izinleri">${e.routes.map(o=>`<li>${a(l(o.source_id))} → ${a(l(o.target_id))}</li>`).join("")}</ul>
      </details>`}function q(e){f=e,p.innerHTML=`
      <div class="dispatch-toolbar">${d("Listeye dön","refresh")}${N(e)}</div>
      <h3>${a(e.title)}</h3>
      <p>${a(e.source_path)} → ${a(e.target_path)}</p>
      <p>${a(B[e.status])} · ${a(L[e.priority])} · Termin ${G(e.due_on)}</p>
      ${e.restricted?"<p>Kısıtlı erişim</p>":""}
      ${e.owner_name?`<p>Sorumlu · ${a(e.owner_name)}</p>`:""}
      <p class="org-text">${a(e.description)}</p>
      ${e.child_counts.total?`<p>Alt işler · ${e.child_counts.open} açık / ${e.child_counts.total} toplam</p>`:""}
      ${e.children.length?`<ul class="org-list" aria-label="Erişebildiğiniz alt işler">${e.children.map(t=>`<li>${d(a(t.title)+" · "+a(B[t.status]),"detail",t.id)}</li>`).join("")}</ul>`:""}
      <div class="org-tools">
        ${e.actions.map(t=>d(J[t],"transition",t)).join("")}
        ${e.can_delegate?d("Alt iş ata","delegate"):""}
      </div>
      <ol class="org-history" aria-label="İşlem geçmişi">${e.events.map(t=>`<li>${a(Q[t.action])} · ${a(t.actor_name)} · ${G(t.occurred_at)}
          ${t.owner_name?`<p>Sorumlu · ${a(t.owner_name)}</p>`:""}
          ${t.note?`<p class="org-text">${a(t.note)}</p>`:""}</li>`).join("")}</ol>`}function E(e,t=!1){const i=(t?y.map(r=>({...r,targets:r.targets.filter(s=>s.kind==="branch")})):y).filter(r=>r.targets.length&&(!e||e.target_id===r.id));p.innerHTML=`
      ${d("Geri",e?"current":w?"batch":"refresh",w||"")}
      <h3>${e?"Alt iş ata":t?"Şubelere görev ata":"Birimler arası iş ata"}</h3>
      <form class="org-form ${t?"dispatch-form":""}" data-kind="create">
        <label>Gönderen birim<select name="source_id" required>${A(i)}</select></label>
        <fieldset class="org-targets"><legend>${t?"Şubeler":"Alıcı birimler"}</legend>
        ${t?`<div class="dispatch-toolbar"><button class="btn btn-secondary" type="button" data-select-all>Tümünü seç</button>
          <span role="status" data-selected></span></div>`:""}
        <div data-targets></div></fieldset>
        <label>Görev başlığı<input name="title" maxlength="160" required></label>
        <label>Beklenen sonuç ve açıklama<textarea name="description" rows="3" maxlength="5000"></textarea></label>
        <label class="term-field">Termin<input name="due_on" type="date" required ${e?`max="${a(e.due_on)}"`:""}></label>
        <label class="priority-field">Öncelik<select name="priority">${Object.entries(L).map(([r,s])=>`<option value="${r}" ${r==="normal"?"selected":""}>${s}</option>`).join("")}</select></label>
        <label class="org-check" ${$?'hidden style="display:none"':""}><input name="restricted" type="checkbox" value="true" ${e?.restricted?"checked disabled":""}>
          <span>Erişimi gönderen, sorumlu ve ilgili birim yöneticileriyle sınırla</span></label>
        ${e?`<input type="hidden" name="parent_id" value="${a(e.id)}">`:""}
        ${t?'<div class="dispatch-tip">Her şube için ayrı kabul, teslim, düzeltme ve onay kaydı açılır.</div>':""}
        <button class="btn btn-primary" type="submit" ${i.length?"":"disabled"}>Görevi ata</button>
      </form>`;const l=p.querySelector("form"),o=()=>[...l.querySelectorAll("input[name=target]")];function h(){if(!t)return;const r=o(),s=r.filter(v=>v.checked).length;l.querySelector("[data-selected]").textContent=`${s} / ${r.length} şube seçildi · En fazla 20`,l.querySelector("[data-select-all]").textContent=s===r.length||s===20?"Seçimi temizle":r.length>20?"İlk 20 şubeyi seç":"Tümünü seç";for(const v of r)v.disabled=!v.checked&&s>=20;const b=l.querySelector("button[type=submit]");b.disabled=!s,b.textContent=s?`${s} şubeye ata`:"Şube seçin"}t&&(l.querySelector("[data-select-all]").addEventListener("click",()=>{const r=o(),s=r.some(b=>!b.checked)&&r.filter(b=>b.checked).length!==20;r.forEach((b,v)=>{b.checked=s&&v<20}),h()}),l.addEventListener("change",h));const z=()=>{const r=i.find(s=>s.id===l.elements.source_id.value)?.targets??[];l.querySelector("[data-targets]").innerHTML=r.map(s=>`<label><input type="checkbox" name="target" value="${a(s.id)}" data-request="${crypto.randomUUID()}">
          <span>${a(s.path)} · ${a(I[s.kind])}</span></label>`).join(""),h()};l.elements.source_id.addEventListener("change",z),z()}function X(e){const t=["decline","submit","return","cancel","reassign","note"].includes(e);p.innerHTML=`
      ${d("Geri","current")}
      <h3>${a(J[e])}</h3>
      <p>${a(f.title)} · ${a(f.target_name)}</p>
      <form class="org-form" data-kind="${a(e)}">
        ${["accept","reassign"].includes(e)?`<label>Sorumlu<select name="owner_id" ${e==="reassign"?"required":""}>
          <option value="">${e==="accept"?"Kendim":"Sorumluyu seçin"}</option>
          ${f.eligible_owners.map(n=>`<option value="${a(n.id)}">${a(n.name)}</option>`).join("")}
        </select></label>`:""}
        <label>${e==="submit"?"Sonuç ve kanıt açıklaması":"İşlem açıklaması"}
          <textarea name="note" rows="4" maxlength="5000" ${t?"required":""}></textarea>
        </label>
        <button class="btn btn-primary">İşlemi kaydet</button>
      </form>`}c.addEventListener("click",e=>{const t=e.target.closest("[data-org-action]");if(!t)return;const{orgAction:n,id:i}=t.dataset;if(n==="dismiss"){c.close();return}S(async()=>{n==="refresh"&&(await V(),await T()),n==="settings"&&Z(await m("read",{},!0)),n==="report"&&await W(),n==="next"&&await T(Y),n==="detail"&&q(await m("read",{id:i})),n==="new"&&E(),n==="dispatch"&&E(null,!0),n==="batch"&&await F(i),n==="delegate"&&E(f),n==="current"&&q(await m("read",{id:f.id})),n==="transition"&&X(i)})}),c.addEventListener("change",e=>{if(e.target.name==="report_unit"){S(()=>W(e.target.value));return}if(e.target.name==="direction")O=e.target.value;else if(e.target.name==="filter")M=e.target.value;else return;S(()=>T())}),c.addEventListener("submit",e=>{e.preventDefault();const{kind:t}=e.target.dataset,n=Object.fromEntries(new FormData(e.target,e.submitter));n.owner_id===""&&delete n.owner_id,S(async()=>{if(t==="search"){H=n.search.trim(),await T();return}if(t==="config"){const{operation:i,...l}=n;l.unit_id===""&&delete l.unit_id,Z(await m(i,l,!0),i);return}if(t==="create"){const i=[...e.target.querySelectorAll('input[name="target"]:checked')].map(o=>({id:o.dataset.request,target_id:o.value}));if(i.length<1||i.length>20)throw Error("Bir defada 1–20 farklı birim seçin.");delete n.target;const l=await m("create_batch",{...n,targets:i});u.branch||l.length>1?U(l):q(l[0]);return}q(await m(t,{id:f.id,version:f.version,...n}))})}),await S(async()=>{if(await V(),g)q(await m("read",{id:g}));else if(u.branch&&$){const e=await m("list",{direction:"outgoing",filter:"all",search:""});e.length?await F(e[0].id):E(null,!0)}else await T()}),k.hidden||(p.innerHTML=d("Tekrar dene","refresh"))}export{ie as openOrgRouting,B as statuses};
