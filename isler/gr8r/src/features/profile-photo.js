import { ic } from "../core/icons.js";
import { esc } from "../core/utils.js";
import { D, S, me, mem, canManageDemo } from "../core/store.js";
import { A, IN } from "../actions/actions.js";
import { openModal, closeModal } from "../overlays/modals.js";
import { render } from "../shell/render.js";
import { toast } from "../ui/toast.js";
import { isMemberDemo, isHostedDemo } from "../data/member-demo.js";
import { readProfilePhotos, writeProfilePhoto } from "../erp-bridge.js";
import {
  cacheProfilePhoto,
  configureProfilePhotos,
  ensureProfilePhotos,
  profilePhoto,
  photoImage,
} from "./profile-photo-cache.js";
import "./profile-photo.css";

const bitmaps = new WeakMap();
const demoNamespace = isHostedDemo ? "task" : "uyelik";
const canEdit = (id) =>
  !!id &&
  me()?.status === "active" &&
  (id === D().me ||
    (isMemberDemo && canManageDemo() && mem(id)?.status === "active"));
const active = () => {
  const m = S.ui.modals.at(-1);
  return m?.type === "profilePhoto" && m.actor === D().me && canEdit(m.id)
    ? m
    : null;
};
async function demoDatabase(run) {
  if (!window.indexedDB)
    throw new Error("Fotoğraf kaydı için tarayıcı depolamasına izin verin.");
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("ototr.employee-photos.v1", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("photos", { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error("Fotoğraf depolaması açılamadı."));
  });
  try {
    return await run(db);
  } finally {
    db.close();
  }
}
const requestValue = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
async function demoRead(ids) {
  return demoDatabase(async (db) => {
    const store = db.transaction("photos", "readonly").objectStore("photos");
    return Promise.all(
      ids.map(async (id) => ({
        id,
        ...((await requestValue(store.get(`${demoNamespace}/${id}`))) || {
          image: null,
          version: 0,
        }),
      })),
    );
  });
}
async function demoWrite(id, image, version) {
  return demoDatabase(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction("photos", "readwrite"),
          store = tx.objectStore("photos"),
          key = `${demoNamespace}/${id}`;
        let value,
          conflict = false;
        const req = store.get(key);
        req.onsuccess = () => {
          if (Number(req.result?.version || 0) !== version) {
            conflict = true;
            tx.abort();
            return;
          }
          value = { key, id, image, version: version + 1 };
          store.put(value);
        };
        tx.oncomplete = () => resolve(value);
        tx.onabort = tx.onerror = () =>
          reject(
            new Error(
              conflict
                ? "Fotoğraf başka bir sekmede değiştirildi. Kartı yeniden açın."
                : "Fotoğraf kaydedilemedi. Tarayıcı depolama alanını kontrol edin.",
            ),
          );
      }),
  );
}
function cropPhoto(c) {
  const bitmap = bitmaps.get(c);
  if (!bitmap) return;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bu tarayıcı fotoğrafı hazırlayamıyor.");
  const side = Math.min(bitmap.width, bitmap.height) / c.zoom;
  const x = ((bitmap.width - side) * c.x) / 100,
    y = ((bitmap.height - side) * c.y) / 100;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 384, 384);
  ctx.drawImage(bitmap, x, y, side, side, 0, 0, 384, 384);
  for (const quality of [0.88, 0.75, 0.6, 0.45]) {
    const image = canvas.toDataURL("image/jpeg", quality);
    if (image.length <= 100000) {
      c.candidate = image;
      return;
    }
  }
  throw new Error("Fotoğraf küçültülemedi. Daha sade bir görsel seçin.");
}
export function disposePhotoEditor(c) {
  bitmaps.get(c)?.close();
  bitmaps.delete(c);
}
export function profilePhotoButton(id, { camera = false } = {}) {
  if (!canEdit(id)) return "";
  const label = profilePhoto(id).image
    ? "Profil fotoğrafını değiştir"
    : "Profil fotoğrafı ekle";
  return `<button type="button" class="${camera ? "ep-photo-camera" : "btn btn-secondary btn-sm"}" data-a="profilePhotoOpen" data-id="${esc(id)}" aria-label="${label}" title="${label}">${ic("camera", camera ? 17 : 15)}${camera ? "" : label}</button>`;
}
export function registerProfilePhotos() {
  configureProfilePhotos(isMemberDemo ? demoRead : readProfilePhotos, render);
  void ensureProfilePhotos(D().members.map((m) => m.id));
  A.profilePhotoOpen = async (el) => {
    const id = el.dataset.id || D().me;
    if (!canEdit(id)) return;
    const c = {
      type: "profilePhoto",
      id,
      name: mem(id)?.name || me().name,
      actor: D().me,
      busy: true,
      loading: true,
      error: "",
      candidate: null,
      zoom: 1,
      x: 50,
      y: 50,
    };
    openModal(c);
    try {
      const rows = await (isMemberDemo
        ? demoRead([id])
        : readProfilePhotos([id]));
      if (active() !== c) return;
      const value = rows.find((p) => p.id === id);
      if (!value)
        throw new Error(
          "Bu profil fotoğrafını düzenleme yetkisi doğrulanamadı.",
        );
      cacheProfilePhoto(value);
      c.version = value.version;
    } catch (error) {
      if (active() === c)
        c.error = error.message || "Profil fotoğrafı alınamadı.";
    } finally {
      if (active() === c) {
        c.busy = false;
        c.loading = false;
        render();
      }
    }
  };
  A.profilePhotoChoose = () => {
    if (active() && !active().busy)
      document.querySelector("#profile-photo-file")?.click();
  };
  IN.profilePhotoFile = async (el) => {
    const c = active(),
      file = el.files?.[0];
    if (!c || c.busy || !file) return;
    el.value = "";
    c.error = "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      c.error = "JPG, PNG veya WebP biçiminde bir fotoğraf seçin.";
      render();
      return;
    }
    if (!file.size || file.size > 5 * 1024 * 1024) {
      c.error = "Fotoğraf 5 MB veya daha küçük olmalı.";
      render();
      return;
    }
    c.busy = true;
    render();
    let bitmap;
    try {
      bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      if (
        !bitmap.width ||
        !bitmap.height ||
        bitmap.width * bitmap.height > 25000000
      )
        throw new Error(
          "Fotoğraf en fazla 25 megapiksel olmalı. Daha küçük bir görsel seçin.",
        );
      if (active() !== c) {
        bitmap.close();
        return;
      }
      disposePhotoEditor(c);
      bitmaps.set(c, bitmap);
      Object.assign(c, { zoom: 1, x: 50, y: 50, remove: false });
      cropPhoto(c);
    } catch (error) {
      bitmap?.close();
      if (active() === c)
        c.error = error.message?.includes("Fotoğraf")
          ? error.message
          : "Görsel açılamadı. Geçerli bir JPG, PNG veya WebP dosyası seçin.";
    } finally {
      if (active() === c) {
        c.busy = false;
        render();
      }
    }
  };
  IN.profilePhotoCrop = (el) => {
    const c = active();
    if (!c || c.busy || !["x", "y", "zoom"].includes(el.name)) return;
    c[el.name] = Number(el.value);
    try {
      cropPhoto(c);
      const img = document.querySelector("#profile-photo-preview img");
      if (img) img.src = c.candidate;
    } catch (error) {
      c.error = error.message;
      render();
    }
  };
  A.profilePhotoRemove = () => {
    const c = active();
    if (c && !c.busy) {
      c.remove = true;
      c.candidate = null;
      c.error = "";
      render();
    }
  };
  A.profilePhotoKeep = () => {
    const c = active();
    if (c && !c.busy) {
      c.remove = false;
      render();
    }
  };
  A.profilePhotoSave = async () => {
    const c = active();
    if (!c || c.busy || c.version == null || (!c.remove && !c.candidate))
      return;
    const image = c.remove ? null : c.candidate;
    c.busy = true;
    c.error = "";
    render();
    try {
      const value = isMemberDemo
        ? await demoWrite(c.id, image, c.version)
        : await writeProfilePhoto(c.id, image, c.version);
      if (active() !== c) return;
      cacheProfilePhoto(value);
      c.busy = false;
      closeModal();
      toast(
        image ? "Profil fotoğrafı kaydedildi." : "Profil fotoğrafı kaldırıldı.",
        { kind: "ok" },
      );
    } catch (error) {
      if (active() === c)
        c.error =
          error.message ||
          "Fotoğraf kaydedilemedi. Önceki fotoğrafınız korundu.";
    } finally {
      if (active() === c) {
        c.busy = false;
        render();
      }
    }
  };
}
export function profilePhotoHtml(c) {
  if (active() !== c)
    return '<div class="modal-b">Profil fotoğrafı düzenleme yetkisi bulunamadı.</div>';
  const previous = profilePhoto(c.id).image;
  const image = c.remove ? "" : c.candidate || previous;
  const initials = c.name
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("");
  return `<div class="modal-h"><div><h2 id="mt-profilePhoto">Profil fotoğrafı</h2><p>${esc(c.name)}</p></div><button class="ibtn" data-a="closeModal" ${c.busy ? "disabled" : ""} aria-label="Fotoğraf düzenlemeyi kapat">${ic("x", 18)}</button></div>
  <div class="modal-b pp-scroll"><fieldset class="pp-body" ${c.busy ? 'disabled aria-busy="true"' : ""}>
  ${c.error ? `<p class="pp-error" role="alert">${esc(c.error)}</p>` : ""}
  <div class="pp-preview" id="profile-photo-preview">${image ? `<img class="profile-photo-img" src="${image}" alt="Seçilen profil fotoğrafı">` : `<span>${esc(initials)}</span>`}</div>
  <input type="file" id="profile-photo-file" data-in="profilePhotoFile" accept="image/jpeg,image/png,image/webp" hidden aria-label="Profil fotoğrafı dosyası">
  <button type="button" class="btn btn-secondary" data-a="profilePhotoChoose">${ic("upload", 16)}${previous || c.candidate ? "Farklı fotoğraf seç" : "Fotoğraf seç"}</button>
  <p class="hint">JPG, PNG veya WebP · En fazla 5 MB<br>Fotoğrafınızı önizlemede ayarlayıp kaydedin.</p>
  ${
    c.candidate && !c.remove
      ? `<div class="pp-crop">${[
          ["zoom", "Yakınlaştır", 1, 3, 0.05],
          ["x", "Yatay konum", 0, 100, 1],
          ["y", "Dikey konum", 0, 100, 1],
        ]
          .map(
            ([key, label, min, max, step]) =>
              `<label for="pp-${key}">${label}<input id="pp-${key}" type="range" name="${key}" min="${min}" max="${max}" step="${step}" value="${c[key]}" data-in="profilePhotoCrop"></label>`,
          )
          .join("")}</div>`
      : ""
  }
  ${c.remove ? '<p class="pp-note">Kaydettiğinizde fotoğraf kaldırılacak ve adınızın baş harfleri görünecek.</p><button class="btn btn-secondary btn-sm" data-a="profilePhotoKeep">Kaldırmaktan vazgeç</button>' : previous ? `<button class="btn btn-ghost btn-sm" data-a="profilePhotoRemove">${ic("trash-2", 14)}Fotoğrafı kaldır</button>` : ""}
  ${isMemberDemo ? '<p class="hint pp-local">Bu demo fotoğrafı bu tarayıcıda saklanır.</p>' : ""}
  </fieldset></div><div class="modal-f"><button class="btn btn-secondary" data-a="closeModal" ${c.busy ? "disabled" : ""}>Vazgeç</button><span class="sp"></span><button class="btn btn-primary" data-a="profilePhotoSave" ${c.busy || c.version == null || (!c.candidate && !c.remove) ? "disabled" : ""}>${ic(c.busy ? "loader-circle" : "check", 16)}${c.loading ? "Yükleniyor…" : c.busy ? "İşleniyor…" : "Kaydet"}</button></div>`;
}

export { photoImage };
