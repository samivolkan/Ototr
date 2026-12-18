import { hrRequest, roleLabel } from './hr-account-client.mjs?v=task-directory-20261218-1';
import {mountTaskReturn} from './task-connection.mjs?v=task-directory-20261218-1';
mountTaskReturn();
const byId=id=>document.getElementById(id);
const permissionLabels={manage:'Yönetim',dispatch:'İş yönlendirme',view:'Görüntüleme'};
let snapshot, selection, saving=false;
const dialog=byId('manager-dialog');
const choice=byId('manager-choice');
const managerSave=byId('manager-save');
const managerCancel=byId('manager-cancel');

function actionCell(label,kind,subject) {
  const td=cell('');
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.setAttribute('aria-label',subject.name+' · '+label);
  button.addEventListener('click',()=>openAssignment(kind,subject));
  td.append(button);
  return td;
}
function openAssignment(kind,subject) {
  if(saving) return;
  const branch=kind==='branch';
  selection={kind,subject};
  const candidates=snapshot.people.filter(p=>branch
    ? p.branch_id===subject.id&&p.role==='BRANCH_MANAGER'
    : p.id!==subject.id);
  byId('manager-title').textContent=branch?'Resmî şube yöneticisi seç':'Yönetici ata';
  byId('manager-subject').textContent=subject.name;
  byId('manager-error').textContent=candidates.length?'':'Seçilebilir etkin hesap bulunamadı.';
  choice.replaceChildren(new Option('Yönetici seçin',''),...candidates.map(p=>
    new Option(p.name+' · '+(roleLabel(p.role))+(p.branch?' · '+p.branch:''),p.id)));
  choice.value=candidates.some(p=>p.id===subject.manager_id)?subject.manager_id:'';
  managerSave.disabled=!candidates.length;
  dialog.showModal();
}
byId('manager-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(saving||!selection||!choice.value) return;
  const {kind,subject}=selection;
  saving=true;
  managerSave.disabled=managerCancel.disabled=choice.disabled=true;
  byId('manager-error').textContent='';
  try {
    const result=await hrRequest('assign_manager',{
      kind,subject:subject.id,manager:choice.value,expected_manager:subject.manager_id??null
    });
    dialog.close();
    await refresh(result.state==='unchanged'?'Seçili yönetici zaten kayıtlı.':'Yönetici ataması kaydedildi.');
  } catch(error) {
    byId('manager-error').textContent=error.message;
  } finally {
    saving=false;
    managerSave.disabled=managerCancel.disabled=choice.disabled=false;
  }
});
managerCancel.addEventListener('click',()=>dialog.close());
dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});

function cell(value) {
  const td=document.createElement('td');
  td.textContent=value;
  return td;
}
function tableRow(values) {
  const row=document.createElement('tr');
  row.append(...values.map(cell));
  return row;
}
function placement(person) {
  if(person.branch) return person.branch + (person.branch_active?'':' · Pasif şube');
  return person.center?'Genel Merkez · TASK2':'Şube / merkez eşleşmesi eksik';
}
function render() {
  const search=byId('person-search').value.trim().toLocaleLowerCase('tr-TR');
  const filter=byId('person-filter').value;
  const people=snapshot?.people??[];
  const filtered=people.filter(person=>{
    if(filter==='pending'&&person.manager_status!=='pending') return false;
    if(filter==='unplaced'&&(person.branch||person.center)) return false;
    if(filter==='no-unit'&&person.units.length) return false;
    return [person.name,roleLabel(person.role),placement(person),...person.units.flatMap(unit=>unit.path)]
      .some(value=>value.toLocaleLowerCase('tr-TR').includes(search));
  });
  byId('people').replaceChildren(...filtered.map(person=>{
    const row=tableRow([person.name,roleLabel(person.role),placement(person),'',
      person.manager_status==='root'?'Merkez kökü':person.manager_name||'Atama bekliyor',
      person.branch_manager||(person.branch?'Atama bekliyor':'—')]);
    const units=row.cells[3];
    if(!person.units.length) units.textContent='Üyelik yok';
    for(const unit of person.units) {
      const line=document.createElement('div');
      line.textContent=unit.path.join(' → ')+' · '+(permissionLabels[unit.permission]||unit.permission);
      units.append(line);
    }
    if(person.manager_status==='pending') row.cells[4].classList.add('person-pending');
    row.append(person.role==='CEO'?cell('—'):actionCell(person.manager_name?'Yöneticiyi değiştir':'Yönetici ata','person',person));
    return row;
  }));
  byId('org-branches').replaceChildren(...(snapshot?.branches??[]).map(branch=>{
    const row=tableRow([branch.name,branch.active?'Etkin':'Pasif',branch.count,branch.manager||'Atama bekliyor']);
    row.append(snapshot.can_assign_branch&&branch.active?actionCell('Resmî yönetici seç','branch',branch):cell('—'));
    return row;
  }));
  if(snapshot) {
    const pending=people.filter(person=>person.manager_status==='pending').length;
    const unplaced=people.filter(person=>!person.branch&&!person.center).length;
    const noUnit=people.filter(person=>!person.units.length).length;
    byId('person-status').textContent=filtered.length+' / '+people.length+' hesap · '+pending+
      ' yönetici ataması bekliyor · '+unplaced+' şube / merkez eşleşmesi eksik · '+noUnit+' TASK2 üyeliği eksik';
  }
}
async function refresh(message) {
  byId('person-reload').disabled=true;
  try {
    snapshot=await hrRequest('organization');
    render();
    if(typeof message==='string') byId('person-status').textContent=message+' '+byId('person-status').textContent;
  } catch(error) {
    snapshot=null;
    render();
    byId('person-status').textContent=error.message;
  } finally {
    byId('person-reload').disabled=false;
  }
}
byId('person-search').addEventListener('input',render);
byId('person-filter').addEventListener('change',render);
byId('person-reload').addEventListener('click',refresh);
try {
  await import('../saha-satis/erp-access.js?v=erp-session-2');
  await refresh();
} catch {
  byId('person-status').textContent='ERP oturumu başlatılamadı.';
}
