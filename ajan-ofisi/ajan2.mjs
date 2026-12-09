import { sampleTask, stage, record } from './ajan2-model.mjs';

const steps = {
  draft: ['Taslak teslimi bekleniyor', ['submit']],
  submit: ['Koordinatör alındısı bekleniyor', ['receive']],
  receive: ['Yetkili kararı bekleniyor', ['approve', 'return']],
  return: ['Düzeltme istendi', ['revise']],
  approve: ['Prova tamamlandı', ['reset']],
};

const labels = {
  submit: 'Taslağı koordinatöre teslim et',
  receive: 'Koordinatör alındısını kaydet',
  approve: 'Taslağı onayla',
  return: 'Düzeltme iste',
  revise: 'Düzeltilmiş taslağı hazırla',
  reset: 'Yeni prova başlat',
};

const clock = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'medium',
});
const element = id => document.getElementById(id);
const actions = element('actions');
const status = element('status');
status.tabIndex = -1;
let task = sampleTask;

function render() {
  const [message, available] = steps[stage(task)];
  status.textContent = message;
  element('task').textContent = `${task.id} · v${task.revision}`;
  element('draft').textContent = task.revision === 1
    ? 'Geri bildiriminiz için teşekkür ederiz. Deneyiminizi dinlemek isteriz.'
    : 'Bekleme süresine ilişkin geri bildiriminiz için teşekkür ederiz. Süreci inceleyebilmemiz için şubemizle iletişime geçebilirsiniz.';
  actions.replaceChildren(...available.map(type => {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = type;
    button.textContent = labels[type];
    button.addEventListener('click', () => {
      task = type === 'reset' ? sampleTask : record(task, {
        type, taskId: task.id, revision: task.revision,
      }, new Date().toISOString());
      render();
      status.focus();
    });
    return button;
  }));
  element('empty').hidden = task.events.length > 0;
  element('events').replaceChildren(...task.events.map(event => {
    const item = document.createElement('li');
    item.textContent = `${clock.format(new Date(event.at))} · ${event.taskId} / v${event.revision} · ${event.actor} · ${labels[event.type]}`;
    return item;
  }));
}

render();
