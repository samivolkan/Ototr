import { esc } from '../core/utils.js';
import { taskProofAction } from '../erp-bridge.js';

export async function openTaskProof(kind, id, onUpload) {
  const state = await taskProofAction(kind, id, 'list');
  const dialog = document.createElement('dialog');
  dialog.className = 'org-routing';
  dialog.setAttribute('aria-label', 'Kanıt dosyaları');
  dialog.innerHTML = `<div style="padding:20px">
    <h3>Kanıt dosyaları</h3>
    <p>${state.required ? 'Kapanış için güncel kanıt ve bağımsız yönetici onayı gerekir.' : 'Bu görevde dosya yükleme zorunluluğu yok.'}</p>
    <ul>${state.files.map(file => `<li><button type="button" class="btn" data-file="${esc(file.id)}">${esc(file.name)} indir</button></li>`).join('')}</ul>
    ${state.can_upload ? '<form><label>Kanıt dosyası (en fazla 1 MB)<input type="file" required accept=".pdf,.png,.jpg,.jpeg,.txt"></label><button class="btn" type="submit">Kanıt yükle</button></form>' : ''}
    <p role="status"></p><button type="button" class="btn" data-dismiss>Kapat</button></div>`;
  const status = dialog.querySelector('[role=status]');
  dialog.querySelector('[data-dismiss]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.addEventListener('click', async event => {
    const button = event.target.closest('[data-file]');
    if (!button) return;
    button.disabled = true;
    try {
      const file = await taskProofAction(kind, id, 'download', { id: button.dataset.file });
      const bytes = Uint8Array.from(atob(file.content), char => char.charCodeAt(0));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
  dialog.querySelector('form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const file = event.target.querySelector('input').files[0];
    if (!file?.size || file.size > 1048576) {
      status.textContent = '1 MB veya daha küçük, boş olmayan bir dosya seçin.';
      return;
    }
    event.submitter.disabled = true;
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(Error('Dosya okunamadı.'));
        reader.readAsDataURL(file);
      });
      const uploaded = await taskProofAction(kind, id, 'upload', { name: file.name, mime: file.type, content: base64 });
      dialog.close();
      onUpload?.(uploaded);
    } catch (error) { status.textContent = error.message; }
    finally { event.submitter.disabled = false; }
  });
  document.body.append(dialog);
  dialog.showModal();
}
