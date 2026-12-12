export const agentPolicy = {
  complaint: { title: 'Müşteri şikâyeti', team: 'Şube operasyon veya müşteri ilişkileri', step: 'İlk teması ve çözüm sahibini doğrula.' },
  finance: { title: 'Finans', team: 'Finans', step: 'İnceleme sahibini belirle. Belge veya onay eksikse kaynağında iste.' },
  franchise: { title: 'Franchise', team: 'Franchise', step: 'Bekleyen adımı ve yanıt vermesi gereken tarafı doğrula.' },
  directive: { title: 'Yönetim talimatı', team: 'Talimatın konusu için yetkili ekip', step: 'Teslimi, sorumluyu ve bir sonraki kontrolü belirle.' },
  review: { title: 'Google yorum takibi', team: 'Yorum yönetimi veya ilgili şube', step: 'Yorum Yönetimi kaydını doğrula ve gereken kararı yönlendir.' },
  sales: { title: 'Saha satış takibi', team: 'Saha Satış', step: 'Saha Satış kaydından son adımı ve engeli doğrula.' },
};
const stages = {
  direct: ['Yönlendirme bekliyor', 'Ekip ve kabul koşulunu belirle.'],
  ack: ['Ekip kabulü bekliyor', 'Ekipten görev kabulü ve sorumlu iste.'],
  progress: ['İlerleme bekliyor', 'Sorumludan sonuç veya engel bilgisi iste.'],
  correction: ['Düzeltme bekliyor', 'Eksik sonucu tamamlat.'],
  review: ['Koordinatör onayı bekliyor', 'Teslimi doğrula ve kapanış ya da düzeltme kararı ver.'],
  reroute: ['Yeniden yönlendirme gerekli', 'Yeni sorumlu birimi belirle.'],
  unassigned: ['Aktif görev sorumlusu yok', 'Alıcı yöneticiden yeni sorumlu belirlemesini iste.'],
};
export function agentReport(row, now = Date.now()) {
  const policy = agentPolicy[row.category];
  const stage = stages[row.stage];
  const due = Date.parse(row.due_at);
  if (!policy || !stage || !Number.isFinite(due)) throw Error('Ajan durum kaydı doğrulanamadı.');
  const timed = ['direct', 'ack', 'progress'].includes(row.stage);
  const overdue = timed && now > due;
  const delay = overdue ? Math.max(1, Math.ceil((now - due) / 3600000)) : 0;
  const team = row.assigned_unit || (row.safety ? 'Merkez operasyon ve ilgili şube' : policy.team);
  const urgent = row.safety ? 'Güvenlik incelemesini gecikmeden başlat. ' : '';
  const owner = row.owner_name ? 'Sorumlu ' + row.owner_name + '. ' : '';
  return {
    title: policy.title,
    overdue,
    state: (overdue && row.stage === 'progress' ? 'Teslim bekliyor' : stage[0]) + (overdue ? ' · ' + delay + ' sa. gecikti' : ''),
    waiting: urgent + 'Ekip: ' + team + '. ' + owner + stage[1] + (row.ack_was_late ? ' İlk iç kabul geç yapıldı.' : '') +
      (row.source_resolved ? ' Kaynak kayıt sonuçlandı. Açık TASK2 teslimini doğrula.' : ''),
    group: overdue || row.safety || ['direct','correction','review','reroute','unassigned'].includes(row.stage) ? 'action' : 'monitoring',
  };
}
