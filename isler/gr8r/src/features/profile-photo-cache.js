// This cache deliberately has no dependency on the workspace store. Photos are
// separate records; tasks, CSV exports and saved views never contain image data.
const photos = new Map(),
  loaded = new Set(),
  waiting = new Set();
let reader, changed, timer;
export const profilePhoto = (id) =>
  photos.get(id) || { image: null, version: 0 };
export function photoImage(id) {
  if (reader && id && !loaded.has(id)) {
    waiting.add(id);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const ids = [...waiting];
      waiting.clear();
      void ensureProfilePhotos(ids);
    }, 25);
  }
  const image = profilePhoto(id).image;
  // Only locally re-encoded, bounded JPEGs can ever become an image source.
  return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image || "") &&
    image.length <= 100000
    ? `<img class="profile-photo-img" src="${image}" alt="" draggable="false" decoding="async">`
    : "";
}
export function cacheProfilePhoto(value) {
  if (value?.id) {
    const safe =
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value.image || "") &&
      value.image.length <= 100000;
    photos.set(value.id, {
      image: safe ? value.image : null,
      version: Number(value.version || 0),
    });
    loaded.add(value.id);
  }
}
export function configureProfilePhotos(read, onChange) {
  reader = read;
  changed = onChange;
}
export async function ensureProfilePhotos(ids, force = false) {
  if (!reader) return;
  const targets = [...new Set(ids.filter(Boolean))].filter(
    (id) => force || !loaded.has(id),
  );
  if (!targets.length) return;
  targets.forEach((id) => loaded.add(id));
  try {
    for (let i = 0; i < targets.length; i += 50) {
      const values = await reader(targets.slice(i, i + 50));
      values.forEach(cacheProfilePhoto);
    }
    changed?.();
  } catch {
    // Do not continually retry on every render. Opening the editor explicitly
    // retries, and retains a previously cached photo if the network is down.
  }
}
