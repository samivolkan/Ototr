const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const object = (x) => x && typeof x === "object" && !Array.isArray(x);
export class WorkspaceConflict extends Error {
  constructor(path) {
    super(
      "Aynı alan başka bir kullanıcı tarafından değiştirildi. Son kaydı yenileyip değişikliği tekrar uygulayın.",
    );
    this.name = "WorkspaceConflict";
    this.path = path;
  }
}
export function mergeWorkspaceEdits(base, local, remote, path = "") {
  if (same(local, base)) return globalThis.structuredClone(remote);
  if (same(remote, base) || same(local, remote))
    return globalThis.structuredClone(local);
  if (
    /\.(updated|last)$/.test(path) &&
    typeof local === "number" &&
    typeof remote === "number"
  )
    return Math.max(local, remote);
  if (Array.isArray(local) && Array.isArray(remote) && Array.isArray(base)) {
    const all = [...base, ...local, ...remote];
    if (all.every((x) => object(x) && typeof x.id === "string")) {
      const before = new Map(base.map((x) => [x.id, x])),
        mine = new Map(local.map((x) => [x.id, x])),
        theirs = new Map(remote.map((x) => [x.id, x]));
      const ids = [
        ...new Set([...remote.map((x) => x.id), ...local.map((x) => x.id)]),
      ];
      return ids
        .map((id) =>
          mergeWorkspaceEdits(
            before.get(id),
            mine.get(id),
            theirs.get(id),
            `${path}[${id}]`,
          ),
        )
        .filter((x) => x !== undefined);
    }
    if (all.every((x) => typeof x === "string")) {
      const old = new Set(base),
        mine = new Set(local),
        theirs = new Set(remote);
      return [...new Set([...remote, ...local])].filter(
        (x) => !old.has(x) || (mine.has(x) && theirs.has(x)),
      );
    }
    throw new WorkspaceConflict(path);
  }
  if (object(local) && object(remote) && (object(base) || base === undefined)) {
    const result = {};
    for (const key of new Set([
      ...Object.keys(base || {}),
      ...Object.keys(local),
      ...Object.keys(remote),
    ])) {
      const value = mergeWorkspaceEdits(
        base?.[key],
        local[key],
        remote[key],
        path ? `${path}.${key}` : key,
      );
      if (value !== undefined) result[key] = value;
    }
    return result;
  }
  throw new WorkspaceConflict(path);
}
