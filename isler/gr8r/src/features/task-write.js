import {assertErpClientTransitions} from './erp-task-view.mjs';
import {assertAccountDirectoryEdits} from './account-directory.mjs';
import { D, S, me, save } from "../core/store.js";
import { taskWriter } from "../core/task-permissions.mjs";
import { isMemberDemo } from "../data/member-demo.js";
import {
  flushWorkspace,
  reconcileTaskWrite,
  markWorkspaceClean,
} from "../erp-bridge.js";
import { render } from "../shell/render.js";
import { toast } from "../ui/toast.js";
import { taskWriteProof } from "./task-write-proof.mjs";
import { assertLifecycleEdits } from './task-lifecycle.mjs';
const localDemo =
  isMemberDemo || new URLSearchParams(location.search).has("demo");

// Task writes are acknowledged before the form closes or success is announced.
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
    proof = [];
  S.ui.commitBusy = true;
  try {
    if (!localDemo) await flushWorkspace();
    if (D().me !== actor)
      throw new Error("Görev kaydedilirken kullanıcı oturumu değişti.");
    before = structuredClone(D());
    change();
    assertLifecycleEdits(before,D());
    if(!new URLSearchParams(location.search).has('demo')){assertErpClientTransitions(before.tasks,D().tasks);assertAccountDirectoryEdits(before.members,D().members);}
    proof = taskWriteProof(before.tasks, D().tasks);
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
          if (proof.length && (await reconcileTaskWrite(proof))) return true;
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
