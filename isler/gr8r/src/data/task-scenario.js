import { dOff } from '../core/utils.js';

// Optional, isolated example for seeing each state without overwriting edited demo rows.
export function taskScenario(tasks, owner) {
  const specs = [
    ['Haftalık şube toplantısı', 'progress', 2, '18:30', ['Şube notlarını topla', 'Gündemi paylaş', 'Kararları kaydet'], 1],
    [
      'Franchise ödemelerini doğrula',
      'todo',
      -250,
      '',
      [
        'Dekontları topla',
        'Tutarları karşılaştır',
        'Fatura numaralarını eşleştir',
        'Eksik evrakları bildir',
        'Finans onayını al',
        'Sonucu kaydet',
      ],
      0,
    ],
    ['Ay sonu mutabakatını onayla', 'review', 1, '17:00', ['Ekstreyi al', 'Farkları kontrol et', 'Onay iste'], 2],
    [
      'Yeni çalışan için oryantasyon',
      'progress',
      4,
      '10:00',
      ['Yetkileri tanımla', 'Eğitim planını paylaş', 'Görüşmeyi tamamla'],
      2,
    ],
    ['Şube yorumlarını değerlendir', 'todo', 1, '12:30', [], 0],
    ['Müşteri geri dönüşünü kaydet', 'review', -2, '16:00', ['Şubeden bilgi al', 'Müşteriye ulaş'], 1],
    ['Şube açılış kontrolleri', 'done', -1, '09:00', ['Cihazları kontrol et', 'Sonucu bildir'], 2],
    ['Servis randevularını güncelle', 'done', -3, '15:00', [], 0],
  ];
  const comments = [];
  for (const [i, t] of tasks.entries()) {
    if (!specs[i]) continue;
    const [title, status, days, dueTime, steps, n] = specs[i];
    const now = Date.now(),
      updated = now - (i * 75 + 8) * 60000;
    const by = t.assignee;
    Object.assign(t, {
      title,
      status,
      due: dOff(days),
      dueTime,
      start: dOff(Math.min(-1, days - 3)),
      created: now + Math.min(days - 3, -2) * 86400000,
      updated,
      creator: i % 2 ? by : owner,
      helpers: i === 1 || i === 3 ? [owner] : [],
      fav: i === 4,
      subtasks: steps.map((title, k) => ({ id: 'item-' + i + '-' + k, title, done: k < n })),
    });
    if (i === 0 || i === 5) t.assignee = owner;
    if (i < 3)
      comments.push({
        id: 'demo-comment-' + i,
        task: t.id,
        by,
        at: updated,
        text: [
          'Şubelerden gelen notları gündeme ekledim.',
          'İki şubenin dekontları bekleniyor.',
          'Ekstre kontrolü tamamlandı, onayınızı bekliyorum.',
        ][i],
        re: {},
      });
  }
  return comments;
}
