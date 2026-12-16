import { D, S, me, save } from "../core/store.js";
import { taskWriter } from "../core/task-permissions.mjs";
import { isMemberDemo } from "../data/member-demo.js";
import {
  flushWorkspace,
  reconcileCommandWrite,
  markWorkspaceClean,
} from "../erp-bridge.js";
import { render } from "../shell/render.js";
import { toast } from "../ui/toast.js";
const localDemo =
  isMemberDemo || new URLSearchParams(location.search).has("demo");

// New tasks are acknowledged before the form closes or success is announced.
// One local transaction at a time prevents double clicks and unsafe rollbacks.
export async function commitTaskWrite(change) {
  if (S.ui.commitBusy) return false;
  if (!taskWriter(me())) {
    toast("İzleyici veya pasif hesap görev oluşturamaz.", { kind: "err" });
    return false;
  }
  if (S.ui.offline || !navigator.onLine) {
    toast("Bağlantı yok. Görev kaydedilmedi; bağlantınızı kontrol edin.", {
      kind: "err",
    });
    return false;
  }
  const actor = D().me;
  let before,
    created = [];
  S.ui.commitBusy = true;
  try {
    if (!localDemo) await flushWorkspace();
    if (D().me !== actor)
      throw new Error("Görev kaydedilirken kullanıcı oturumu değişti.");
    before = structuredClone(D());
    const prior = new Set(before.tasks.map((t) => t.id));
    change();
    created = D()
      .tasks.filter((t) => !prior.has(t.id))
      .map((t) => t.id);
    render();
    if (localDemo) {
      if (!save())
        throw new Error(
          "Görev tarayıcıya kaydedilemedi. Formdaki bilgileriniz korundu.",
        );
    } else await flushWorkspace();
    return true;
  } catch (error) {
    if (before && D().me === actor) {
      S.data = before;
      if (!localDemo) {
        try {
          if (created.length && (await reconcileCommandWrite(created)))
            return true;
        } catch {
          /* Keep the form and stable local identity for an explicit retry. */
        }
        markWorkspaceClean();
      }
    }
    toast(
      error.message ||
        "Görev kaydedilemedi. Formdaki bilgilerinizi kontrol edip yeniden deneyin.",
      { kind: "err", ms: 9000 },
    );
    return false;
  } finally {
    S.ui.commitBusy = false;
    render();
  }
}
