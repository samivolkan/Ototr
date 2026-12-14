(() => {
  const formId = 'film-brief-form';
  const inputNames = ['filmName', 'continuity', 'shotPlan'];

  function page() {
    return `<div class="grid g2">
      <form class="card grid" id="${formId}">
        <div>
          <div class="card-title">Pilot çekim brifi</div>
          <div class="card-sub">Alanlar tarayıcıda işlenir. Çalışmayı saklamak için brifi indirin.</div>
        </div>
        <div class="field">
          <label for="film-name">Proje adı</label>
          <input id="film-name" name="filmName" required maxlength="120">
        </div>
        <div class="field">
          <label for="film-continuity">Süreklilik referansları</label>
          <textarea id="film-continuity" name="continuity" rows="4" required maxlength="6000"
                    placeholder="Oyuncular, kıyafetler, araç, mekân ve renkler"></textarea>
        </div>
        <div class="field">
          <label for="film-shot-plan">Sahne ve çekim planı</label>
          <textarea id="film-shot-plan" name="shotPlan" rows="6" required maxlength="18000"
                    placeholder="Her planın süresi, kadrajı, hareketi ve repliği"></textarea>
        </div>
        <div class="field">
          <label for="film-duration">Pilot süresi</label>
          <select id="film-duration" name="pilotDuration">
            <option value="12">12 saniye</option>
            <option value="15">15 saniye</option>
            <option value="30">30 saniye</option>
          </select>
        </div>
        <div><button type="submit" class="btn primary">Brifi oluştur</button></div>
      </form>
      <section class="card grid" aria-labelledby="film-output-title">
        <div id="film-output-title" class="card-title">Üretim brifi</div>
        <div class="field">
          <textarea id="film-output" rows="17" readonly aria-labelledby="film-output-title"></textarea>
        </div>
        <div><button id="film-download" type="button" class="btn" disabled>Metin dosyasını indir</button></div>
        <div id="film-status" class="card-sub" role="status"></div>
        <div><a href="https://github.com/UnderleveledBuilder/awesome-short-drama-skills/tree/e57279646f16cdb1010594612c0a0e3e804921f3">Awesome Short Drama Skills kataloğu</a></div>
      </section>
    </div>`;
  }

  document.addEventListener('input', event => {
    if (event.target.form?.id !== formId) return;

    event.target.setCustomValidity('');
    document.getElementById('film-output').value = '';
    document.getElementById('film-download').disabled = true;
    document.getElementById('film-status').textContent = '';
  });

  document.addEventListener('submit', event => {
    const form = event.target;
    if (form.id !== formId) return;
    event.preventDefault();

    const fields = inputNames.map(name => form.elements.namedItem(name));
    for (const field of fields) {
      field.setCustomValidity(field.value.trim() ? '' : 'Bu alanı doldurun.');
    }
    if (!form.reportValidity()) return;

    const [name, continuity, shots] = fields.map(field => field.value.trim());
    const duration = form.elements.namedItem('pilotDuration').value;
    document.getElementById('film-output').value = [
      name,
      `PİLOT — ${duration} saniye, 9:16, 1080 × 1920, 24 fps`,
      `SÜREKLİLİK\n${continuity}`,
      `ÇEKİM PLANI\n${shots}`,
      'GÖRÜNTÜ VE SES\nPlanları ayrı hareketli çekimler olarak hazırla. Yüz, kıyafet, araç ve mekân sürekliliğini koru. Replikleri aynen kullan. Türkçe telaffuzu ve konuşan karakterin dudak hareketini kontrol et.',
      'KALİTE KONTROLÜ\nPlan geçişlerini, doğal oyunculuğu, ses seviyesini ve dikey kadrajı kontrol et. Pilot çıktıyı incelemeye sun.'
    ].join('\n\n');
    document.getElementById('film-download').disabled = false;
    document.getElementById('film-status').textContent = 'Üretim brifi hazır.';
  });

  document.addEventListener('click', event => {
    if (!event.target.closest('#film-download')) return;
    const output = document.getElementById('film-output').value;
    if (!output) return;

    const url = URL.createObjectURL(new Blob([output], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kisa-film-uretim-brifi.txt';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  window.OTOTR_KISA_FILM = { page };
})();
