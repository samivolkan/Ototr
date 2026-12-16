import { demoIdentity } from '../data/demo-directory.mjs';
// The caller must supply an already authorized work profile, never a raw HR
// or account-management payload. No role, visibility or permission is inferred.
//   { accountId, source: 'hr', title, startDate }
//   { accountId, source: 'directory', email, extension, phone, office }
//   { accountId, source: 'operations', workHours, specialties, responsibilities }
const departments = {
  hr: 'İnsan Kaynakları',
  directory: 'Bilgi Teknolojileri',
  operations: 'Operasyon',
};

// Fictional business contacts use a reserved domain and internal extensions.
// No external number or contact action is supplied by the training dataset.
const examples = new Map([
  [
    'demo-coord',
    [
      'Genel Müdür',
      'koordinasyon',
      '1101',
      'Genel Merkez · Yönetim',
      '2018-04-16',
      ['Operasyon planlama', 'Birim koordinasyonu', 'Hedef takibi'],
      [
        'Haftalık şube sonuçlarını birim müdürleriyle değerlendirir.',
        'Birden fazla ekibi ilgilendiren işlerde karar sahibini ve teslim tarihini belirler.',
      ],
    ],
  ],
  [
    'demo-finance',
    [
      'Finans Müdürü',
      'finans',
      '1201',
      'Genel Merkez · Finans',
      '2019-09-02',
      ['Tahsilat takibi', 'Mutabakat', 'Dönem kapanışı'],
      [
        'Şube tahsilatları ile hesap hareketlerini karşılaştırır.',
        'Açık farklar için ilgili şubeden açıklama ister ve kapanışı izler.',
      ],
    ],
  ],
  [
    'demo-franchise',
    [
      'Franchise Müdürü',
      'franchise',
      '1301',
      'Genel Merkez · Franchise',
      '2019-03-18',
      ['Bayi açılışı', 'Saha operasyonu', 'Şube denetimi'],
      [
        'Yeni şubelerin açılış takvimini ve eksik belgelerini takip eder.',
        'Ortak kontrol listesini şubelere dağıtır ve gelen sonuçları inceler.',
      ],
    ],
  ],
  [
    'demo-hr',
    [
      'İK Müdürü',
      'insan.kaynaklari',
      '1401',
      'Genel Merkez · İnsan Kaynakları',
      '2020-02-17',
      ['İşe alım', 'İşe uyum', 'Eğitim planlama'],
      [
        'Yeni çalışanlar için işe başlangıç programını hazırlar.',
        'Şubelerin eğitim taleplerini toplar ve katılım durumunu takip eder.',
      ],
    ],
  ],
  [
    'demo-reviews',
    [
      'Müşteri Deneyimi Müdürü',
      'musteri.deneyimi',
      '1501',
      'Genel Merkez · Müşteri Deneyimi',
      '2020-10-12',
      ['Yorum yönetimi', 'Hizmet kalitesi', 'Geri bildirim analizi'],
      [
        'Yanıt bekleyen müşteri yorumlarını önceliklendirir.',
        'Tekrarlayan sorunları ilgili birimlerle inceleyip iyileştirme adımlarını takip eder.',
      ],
    ],
  ],
  [
    'demo-complaints',
    [
      'Müşteri İlişkileri Uzmanı',
      'musteri.iliskileri',
      '1502',
      'Genel Merkez · Müşteri Şikâyetleri',
      '2022-07-04',
      ['Talep sınıflandırma', 'Yanıt süresi takibi', 'Şube koordinasyonu'],
      [
        'Şikâyeti ilgili şubeye yönlendirir ve ilk yanıt süresini izler.',
        'Çözüm adımlarını kaydeder ve müşteriye iletilecek yanıtı incelemeye sunar.',
      ],
    ],
  ],
  [
    'demo-worker',
    [
      'Şube Müdürü',
      'sube.yonetim',
      '2101',
      'Örnek Şube · Yönetim',
      '2020-08-03',
      ['Günlük iş planı', 'Hizmet kapasitesi', 'Sonuç kontrolü'],
      [
        'Günün randevularını ekip kapasitesine göre dağıtır.',
        'Merkezden gelen kontrol görevlerini kabul eder ve sonuçları onaya gönderir.',
      ],
    ],
  ],
  [
    'demo-viewer',
    [
      'Şube Uzmanı',
      'sube.kabul',
      '2102',
      'Örnek Şube · Araç kabul',
      '2023-01-09',
      ['Randevu takibi', 'Evrak kontrolü', 'Teslim planlama'],
      [
        'Araç kabulü öncesinde randevu ve belge durumunu kontrol eder.',
        'Teslimde eksik kalan adımları şube müdürüne bildirir.',
      ],
    ],
  ],
  [
    'demo-tech-branch',
    [
      'Ekspertiz Uzmanı',
      'sube.ekspertiz',
      '2103',
      'Örnek Şube · Ekspertiz',
      '2021-11-15',
      ['Kaporta incelemesi', 'Boya ölçümü', 'Raporlama'],
      [
        'Boya ölçümlerini araç üzerindeki doğru bölümlerle eşleştirir.',
        'İnceleme bulgularını görsellerle belgeleyip rapora işler.',
      ],
    ],
  ],
  [
    'demo-nilufer',
    [
      'Şube Müdürü',
      'nilufer.yonetim',
      '2201',
      'Nilüfer Şubesi · Yönetim',
      '2021-05-10',
      ['Vardiya planlama', 'Kalite takibi', 'Teslim kontrolü'],
      [
        'Nilüfer ekibinin vardiya ve randevu planını düzenler.',
        'Teslim öncesi kalite kontrolünde açılan işlerin sonuçlarını doğrular.',
      ],
    ],
  ],
  [
    'demo-tech-nilufer',
    [
      'Ekspertiz Uzmanı',
      'nilufer.ekspertiz',
      '2202',
      'Nilüfer Şubesi · Ekspertiz',
      '2022-06-13',
      ['Mekanik inceleme', 'Fren testi', 'Ölçüm doğrulama'],
      [
        'Test sonuçlarını araç kaydına işler ve ölçüm tutarlılığını kontrol eder.',
        'Tekrar ölçüm gerektiren bulguları şube müdürüyle paylaşır.',
      ],
    ],
  ],
  [
    'demo-osmangazi',
    [
      'Şube Müdürü',
      'osmangazi.yonetim',
      '2301',
      'Osmangazi Şubesi · Yönetim',
      '2021-09-06',
      ['Şube operasyonu', 'Rapor inceleme', 'Düzeltme takibi'],
      [
        'Osmangazi şubesinin günlük ekspertiz işlerini paylaştırır.',
        'Merkezden dönen raporlardaki düzeltmeleri kontrol edip yeniden teslim eder.',
      ],
    ],
  ],
  [
    'demo-tech-osmangazi',
    [
      'Ekspertiz Uzmanı',
      'osmangazi.ekspertiz',
      '2302',
      'Osmangazi Şubesi · Ekspertiz',
      '2023-04-03',
      ['Elektronik teşhis', 'Gösterge kontrolü', 'Bulgu belgeleme'],
      [
        'Elektronik kontrol sonuçlarını ekspertiz raporuna ekler.',
        'İkinci inceleme istenen kayıtlarda önceki ve güncel bulguları karşılaştırır.',
      ],
    ],
  ],
  [
    'demo-yonetici',
    [
      'CEO',
      'ceo',
      '1601',
      'Genel Merkez · Üst Yönetim',
      '',
      ['Şirket stratejisi', 'Departman koordinasyonu', 'Yönetim kararları'],
      [
        'Şirket hedeflerini ve birimler arası öncelikleri belirler.',
        'Yönetici kararlarını ve departmanların teslim sonuçlarını değerlendirir.',
      ],
    ],
  ],
  ['demo-gebze', ['Şube Sahibi', 'gebze.yonetim', '2401', 'Gebze Şubesi · Yönetim', '',
    ['Şube yönetimi', 'Hizmet kalitesi', 'Teslim kontrolü'], ['Gebze şubesinin operasyon ve merkez görevlerini takip eder.']]],
  ['demo-tech-gebze', ['Ekspertiz Uzmanı', 'gebze.ekspertiz', '2402', 'Gebze Şubesi · Ekspertiz', '',
    ['Araç incelemesi', 'Raporlama'], ['Ekspertiz bulgularını kaydeder ve teslim kontrollerini tamamlar.']]],
]);

function demoRecords(accountId) {
  if (!examples.has(accountId)) return [];
  const [exampleTitle, mailbox, extension, office, startDate, specialties, responsibilities] = examples.get(accountId);
  const title = demoIdentity(accountId)?.title || exampleTitle;
  const workHours = extension.startsWith('2') ? 'Pazartesi–Cumartesi · 09.00–17.00' : 'Hafta içi · 09.00–18.00';
  return [
    { accountId, source: 'hr', title, startDate },
    { accountId, source: 'directory', email: mailbox + '@ototr.example', extension, office },
    { accountId, source: 'operations', workHours, specialties, responsibilities },
  ];
}

function text(value, limit = 120) {
  if (typeof value !== 'string' || value.length > limit || /[\p{Cc}\p{Cf}<>]/u.test(value)) return '';
  return value.trim();
}
function date(value) {
  const day = text(value, 10);
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return '';
  const parsed = new Date(day + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? day : '';
}
function email(value) {
  const address = text(value, 254);
  if (!/^[a-z\d_+-]+(?:\.[a-z\d_+-]+)*@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(address)) return '';
  return address.indexOf('@') <= 64 ? address : '';
}
function phone(value) {
  const number = text(value, 26);
  if (!/^\+?[\d ()-]+$/.test(number)) return '';
  const digits = number.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 && /[1-9]/.test(digits) ? number : '';
}
function list(values, limit) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map((v) => text(v, limit)).filter(Boolean))];
}

const validators = {
  hr: { title: text, startDate: date },
  directory: {
    email,
    phone,
    office: text,
    extension: (value) => (/^(?!0000)\d{4}$/.test(text(value, 4)) ? value : ''),
  },
  operations: {
    workHours: text,
    specialties: (values) => list(values, 80),
    responsibilities: (values) => list(values, 300),
  },
};

export function employeeFields(id, { demo = false, records = [] } = {}) {
  const result = {
    title: '',
    email: '',
    extension: '',
    phone: '',
    office: '',
    workHours: '',
    startDate: '',
    specialties: [],
    responsibilities: [],
    sources: {},
  };
  if (!text(id) || text(id) !== id || /\s/.test(id)) return result;
  if (demo === true) records = demoRecords(id);
  else if (demo !== false || id.startsWith('demo-') || !Array.isArray(records)) return result;

  // A conflicting projection is ambiguous. Never pick a record by array order.
  for (const [source, fields] of Object.entries(validators)) {
    const matches = records.filter(
      (r) => r && Object.hasOwn(r, 'accountId') && r.accountId === id && Object.hasOwn(r, 'source') && r.source === source,
    );
    if (matches.length !== 1) continue;
    const [profile] = matches;
    for (const [key, validate] of Object.entries(fields)) {
      if (!Object.hasOwn(profile, key)) continue;
      const value = validate(profile[key]);
      if (!value.length) continue;
      result[key] = value;
      result.sources[key] = departments[source];
    }
  }
  return result;
}
