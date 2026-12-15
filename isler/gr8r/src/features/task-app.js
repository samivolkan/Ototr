import { A } from '../actions/actions.js';
import { D, S, allTasks } from '../core/store.js';
import { isHostedDemo, isMemberDemo } from '../data/member-demo.js';
import { openModal } from '../overlays/modals.js';
import { toast } from '../ui/toast.js';
import './task-app.css';

let installPrompt;
const seen = new Set();
const seenKey = isHostedDemo ? 'ototr-task-demo-assignment-popups-v1' : 'ototr-task-assignment-popups-v1';
try {
  for (const id of JSON.parse(localStorage.getItem(seenKey) || '[]')) seen.add(id);
} catch { /* Storage can be disabled. */ }

if (isMemberDemo) document.querySelector('link[rel="manifest"]').href = isHostedDemo ? './public-task-demo.webmanifest' : './demo-task.webmanifest';
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
});
window.addEventListener('appinstalled', () => { installPrompt = null; });

export function registerTaskApp() {
  A.installTaskApp = async () => {
    const prompt = installPrompt;
    installPrompt = null;
    if (prompt) {
      try { await prompt.prompt(); return; }
      catch { /* Show the browser's manual installation steps. */ }
    }
    openModal({type:'installTaskApp'});
  };
}

export function notifyAssignedTasks() {
  if (S.ui.auth || !D().me) return;
  const fresh = allTasks().filter(t => t.assignee === D().me && t.creator !== D().me && t.status !== 'done' &&
    (isMemberDemo ? !t.id.startsWith('ornek-gorev-') : Math.max(t.created || 0,t.updated || 0) >= Date.now() - 86400000))
    .filter(t => !seen.has(D().me + ':' + t.id));
  if (!fresh.length) return;
  for (const task of fresh) seen.add(D().me + ':' + task.id);
  try { localStorage.setItem(seenKey, JSON.stringify([...seen].slice(-1000))); } catch { /* Keep in-memory deduplication. */ }
  const task = fresh.at(-1);
  const recipient = D().me;
  toast(fresh.length === 1 ? 'Yeni görev atandı · ' + task.title : fresh.length + ' yeni görev atandı', {
    action:'Göster', className:'task-assignment-toast', ms:12000, onAction:() => {
      if (D().me !== recipient) return;
      if (fresh.length === 1) A.openTask({dataset:{id:task.id}});
      else A.go({dataset:{r:'mytasks'}});
    },
  });
}
