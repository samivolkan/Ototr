import office from '../../../../ajan-ofisi/office-data.json';
/* Ajan kimlikleri ERP Ajan Ofisi kataloğundan gelir; ikinci bir katalog oluşturulmaz. */
export const AGENT_TYPES = Object.freeze({ human: 'Çalışan', ai: 'Yapay zekâ ajanı', system: 'Sistem otomasyonu' });

const units = { FIN: 'finance', FRA: 'franchise', HR: 'hr', COM: 'complaints', REV: 'reviews', SALE: 'sales', SEO: 'marketing' };
export const AGENT_CATALOG = Object.freeze(office.departments.flatMap((department) => department.agents.map((agent) => ({
  id: agent.id, name: agent.name, unit: units[department.id] || 'hq', department: department.name, type: 'ai',
  scope: agent.scope, active: department.active, ownerRole: department.managerName || department.name, capabilities: [agent.scope],
}))));

export const WORKFLOW_STAGES = Object.freeze([
  { id: 'intake', name: 'Talep alındı' },
  { id: 'triage', name: 'Sınıflandırılıyor' },
  { id: 'assigned', name: 'Sorumluya atandı' },
  { id: 'progress', name: 'Devam ediyor' },
  { id: 'review', name: 'Kontrol/onay bekliyor' },
  { id: 'handoff', name: 'Sonraki sorumluya devredildi' },
  { id: 'done', name: 'Tamamlandı' },
]);

export function agentById(id) { return AGENT_CATALOG.find((agent) => agent.id === id) || null; }
export function workflowStage(id) { return WORKFLOW_STAGES.find((stage) => stage.id === id) || WORKFLOW_STAGES[0]; }

export function enrichTask(task = {}) {
  return {
    ...task,
    workflow: task.workflow || 'standard',
    workflowStage: task.workflowStage || (task.status === 'done' ? 'done' : 'assigned'),
    sourceType: task.sourceType || 'human',
    sourceId: task.sourceId || task.creator || null,
    agentId: task.agentId || null,
    reviewerId: task.reviewerId || null,
    observerIds: Array.isArray(task.observers) ? task.observers : Array.isArray(task.observerIds) ? task.observerIds : [],
    nextAssigneeId: task.nextAssigneeId || null,
    handoffReason: task.handoffReason || '',
  };
}

export function agentTaskSummary(tasks = []) {
  return tasks.reduce((result, task) => {
    if (task.agentId) result.agent += 1;
    if (task.sourceType === 'agent' && task.status !== 'done') result.incoming += 1;
    if (task.nextTaskId) result.handoff += 1;
    if (task.reviewerId && task.status === 'review') result.review += 1;
    return result;
  }, { agent: 0, incoming: 0, handoff: 0, review: 0 });
}
