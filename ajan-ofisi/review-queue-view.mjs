const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function reviewQueuePanel(snapshot){
 if(!snapshot?.known)return '<section class="station-jobs"><h3>Yorum takibi</h3><p>Canlı yorum kaynağı doğrulanamadı. Bu, bekleyen iş olmadığı anlamına gelmez.</p></section>';
 const rows=snapshot.rows,automatic=rows.filter(r=>r.group==='monitoring'||['publish_unknown','preparing','publishing'].includes(r.status)),action=rows.filter(r=>!automatic.includes(r));
 const section=(title,items)=>`<h4>${title} · ${items.length}</h4>${items.slice(0,4).map(r=>`<button data-coordinator-review="${esc(r.recordId)}"><strong>${esc(r.title)}</strong><span>${esc(r.state)}</span><small>${esc(r.waiting)}</small></button>`).join('')}${items.length>4?`<p>+${items.length-4} kayıt · Tümünü geniş ekranda inceleyin.</p>`:''}`;
 return `<section class="station-jobs" aria-label="Canlı yorum takibi"><h3>Yorum takibi · ${rows.length}</h3><p class="station-source">Son kontrol ${new Date(snapshot.checked).toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul'})} · 30 saniyede yenilenir</p>${rows.length?section('Koordinatör aksiyonu bekleyen',action)+section('Otomatik doğrulama takibinde',automatic):'<p>Kaynak doğrulandı. Bekleyen yorum işi yok.</p>'}<button data-coordinator-inbox>Tüm yorumları ve bekleyen işleri aç →</button></section>`;
}
