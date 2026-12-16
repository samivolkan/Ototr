// Synthetic accounts reproduce the live role/scope distribution observed on
// 16 December 2026. No real account IDs, credentials or personnel data are used.
export const TASK_TEST_ROSTER = [
  ["CEO", 1, null],
  ["GENERAL_MANAGER", 2, null],
  ["CRM_AGENT", 1, null],
  ["FINANCE", 2, null],
  ["FRANCHISE_SALES", 1, null],
  ["HR", 1, null],
  ["OPERATIONS", 1, null],
  ["BRANCH_MANAGER", 2, "20000000-0000-0000-0000-000000000001"],
  ["INSPECTION_TECHNICIAN", 3, "20000000-0000-0000-0000-000000000001"],
  ["OPERATIONS", 2, "20000000-0000-0000-0000-000000000001"],
  ["RECEPTION_STAFF", 1, "20000000-0000-0000-0000-000000000001"],
  ["BRANCH_MANAGER", 1, "20000000-0000-0000-0000-000000000003"],
]
  .flatMap(([role, count, branch]) =>
    Array.from({ length: count }, (_, i) => ({ role, branch, index: i + 1 })),
  )
  .map((r, i) => ({
    ...r,
    actor: `roster${i + 1}`,
    id: `31000000-0000-0000-0000-${String(i + 1).padStart(12, "0")}`,
    name: `Test ${r.role} ${r.branch ? "Şube" : "Merkez"} ${r.index}`,
  }));

export async function seedTaskTestRoster(db, actors) {
  for (const p of TASK_TEST_ROSTER) {
    actors[p.actor] = p.id;
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      p.id,
      p.actor + "@example.invalid",
    ]);
    await db.query(
      "insert into public.app_users(id,auth_user_id,branch_id,full_name,email,role,is_active) values($1,$1,$2,$3,$4,$5,true)",
      [p.id, p.branch, p.name, p.actor + "@example.invalid", p.role],
    );
  }
}
