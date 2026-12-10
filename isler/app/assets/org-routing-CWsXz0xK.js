import{e as a,af as c}from"./erp-bridge-D5KGSjoD.js";const k={pending:"Kabul bekliyor",accepted:"İşlemde",declined:"Reddedildi",submitted:"Onay bekliyor",closed:"Kapandı",cancelled:"İptal",returned:"Düzeltme istendi"},G={create:"Atandı",accept:"Kabul et",decline:"Reddet",submit:"Sonucu teslim et",close:"Onayla ve kapat",cancel:"İptal et",return:"Düzeltmeye gönder",reassign:"Sorumluyu değiştir",note:"Not ekle"},M={create:"Atandı",accept:"Kabul edildi",decline:"Reddedildi",submit:"Teslim edildi",close:"Onaylandı ve kapandı",cancel:"İptal edildi",return:"Düzeltme istendi",reassign:"Sorumlu değişti",note:"Not eklendi"},A={low:"Düşük",normal:"Normal",high:"Yüksek",urgent:"Acil"},B={headquarters:"Genel merkez",dealer:"Bayi",branch:"Şube",department:"Departman",team:"Ekip"},S=s=>s?new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeZone:"Europe/Istanbul"}).format(new Date(s)):"",d=(s,o,m="")=>`<button type="button" class="btn btn-secondary" data-org-action="${o}" data-id="${a(m)}">${s}</button>`,$=s=>s.map(o=>`<option value="${a(o.id)}">${a(o.path)} · ${a(B[o.kind])}</option>`).join("");async function O(){if(document.querySelector("#org-routing"))return;const s=document.createElement("dialog");s.id="org-routing",s.className="org-routing",s.setAttribute("aria-labelledby","org-routing-title"),s.innerHTML=`
    <header><h2 id="org-routing-title">Birimler arası işler</h2>${d("Kapat","dismiss")}</header>
    <p class="org-error" role="alert" hidden></p>
    <section class="org-body" aria-live="polite"><p>Görevler yükleniyor…</p></section>`,document.body.append(s),s.addEventListener("close",()=>s.remove(),{once:!0}),s.showModal();const o=s.querySelector(".org-body"),m=s.querySelector(".org-error");let p=[],T=!1,y="all",f="all",h="",_={},u,w=!1;async function g(e){if(!w){w=!0,m.hidden=!0,o.inert=!0,o.setAttribute("aria-busy","true");try{await e()}catch(t){m.textContent=t.message||"İşlem tamamlanamadı.",m.hidden=!1}finally{w=!1,o.inert=!1,o.removeAttribute("aria-busy")}}}async function b(e={},t=""){const n=await c("list",{direction:y,filter:f,search:h,...e});_=n.length===30?{before_at:n.at(-1).updated_at,before_id:n.at(-1).id}:{},o.innerHTML=`
      ${t?`<p role="status">${a(t)}</p>`:""}
      <form class="org-tools" data-kind="search">
        <label>Görev yönü
          <select name="direction">
            ${Object.entries({all:"Tümü",incoming:"Gelen",outgoing:"Giden"}).map(([i,r])=>`<option value="${i}" ${i===y?"selected":""}>${r}</option>`).join("")}
          </select>
        </label>
        <label>Durum
          <select name="filter">
            ${Object.entries({all:"Tümü",mine:"Sorumlu olduklarım",overdue:"Geciken",...k}).map(([i,r])=>`<option value="${i}" ${i===f?"selected":""}>${r}</option>`).join("")}
          </select>
        </label>
        <label>Görev ara<input name="search" value="${a(h)}" maxlength="160" type="search"></label>
        <button class="btn btn-secondary">Ara</button>
        ${d("Yenile","refresh")}
        ${p.some(i=>i.targets.length)?d("Yeni iş ata","new"):""}
      </form>
      ${p.length===0?"<p>ERP hesabınıza henüz bir görev birimi tanımlanmadı.</p>":""}
      ${T?d("Birimleri ve yetkileri yönet","settings"):""}
      ${p.some(i=>i.permission==="manage")?d("Birim iş yükü","report"):""}
      ${n.length===0?"<p>Bu görünümde görev yok.</p>":""}
      <ul class="org-list">${n.map(i=>`
        <li><button type="button" data-org-action="detail" data-id="${a(i.id)}">
          <strong>${a(i.title)}</strong>
          <span>${a(i.source_name)} → ${a(i.target_name)}</span>
          <span>${a(k[i.status])} · ${a(A[i.priority])} · ${S(i.due_on)}${i.overdue?" · Termin geçti":""}</span>
        </button></li>`).join("")}</ul>
      ${e.before_at?d("İlk sayfa","refresh"):""}
      ${_.before_at?d("Sonraki 30 görev","next"):""}`}async function x(){const[e,t]=await Promise.all([c("directory"),c("read",{},!0)]);p=e.sources,T=t.allowed===!0}async function L(e){const t=p.filter(r=>r.permission==="manage"),n=e??t[0]?.id,i=await c("report",{unit_id:n});o.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>Birim iş yükü</h3>
      <label>Rapor kapsamı<select name="report_unit">${$(t)}</select></label>
      <ul class="org-report">${i.map(r=>`<li>
        <strong>${a(r.path)}</strong>
        <span>${r.pending} kabul bekliyor · ${r.in_progress} işlemde · ${r.submitted} onay bekliyor</span>
        <span>${r.closed} kapandı · ${r.stopped} reddedildi veya iptal edildi · ${r.overdue} gecikti</span>
      </li>`).join("")}</ul>`,o.querySelector('[name="report_unit"]').value=n}function E(e,t){const n=e.units.filter(l=>l.active),i=$(n),r=l=>e.units.find(q=>q.id===l)?.path;o.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>Birimleri ve yetkileri yönet</h3>
      ${t?'<p role="status">Yapılandırma kaydedildi.</p>':""}
      <details ${!t||t==="create_unit"?"open":""}><summary>Birim oluştur</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="create_unit">
          <label>Birim adı<input name="name" maxlength="120" required></label>
          <label>Birim türü<select name="kind">${Object.entries(B).map(([l,q])=>`<option value="${l}">${q}</option>`).join("")}</select></label>
          <label>Üst birim<select name="unit_id"><option value="">Genel merkez için boş bırak</option>${i}</select></label>
          <button class="btn btn-primary">Birim oluştur</button>
        </form>
      </details>
      <details ${t==="rename_unit"?"open":""}><summary>Birim adını değiştir</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="rename_unit">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${$(e.units)}</select></label>
          <label>Yeni ad<input name="name" maxlength="120" required></label>
          <button class="btn btn-primary">Adı kaydet</button>
        </form>
      </details>
      <details ${t?.endsWith("_member")?"open":""}><summary>ERP hesabına birim yetkisi ver veya kaldır</summary>
        <form class="org-form" data-kind="config">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${$(e.units)}</select></label>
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
      </details>`}function v(e){u=e,o.innerHTML=`
      ${d("Listeye dön","refresh")}
      <h3>${a(e.title)}</h3>
      <p>${a(e.source_path)} → ${a(e.target_path)}</p>
      <p>${a(k[e.status])} · ${a(A[e.priority])} · Termin ${S(e.due_on)}</p>
      ${e.restricted?"<p>Kısıtlı erişim</p>":""}
      ${e.owner_name?`<p>Sorumlu · ${a(e.owner_name)}</p>`:""}
      <p class="org-text">${a(e.description)}</p>
      ${e.child_counts.total?`<p>Alt işler · ${e.child_counts.open} açık / ${e.child_counts.total} toplam</p>`:""}
      ${e.children.length?`<ul class="org-list" aria-label="Erişebildiğiniz alt işler">${e.children.map(t=>`<li>${d(a(t.title)+" · "+a(k[t.status]),"detail",t.id)}</li>`).join("")}</ul>`:""}
      <div class="org-tools">
        ${e.actions.map(t=>d(G[t],"transition",t)).join("")}
        ${e.can_delegate?d("Alt iş ata","delegate"):""}
      </div>
      <ol class="org-history" aria-label="İşlem geçmişi">${e.events.map(t=>`<li>${a(M[t.action])} · ${a(t.actor_name)} · ${S(t.occurred_at)}
          ${t.owner_name?`<p>Sorumlu · ${a(t.owner_name)}</p>`:""}
          ${t.note?`<p class="org-text">${a(t.note)}</p>`:""}</li>`).join("")}</ol>`}function z(e){const t=p.filter(r=>r.targets.length&&(!e||e.target_id===r.id));o.innerHTML=`
      ${d("Geri",e?"current":"refresh")}
      <h3>${e?"Alt iş ata":"Birimler arası iş ata"}</h3>
      <form class="org-form" data-kind="create">
        <label>Gönderen birim<select name="source_id" required>${$(t)}</select></label>
        <fieldset class="org-targets"><legend>Alıcı birimler</legend><div data-targets></div></fieldset>
        <label>Görev başlığı<input name="title" maxlength="160" required></label>
        <label>Beklenen sonuç ve açıklama<textarea name="description" rows="3" maxlength="5000"></textarea></label>
        <label>Termin<input name="due_on" type="date" required ${e?`max="${a(e.due_on)}"`:""}></label>
        <label>Öncelik<select name="priority">${Object.entries(A).map(([r,l])=>`<option value="${r}" ${r==="normal"?"selected":""}>${l}</option>`).join("")}</select></label>
        <label class="org-check"><input name="restricted" type="checkbox" value="true" ${e?.restricted?"checked disabled":""}>
          <span>Erişimi gönderen, sorumlu ve ilgili birim yöneticileriyle sınırla</span></label>
        ${e?`<input type="hidden" name="parent_id" value="${a(e.id)}">`:""}
        <button class="btn btn-primary" ${t.length?"":"disabled"}>Görevi ata</button>
      </form>`;const n=o.querySelector("form"),i=()=>{const r=t.find(l=>l.id===n.elements.source_id.value)?.targets??[];n.querySelector("[data-targets]").innerHTML=r.map(l=>`<label><input type="checkbox" name="target" value="${a(l.id)}" data-request="${crypto.randomUUID()}">
          <span>${a(l.path)} · ${a(B[l.kind])}</span></label>`).join("")};n.elements.source_id.addEventListener("change",i),i()}function D(e){const t=["decline","submit","return","cancel","reassign","note"].includes(e);o.innerHTML=`
      ${d("Geri","current")}
      <h3>${a(G[e])}</h3>
      <p>${a(u.title)}</p>
      <form class="org-form" data-kind="${a(e)}">
        ${["accept","reassign"].includes(e)?`<label>Sorumlu<select name="owner_id" ${e==="reassign"?"required":""}>
          <option value="">${e==="accept"?"Kendim":"Sorumluyu seçin"}</option>
          ${u.eligible_owners.map(n=>`<option value="${a(n.id)}">${a(n.name)}</option>`).join("")}
        </select></label>`:""}
        <label>${e==="submit"?"Sonuç ve kanıt açıklaması":"İşlem açıklaması"}
          <textarea name="note" rows="4" maxlength="5000" ${t?"required":""}></textarea>
        </label>
        <button class="btn btn-primary">İşlemi kaydet</button>
      </form>`}s.addEventListener("click",e=>{const t=e.target.closest("[data-org-action]");if(!t)return;const{orgAction:n,id:i}=t.dataset;if(n==="dismiss"){s.close();return}g(async()=>{n==="refresh"&&(await x(),await b()),n==="settings"&&E(await c("read",{},!0)),n==="report"&&await L(),n==="next"&&await b(_),n==="detail"&&v(await c("read",{id:i})),n==="new"&&z(),n==="delegate"&&z(u),n==="current"&&v(await c("read",{id:u.id})),n==="transition"&&D(i)})}),s.addEventListener("change",e=>{if(e.target.name==="report_unit"){g(()=>L(e.target.value));return}if(e.target.name==="direction")y=e.target.value;else if(e.target.name==="filter")f=e.target.value;else return;g(()=>b())}),s.addEventListener("submit",e=>{e.preventDefault();const{kind:t}=e.target.dataset,n=Object.fromEntries(new FormData(e.target,e.submitter));n.owner_id===""&&delete n.owner_id,g(async()=>{if(t==="search"){h=n.search.trim(),await b();return}if(t==="config"){const{operation:i,...r}=n;r.unit_id===""&&delete r.unit_id,E(await c(i,r,!0),i);return}if(t==="create"){const i=[...e.target.querySelectorAll('input[name="target"]:checked')].map(l=>({id:l.dataset.request,target_id:l.value}));if(i.length<1||i.length>20)throw Error("Bir defada 1–20 farklı birim seçin.");delete n.target;const r=await c("create_batch",{...n,targets:i});r.length===1?v(r[0]):(y="outgoing",f="all",h="",await b({},`${r.length} birime görev atandı.`));return}v(await c(t,{id:u.id,version:u.version,...n}))})}),await g(async()=>{await x(),await b()}),m.hidden||(o.innerHTML=d("Tekrar dene","refresh"))}export{O as openOrgRouting};
