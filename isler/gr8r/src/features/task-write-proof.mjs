function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}
export const sameValue = (a, b) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

// The database stamps times/authorship and creates numbers. A lost response is
// confirmed by stable new IDs or the actual changed values of existing tasks.
export function taskWriteProof(before, after) {
  const old = new Map(before.map((task) => [task.id, task]));
  return after.flatMap((task) => {
    const prior = old.get(task.id);
    if (!prior) return [{ id: task.id, created: true }];
    const fields = {};
    for (const key of new Set([...Object.keys(prior), ...Object.keys(task)])) {
      if (["id", "updated"].includes(key) || sameValue(prior[key], task[key]))
        continue;
      fields[key] = globalThis.structuredClone(task[key]);
    }
    return Object.keys(fields).length ? [{ id: task.id, fields }] : [];
  });
}
export function taskWriteConfirmed(proof, tasks) {
  if (!proof.length || !Array.isArray(tasks)) return false;
  const records = new Map(tasks.map((task) => [task.id, task]));
  return proof.every((change) => {
    const stored = records.get(change.id);
    return (
      !!stored &&
      (change.created ||
        Object.entries(change.fields).every(([key, value]) =>
          sameValue(stored[key], value),
        ))
    );
  });
}

export function prepareTaskEdit(original, current, requested) {
  if (!original || !current || original.id !== current.id)
    throw new Error("Görev artık bulunamıyor. Görev listesini yenileyin.");
  const patch = {};
  for (const [key, value] of Object.entries(requested)) {
    if (sameValue(value, original[key])) continue;
    if (
      !sameValue(current[key], original[key]) &&
      !sameValue(current[key], value)
    )
      throw new Error(
        "Düzenlediğiniz alan başka bir kullanıcı tarafından değiştirildi. Son kaydı açıp değişikliği tekrar uygulayın.",
      );
    patch[key] = value;
  }
  return patch;
}
