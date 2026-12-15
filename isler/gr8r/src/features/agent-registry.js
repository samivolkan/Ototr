/* Ortak çalışan/ajan sözleşmesi. ERP, görev ve İK ekranları aynı kimlikleri kullanır. */
export const AGENT_TYPES = Object.freeze({ human: 'Çalışan', ai: 'Yapay zekâ ajanı', system: 'Sistem otomasyonu' });

export const AGENT_CATALOG = Object.freeze([
  { id: 'agent-franchise-intake', name: 'Franchise Başvuru Ajanı', unit: 'franchise', type: 'ai', ownerRole: 'Franchise Müdürü', capabilities: ['sınıflandırma', 'evrak kontrolü', 'görev oluşturma'] },
  { id: 'agent-contract-review', name: 'Sözleşme Kontrol Ajanı', unit: 'franchise', type: 'ai', ownerRole: 'Hukuk Sorumlusu', capabilities: ['madde kontrolü', 'risk işaretleme', 'onay isteme'] },
  { id: 'agent-finance-control', name: 'Finans Kontrol Ajanı', unit: 'finance', type: 'ai', ownerRole: 'Finans Müdürü', capabilities: ['belge kontrolü', 'kârlılık raporu', 'uyarı oluşturma'] },
  { id: 'agent-hr-followup', name: 'İK Görev ve KPI Ajanı', unit: 'hr', type: 'ai', ownerRole: 'İK Müdürü', capabilities: ['KPI takibi', 'hatırlatma', 'onay isteme'] },
  { id: 'agent-customer-care', name: 'Müşteri Şikâyet Ajanı', unit: 'customer-experience', type: 'ai', ownerRole: 'Müşteri Deneyimi Müdürü', capabilities: ['sınıflandırma', 'önceliklendirme', 'geri dönüş takibi'] },
  { id: 'automation-handoff', name: 'Görev Devir Otomasyonu', unit: 'system', type: 'system', ownerRole: 'Operasyon Yöneticisi', capabilities: ['sonraki sorumlu', 'SLA kontrolü', 'bildirim'] },
]);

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
    observerIds: Array.isArray(task.observerIds) ? task.observerIds : [],
    nextAssigneeId: task.nextAssigneeId || null,
    handoffReason: task.handoffReason || '',
  };
}

export function agentTaskSummary(tasks = []) {
  return tasks.reduce((result, task) => {
    if (task.agentId) result.agent += 1;
    if (task.sourceType === 'agent') result.incoming += 1;
    if (task.nextAssigneeId) result.handoff += 1;
    if (task.reviewerId && task.status !== 'done') result.review += 1;
    return result;
  }, { agent: 0, incoming: 0, handoff: 0, review: 0 });
}
