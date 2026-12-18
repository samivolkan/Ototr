import { project, apikey } from './account-endpoint.mjs';
import {publishPersonnelChange} from './task-connection.mjs?v=task-directory-20261218-1';
export const roles = {
  CEO:'CEO', GENERAL_MANAGER:'Genel Müdür', HR:'İK', OPERATIONS:'Operasyon', FINANCE:'Finans',
  FRANCHISE_SALES:'Franchise Satış', CRM_AGENT:'CRM', BRANCH_MANAGER:'Şube Müdürü',
  INSPECTION_TECHNICIAN:'Ekspertiz Teknisyeni', RECEPTION_STAFF:'Resepsiyon'
};
const displayRoles={...roles,AUDITOR:'Denetçi',MARKETING:'Pazarlama',SUPPORT_AGENT:'Destek çalışanı',ACADEMY_MANAGER:'Akademi yöneticisi'};
export const roleLabel=role=>displayRoles[role]||'Diğer rol';
export async function hrRequest(action,payload) {
  const session = await window.OTOTRGetERPAuthSession?.();
  if (!session?.access_token) throw Error('Etkin ERP oturumu bulunamadı.');
  const res = await fetch(project+'/functions/v1/hr-account-management',{
    method:'POST',headers:{'Content-Type':'application/json',apikey,Authorization:'Bearer '+session.access_token},
    body:JSON.stringify({action,payload}),signal:AbortSignal.timeout(20000)
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || result.message || 'ERP hesap servisi yanıt vermedi.');
  if(['create','quick_create','update','invite','assign_manager'].includes(action)&&['saved','sent','unchanged'].includes(result.state))publishPersonnelChange();
  return result;
}
