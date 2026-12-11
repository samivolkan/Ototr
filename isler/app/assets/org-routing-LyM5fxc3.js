import{e as a,af as c}from"./erp-bridge-CsQxNRYm.js";/* empty css                    */const _={pending:"Kabul bekliyor",accepted:"İşlemde",declined:"Reddedildi",submitted:"Onay bekliyor",closed:"Kapandı",cancelled:"İptal",returned:"Düzeltme istendi"},D={create:"Atandı",accept:"Kabul et",decline:"Reddet",submit:"Sonucu teslim et",close:"Onayla ve kapat",cancel:"İptal et",return:"Düzeltmeye gönder",reassign:"Sorumluyu değiştir",note:"Not ekle"},H={create:"Atandı",accept:"Kabul edildi",decline:"Reddedildi",submit:"Teslim edildi",close:"Onaylandı ve kapandı",cancel:"İptal edildi",return:"Düzeltme istendi",reassign:"Sorumlu değişti",note:"Not eklendi",risk_escalated:"Güvenlik riski önceliği yükseltildi"},S={low:"Düşük",normal:"Normal",high:"Yüksek",urgent:"Acil"},T={headquarters:"Genel merkez",dealer:"Bayi",branch:"Şube",department:"Departman",team:"Ekip"},B=u=>u?new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeZone:"Europe/Istanbul"}).format(new Date(u)):"",o=(u,s,d="")=>`<button type="button" class="btn btn-secondary" data-org-action="${s}" data-id="${a(d)}">${u}</button>`,y=u=>u.map(s=>`<option value="${a(s.id)}">${a(s.path)} · ${a(T[s.kind])}</option>`).join("");async function Y(u){if(document.querySelector("#org-routing"))return;const s=document.createElement("dialog");s.id="org-routing",s.className="org-routing",s.setAttribute("aria-labelledby","org-routing-title"),s.innerHTML=`
    <header><h2 id="org-routing-title">Birimler arası işler</h2>${o("Kapat","dismiss")}</header>
    <p class="org-error" role="alert" hidden></p>
    <section class="org-body" aria-live="polite"><p>Görevler yükleniyor…</p></section>`,document.body.append(s),s.addEventListener("close",()=>s.remove(),{once:!0}),s.showModal();const d=s.querySelector(".org-body"),f=s.querySelector(".org-error");let p=[],x=!1,h="all",k="all",v="",w={},m,q=!1;async function g(e){if(!q){q=!0,f.hidden=!0,d.inert=!0,d.setAttribute("aria-busy","true");try{await e()}catch(t){f.textContent=t.message||"İşlem tamamlanamadı.",f.hidden=!1}finally{q=!1,d.inert=!1,d.removeAttribute("aria-busy")}}}async function b(e={},t=""){const n=await c("list",{direction:h,filter:k,search:v,...e});w=n.length===30?{before_at:n.at(-1).updated_at,before_id:n.at(-1).id}:{},d.innerHTML=`
      ${t?`<p role="status">${a(t)}</p>`:""}
      <form class="org-tools" data-kind="search">
        <label>Görev yönü
          <select name="direction">
            ${Object.entries({all:"Tümü",incoming:"Gelen",outgoing:"Giden"}).map(([i,r])=>`<option value="${i}" ${i===h?"selected":""}>${r}</option>`).join("")}
          </select>
        </label>
        <label>Durum
          <select name="filter">
            ${Object.entries({all:"Tümü",mine:"Sorumlu olduklarım",overdue:"Geciken",..._}).map(([i,r])=>`<option value="${i}" ${i===k?"selected":""}>${r}</option>`).join("")}
          </select>
        </label>
        <label>Görev ara<input name="search" value="${a(v)}" maxlength="160" type="search"></label>
        <button class="btn btn-secondary">Ara</button>
        ${o("Yenile","refresh")}
        ${p.some(i=>i.targets.length)?o("Yeni iş ata","new"):""}
      </form>
      ${p.length===0?"<p>ERP hesabınıza henüz bir görev birimi tanımlanmadı.</p>":""}
      ${x?o("Birimleri ve yetkileri yönet","settings"):""}
      ${p.some(i=>i.permission==="manage")?o("Birim iş yükü","report"):""}
      ${n.length===0?"<p>Bu görünümde görev yok.</p>":""}
      <ul class="org-list">${n.map(i=>`
        <li><button type="button" data-org-action="detail" data-id="${a(i.id)}">
          <strong>${a(i.title)}</strong>
          <span>${a(i.source_name)} → ${a(i.target_name)}</span>
          <span>${a(_[i.status])} · ${a(S[i.priority])} · ${B(i.due_on)}${i.overdue?" · Termin geçti":""}</span>
        </button></li>`).join("")}</ul>
      ${e.before_at?o("İlk sayfa","refresh"):""}
      ${w.before_at?o("Sonraki 30 görev","next"):""}`}async function L(){const[e,t]=await Promise.all([c("directory"),c("read",{},!0)]);p=e.sources,x=t.allowed===!0}async function E(e){const t=p.filter(r=>r.permission==="manage"),n=e??t.find(r=>r.kind==="headquarters")?.id??t[0]?.id,i=await c("report",{unit_id:n});d.innerHTML=`
      ${o("Listeye dön","refresh")}
      <h3>Birim iş yükü</h3>
      <label>Rapor kapsamı<select name="report_unit">${y(t)}</select></label>
      <ul class="org-report">${i.map(r=>`<li>
        <strong>${a(r.path)}</strong>
        <span>${r.pending} kabul bekliyor · ${r.in_progress} işlemde · ${r.submitted} onay bekliyor</span>
        <span>${r.closed} kapandı · ${r.stopped} reddedildi veya iptal edildi · ${r.overdue} gecikti</span>
      </li>`).join("")}</ul>`,d.querySelector('[name="report_unit"]').value=n}function G(e,t){const n=e.units.filter(l=>l.active),i=y(n),r=l=>e.units.find(A=>A.id===l)?.path;d.innerHTML=`
      ${o("Listeye dön","refresh")}
      <h3>Birimleri ve yetkileri yönet</h3>
      ${t?'<p role="status">Yapılandırma kaydedildi.</p>':""}
      <details ${!t||t==="create_unit"?"open":""}><summary>Birim oluştur</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="create_unit">
          <label>Birim adı<input name="name" maxlength="120" required></label>
          <label>Birim türü<select name="kind">${Object.entries(T).map(([l,A])=>`<option value="${l}">${A}</option>`).join("")}</select></label>
          <label>Üst birim<select name="unit_id"><option value="">Genel merkez için boş bırak</option>${i}</select></label>
          <button class="btn btn-primary">Birim oluştur</button>
        </form>
      </details>
      <details ${t==="rename_unit"?"open":""}><summary>Birim adını değiştir</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="rename_unit">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${y(e.units)}</select></label>
          <label>Yeni ad<input name="name" maxlength="120" required></label>
          <button class="btn btn-primary">Adı kaydet</button>
        </form>
      </details>
      <details ${t?.endsWith("_member")?"open":""}><summary>ERP hesabına birim yetkisi ver veya kaldır</summary>
        <form class="org-form" data-kind="config">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${y(e.units)}</select></label>
          <label>ERP e-posta adresi<input type="email" name="email" required></label>
          <label>Yetki<select name="permission">
            <option value="view">İzleyici</option><option value="dispatch">Atama ve yürütme</option><option value="manage">Birim yöneticisi</option>
          </select></label>
          <div class="org-tools">
            <button class="btn btn-primary" name="operation" value="grant_member">Yetkiyi kaydet</button>
            <button class="btn btn-secondary" name="operation" value="revoke_member">Yetkiyi kaldır</button>
          </div>
        </form>
        <ul aria-label="Mevcut üyelikler">${e.members.map(l=>`<li>${a(r(l.unit_id))} · ${a(l.name)} · ${a({view:"İzleyici",dispatch:"Atama ve yürütme",manage:"Birim yöneticisi"}[l.permission])}${l.active?"":" · Hesap pasif"}</li>`).join("")}</ul>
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
        <ul aria-label="Ek atama izinleri">${e.routes.map(l=>`<li>${a(r(l.source_id))} → ${a(r(l.target_id))}</li>`).join("")}</ul>
      </details>`}function $(e){m=e,d.innerHTML=`
      ${o("Listeye dön","refresh")}
      <h3>${a(e.title)}</h3>
      <p>${a(e.source_path)} → ${a(e.target_path)}</p>
      <p>${a(_[e.status])} · ${a(S[e.priority])} · Termin ${B(e.due_on)}</p>
      ${e.restricted?"<p>Kısıtlı erişim</p>":""}
      ${e.owner_name?`<p>Sorumlu · ${a(e.owner_name)}</p>`:""}
      <p class="org-text">${a(e.description)}</p>
      ${e.child_counts.total?`<p>Alt işler · ${e.child_counts.open} açık / ${e.child_counts.total} toplam</p>`:""}
      ${e.children.length?`<ul class="org-list" aria-label="Erişebildiğiniz alt işler">${e.children.map(t=>`<li>${o(a(t.title)+" · "+a(_[t.status]),"detail",t.id)}</li>`).join("")}</ul>`:""}
      <div class="org-tools">
        ${e.actions.map(t=>o(D[t],"transition",t)).join("")}
        ${e.can_delegate?o("Alt iş ata","delegate"):""}
      </div>
      <ol class="org-history" aria-label="İşlem geçmişi">${e.events.map(t=>`<li>${a(H[t.action])} · ${a(t.actor_name)} · ${B(t.occurred_at)}
          ${t.owner_name?`<p>Sorumlu · ${a(t.owner_name)}</p>`:""}
          ${t.note?`<p class="org-text">${a(t.note)}</p>`:""}</li>`).join("")}</ol>`}function z(e){const t=p.filter(r=>r.targets.length&&(!e||e.target_id===r.id));d.innerHTML=`
      ${o("Geri",e?"current":"refresh")}
      <h3>${e?"Alt iş ata":"Birimler arası iş ata"}</h3>
      <form class="org-form" data-kind="create">
        <label>Gönderen birim<select name="source_id" required>${y(t)}</select></label>
        <fieldset class="org-targets"><legend>Alıcı birimler</legend><div data-targets></div></fieldset>
        <label>Görev başlığı<input name="title" maxlength="160" required></label>
        <label>Beklenen sonuç ve açıklama<textarea name="description" rows="3" maxlength="5000"></textarea></label>
        <label>Termin<input name="due_on" type="date" required ${e?`max="${a(e.due_on)}"`:""}></label>
        <label>Öncelik<select name="priority">${Object.entries(S).map(([r,l])=>`<option value="${r}" ${r==="normal"?"selected":""}>${l}</option>`).join("")}</select></label>
        <label class="org-check"><input name="restricted" type="checkbox" value="true" ${e?.restricted?"checked disabled":""}>
          <span>Erişimi gönderen, sorumlu ve ilgili birim yöneticileriyle sınırla</span></label>
        ${e?`<input type="hidden" name="parent_id" value="${a(e.id)}">`:""}
        <button class="btn btn-primary" ${t.length?"":"disabled"}>Görevi ata</button>
      </form>`;const n=d.querySelector("form"),i=()=>{const r=t.find(l=>l.id===n.elements.source_id.value)?.targets??[];n.querySelector("[data-targets]").innerHTML=r.map(l=>`<label><input type="checkbox" name="target" value="${a(l.id)}" data-request="${crypto.randomUUID()}">
          <span>${a(l.path)} · ${a(T[l.kind])}</span></label>`).join("")};n.elements.source_id.addEventListener("change",i),i()}function M(e){const t=["decline","submit","return","cancel","reassign","note"].includes(e);d.innerHTML=`
      ${o("Geri","current")}
      <h3>${a(D[e])}</h3>
      <p>${a(m.title)}</p>
      <form class="org-form" data-kind="${a(e)}">
        ${["accept","reassign"].includes(e)?`<label>Sorumlu<select name="owner_id" ${e==="reassign"?"required":""}>
          <option value="">${e==="accept"?"Kendim":"Sorumluyu seçin"}</option>
          ${m.eligible_owners.map(n=>`<option value="${a(n.id)}">${a(n.name)}</option>`).join("")}
        </select></label>`:""}
        <label>${e==="submit"?"Sonuç ve kanıt açıklaması":"İşlem açıklaması"}
          <textarea name="note" rows="4" maxlength="5000" ${t?"required":""}></textarea>
        </label>
        <button class="btn btn-primary">İşlemi kaydet</button>
      </form>`}s.addEventListener("click",e=>{const t=e.target.closest("[data-org-action]");if(!t)return;const{orgAction:n,id:i}=t.dataset;if(n==="dismiss"){s.close();return}g(async()=>{n==="refresh"&&(await L(),await b()),n==="settings"&&G(await c("read",{},!0)),n==="report"&&await E(),n==="next"&&await b(w),n==="detail"&&$(await c("read",{id:i})),n==="new"&&z(),n==="delegate"&&z(m),n==="current"&&$(await c("read",{id:m.id})),n==="transition"&&M(i)})}),s.addEventListener("change",e=>{if(e.target.name==="report_unit"){g(()=>E(e.target.value));return}if(e.target.name==="direction")h=e.target.value;else if(e.target.name==="filter")k=e.target.value;else return;g(()=>b())}),s.addEventListener("submit",e=>{e.preventDefault();const{kind:t}=e.target.dataset,n=Object.fromEntries(new FormData(e.target,e.submitter));n.owner_id===""&&delete n.owner_id,g(async()=>{if(t==="search"){v=n.search.trim(),await b();return}if(t==="config"){const{operation:i,...r}=n;r.unit_id===""&&delete r.unit_id,G(await c(i,r,!0),i);return}if(t==="create"){const i=[...e.target.querySelectorAll('input[name="target"]:checked')].map(l=>({id:l.dataset.request,target_id:l.value}));if(i.length<1||i.length>20)throw Error("Bir defada 1–20 farklı birim seçin.");delete n.target;const r=await c("create_batch",{...n,targets:i});r.length===1?$(r[0]):(h="outgoing",k="all",v="",await b({},`${r.length} birime görev atandı.`));return}$(await c(t,{id:m.id,version:m.version,...n}))})}),await g(async()=>{await L(),u?$(await c("read",{id:u})):await b()}),f.hidden||(d.innerHTML=o("Tekrar dene","refresh"))}export{Y as openOrgRouting};
