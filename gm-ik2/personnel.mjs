import { hrRequest, roles } from './hr-account-client.mjs';
const byId=id=>document.getElementById(id);
const permissionLabels={manage:'Yönetim',dispatch:'İş yönlendirme',view:'Görüntüleme'};
let snapshot;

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
    return [person.name,roles[person.role]||person.role,placement(person),...person.units.flatMap(unit=>unit.path)]
      .some(value=>value.toLocaleLowerCase('tr-TR').includes(search));
  });
  byId('people').replaceChildren(...filtered.map(person=>{
    const row=tableRow([person.name,roles[person.role]||person.role,placement(person),'',
      person.manager_status==='root'?'Merkez kökü':'Atama bekliyor',
      person.branch_manager||(person.branch?'Atama bekliyor':'—')]);
    const units=row.cells[3];
    if(!person.units.length) units.textContent='Üyelik yok';
    for(const unit of person.units) {
      const line=document.createElement('div');
      line.textContent=unit.path.join(' → ')+' · '+(permissionLabels[unit.permission]||unit.permission);
      units.append(line);
    }
    if(person.manager_status==='pending') row.cells[4].classList.add('person-pending');
    return row;
  }));
  byId('org-branches').replaceChildren(...(snapshot?.branches??[]).map(branch=>
    tableRow([branch.name,branch.active?'Etkin':'Pasif',branch.count,branch.manager||'Atama bekliyor'])));
  if(snapshot) {
    const pending=people.filter(person=>person.manager_status==='pending').length;
    const unplaced=people.filter(person=>!person.branch&&!person.center).length;
    const noUnit=people.filter(person=>!person.units.length).length;
    byId('person-status').textContent=filtered.length+' / '+people.length+' hesap · '+pending+
      ' yönetici ataması bekliyor · '+unplaced+' şube / merkez eşleşmesi eksik · '+noUnit+' TASK2 üyeliği eksik';
  }
}
async function refresh() {
  byId('person-reload').disabled=true;
  try {
    snapshot=await hrRequest('organization');
    render();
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
