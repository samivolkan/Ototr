// Demo only. Store file contents locally, never in the job or its event log.
const DB = 'ototr.isler.ops-files.v1';
const STORE = 'evidence';
const LIMIT = 5 * 1024 * 1024;
const scopeId = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const signatures = new Map([
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
]);

function fileKey(actorId, jobId, fileId) {
  if (
    ![actorId, jobId].every((id) => typeof id === 'string' && scopeId.test(id)) ||
    typeof fileId !== 'string' ||
    !uuid.test(fileId)
  ) {
    throw Error('Hesap, görev veya dosya bilgisi geçersiz. Görevi tekrar açın.');
  }
  return [actorId, jobId, fileId];
}

function fileName(name) {
  // Strip paths, control characters and bidirectional marks from the displayed name.
  const base =
    typeof name === 'string'
      ? name
          .split(/[/\\]/)
          .pop()
          .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '')
          .trim()
      : '';
  if (!base || /^\.+$/.test(base) || base.length > 180) {
    throw Error('Dosya adı boş olamaz ve 180 karakteri geçemez.');
  }
  return base;
}

async function validate(blob) {
  const signature = signatures.get(blob?.type);
  if (!(blob instanceof Blob) || !signature) throw Error('PNG, JPEG veya PDF dosyası seçin.');
  if (!blob.size || blob.size > LIMIT) throw Error('Dosya boş olamaz ve 5 MB sınırını aşamaz.');
  let header;
  try {
    header = new Uint8Array(await blob.slice(0, signature.length).arrayBuffer());
  } catch {
    throw Error('Dosya okunamadı. Dosyayı tekrar seçin.');
  }
  if (!signature.every((byte, i) => header[i] === byte)) {
    throw Error('Dosyanın içeriği belirtilen biçimle uyuşmuyor.');
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onblocked = () => {
      blocked = true;
      reject();
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function storage(mode, operation) {
  let db;
  try {
    db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = operation(tx.objectStore(STORE));
      // A successful request can still be rolled back, for example on quota errors.
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    throw Error('Tarayıcı dosya alanına erişilemedi. Depolama iznini ve boş alanı kontrol edin.');
  } finally {
    db?.close();
  }
}

export async function addEvidence(actorId, job, file, call) {
  if (!Number.isSafeInteger(job?.version) || job.version < 0 || typeof call !== 'function') {
    throw Error('Görev bilgisi eksik. Görevi yenileyip tekrar deneyin.');
  }
  if (!globalThis.crypto?.randomUUID) throw Error('Dosya eklemek için güvenli bir tarayıcı oturumu açın.');
  const { id, version } = job;
  const fileId = crypto.randomUUID();
  const key = fileKey(actorId, id, fileId);
  await validate(file);
  const metadata = { id: fileId, name: fileName(file.name), size: file.size, type: file.type };
  await storage('readwrite', (store) => store.add(file.slice(0, file.size, file.type), key));
  try {
    return await call('attach', { id, version, file: metadata });
  } catch (error) {
    try {
      await storage('readwrite', (store) => store.delete(key));
    } catch {
      throw Error('Ek göreve bağlanamadı ve yerel kopya silinemedi. Tarayıcı depolama izinlerini kontrol edin.');
    }
    throw error;
  }
}

async function readEvidence(actorId, job, fileId) {
  const key = fileKey(actorId, job?.id, fileId);
  const metadata = Array.isArray(job.evidence) && job.evidence.find((item) => item?.id === fileId);
  if (!metadata) throw Error('Bu görevde böyle bir dosya yok.');
  const blob = await storage('readonly', (store) => store.get(key));
  if (!blob) throw Error('Dosya bu tarayıcıda bulunamadı. Eklendiği cihaz ve demo hesabını kullanın.');
  if (metadata.type !== blob.type || metadata.size !== blob.size) {
    throw Error('Yerel dosya görevdeki kayıtla uyuşmuyor. Dosyayı yeniden ekleyin.');
  }
  await validate(blob);
  return { blob, name: fileName(metadata.name) };
}

export async function evidencePreview(actorId, job, fileId) {
  const { blob } = await readEvidence(actorId, job, fileId);
  if (!blob.type.startsWith('image/')) throw Error('Yalnızca PNG ve JPEG dosyaları önizlenebilir.');
  return blob;
}

export async function downloadEvidence(actorId, job, fileId) {
  const { blob, name } = await readEvidence(actorId, job, fileId);
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  try {
    link.href = url;
    const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
    const actual = name.split('.').pop().toLowerCase();
    link.download = actual === extension || (extension === 'jpg' && actual === 'jpeg') ? name : name + '.' + extension;
    link.hidden = true;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
