import './task2-login.css';
/* =====================================================================
   ENTRY: styles, then every module in dependency order (several register
   global listeners or add handlers to the action table when they load), then boot.
   ===================================================================== */
import './styles/index.css';
import './features/mobile-workspace.css';
import {applyMobileMode} from './features/mobile-mode.js';
import {registerErpTaskFlow} from './features/erp-task-flow.js';
import {registerHrAccountIntegration} from './features/hr-account-integration.js';
import {registerMobileWorkspace} from './features/mobile-actions.js';
import './i18n-tr.js';
import './core/utils.js';
import './core/icons.js';
import './core/constants.js';
import './data/seed.js';
import './core/store.js';
import './ui/helpers.js';
import './core/theme.js';
import './ui/toast.js';
import './ui/select.js';
import './shell/render.js';
import './shell/layout.js';
import './shell/skeletons.js';
import './shell/view-engine.js';
import './components/task-list.js';
import './pages/home.js';
import './pages/overview.js';
import './pages/my-tasks.js';
import './pages/tasks.js';
import './pages/inbox.js';
import './pages/notifications.js';
import './pages/favorites.js';
import './pages/projects.js';
import './pages/members.js';
import './pages/activity.js';
import './pages/search.js';
import './pages/errors.js';
import './pages/project.js';
import './views/project-overview.js';
import './views/board.js';
import './views/table.js';
import './views/calendar.js';
import './views/timeline.js';
import './views/files.js';
import './overlays/drawer.js';
import './overlays/modals.js';
import './overlays/popovers.js';
import './overlays/context-menu.js';
import './overlays/palette.js';
import './pages/settings.js';
import './pages/auth.js';
import './pages/design-system.js';
import './actions/actions.js';
import './actions/events.js';
import './actions/keyboard.js';
import './actions/drag-drop.js';
import './features/teams.js';
import './features/subtasks.js';
import './features/archive.js';
import './actions/teams.js';
import './actions/subtasks.js';
import './actions/archive.js';
import { startWorkspace, renderErpLogin, leaveWorkspace, markWorkspaceClean } from './erp-bridge.js';
import { toast } from './ui/toast.js';
import { S, D, canManageDemo, canSee, me } from './core/store.js';
import { A, IN } from './actions/actions.js';
import { ROUTE_NAMES, render, go } from './shell/render.js';
import { demoOwner, isMemberDemo, isHostedDemo, isTaskScenario } from './data/member-demo.js';
import { startMemberDemo } from './features/member-demo.js';
import { registerOrganization } from './pages/organization.js';
import { registerTaskRowTools } from './features/task-row-tools.js';
import { registerTaskHub } from './features/task-hub.js';
import { registerTaskApp } from './features/task-app.js';
import { registerWorkflowCenter } from './features/workflow-center.js';
import { registerTaskCommands } from './features/task-command.js';
import { registerProfilePhotos } from './features/profile-photo.js';
import { registerManagement } from './features/operations-management.js';
import { registerPilot } from './features/operations-pilot.js';
import { registerOperations } from './features/operations-controller.js';
import { setOperations } from './features/operations-state.js';

applyMobileMode();
let workspace;
try {
  workspace = isMemberDemo ? await startMemberDemo() : await startWorkspace();
}
catch (error) { toast(error.message || 'ERP görev alanı açılamadı.', { kind: 'err' }); }
document.documentElement.lang = 'tr';
document.title = 'OTOTR · Görevler';
if (isMemberDemo && !workspace) {
  document.querySelector('#app').textContent = 'Yerel ekip ve proje kopyası açılamadı. Demo açılış bağlantısını kontrol edin.';
} else if (!workspace?.authenticated && !workspace?.demo) renderErpLogin();
else {
  registerTaskApp();
  registerTaskRowTools();
  registerTaskHub();
  registerTaskCommands();
  registerProfilePhotos();
  registerOrganization();
  registerWorkflowCenter();
  registerOperations();
  registerPilot();
  IN.operatingProfile = el => {
    setOperations({profile:el.value}); render();
  };
  IN.operatingScope=el=>{setOperations({scope:el.value});render();};
  IN.operatingPeriod=el=>{setOperations({period:el.value});render();};
  IN.operatingView=el=>A.setViewMode({dataset:{key:el.dataset.key,v:el.value}});
  A.operatingOpen = el => {
    if (el.closest('[data-operating-role="administrator"]')) { go('organization'); return; }
    S.ui.operatingFilter=el.dataset.filter; go('tasks');
  };
  A.signOut = isMemberDemo ? A.demoReturn : leaveWorkspace;
  registerManagement();
  registerMobileWorkspace();
  registerErpTaskFlow();
  registerHrAccountIntegration();
  A.branchDispatch = async () => {
    if (workspace.demo && !(isHostedDemo && canManageDemo())) return;
    try {
      const { openOrgRouting } = await import('./features/org-routing.js');
      if (workspace.demo && !canManageDemo()) return;
      await openOrgRouting(null, { branch:true, demo:workspace.demo ? {id:D().me,name:me().name} : null });
    } catch (error) { toast(error.message || 'Şube görevleri açılamadı.', {kind:'err'}); }
  };
  if (!workspace.demo) A.orgRouting = async () => {
    try { await (await import('./features/org-routing.js')).openOrgRouting(); }
    catch (error) { toast(error.message || 'Birimler arası işler açılamadı.', { kind: 'err' }); }
  };
  if (!workspace.demo) A.agentIntake = async id => {
    try { await (await import('./features/agent-intake.js')).openAgentIntake(typeof id === 'string' ? id : undefined); }
    catch (error) { toast(error.message || 'Ajan ve koordinatör ekranı açılamadı.', { kind: 'err' }); }
  };
  if (!workspace.demo && 'serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
  window.addEventListener('task2-save-error', e => {toast(e.detail, { kind: 'err' });if(S.ui.workspaceHealth?.state==='error')render();});
  (function init() {
  if (!document.getElementById('sr-live')) {
    const l = document.createElement('div');
    l.id = 'sr-live';
    l.className = 'sr';
    l.setAttribute('aria-live', 'polite');
    document.body.appendChild(l);
  }
  const h = (location.hash || '').slice(1);
  const authRoutes = ['login', 'signup', 'forgot', 'reset', 'verify', 'onboarding'];
  if (isTaskScenario) S.ui.route = h && ROUTE_NAMES[h] ? h : 'tasks';
  else if (isMemberDemo) S.ui.route = h && ROUTE_NAMES[h] ? h : D().me === demoOwner ? 'members' : 'mytasks';
  else if (authRoutes.includes(h)) S.ui.auth = workspace.demo ? h : null;
  else if (h && ROUTE_NAMES[h]) S.ui.route = h;
  else S.ui.route = S.prefs.home || 'home';
  const linkedProject = new URLSearchParams(location.search).get('proje');
  if (S.ui.route === 'project' && linkedProject && D().projects.some((p) => p.id === linkedProject && canSee(p))) S.ui.params = { id: linkedProject, tab: 'board' };
  render();
  const linkedTask = new URLSearchParams(location.search).get('gorev');
  if (linkedTask && linkedTask.length <= 100) A.openTask({ dataset: { id: linkedTask } });
  window.addEventListener('hashchange', () => {
    const route = location.hash.slice(1);
    if (Object.hasOwn(ROUTE_NAMES, route) && route !== S.ui.route) go(route, {}, { back: true });
  });
  if (isHostedDemo && S.ui.route === 'organization' && new URLSearchParams(location.search).get('panel') === 'branches') void A.branchDispatch();
  if (!workspace.demo) markWorkspaceClean();
  const agentCase = new URLSearchParams(location.search).get('agent_case');
  if (!workspace.demo && agentCase && /^[0-9a-f-]{36}$/i.test(agentCase)) void A.agentIntake(agentCase);
  })();

// Dev-only handle for debugging and screenshot tooling; stripped from production builds.
if (import.meta.env.DEV) window.__gr8r = { S, D, A, go, render };
}
