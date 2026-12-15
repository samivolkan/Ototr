import assert from 'node:assert/strict';
import test from 'node:test';
import { employeeFields } from '../../isler/gr8r/src/features/employee-fields.js';
import { demoProfile } from '../../isler/gr8r/src/features/org-profiles.js';

const blank = {
  title: '', email: '', extension: '', phone: '', office: '', workHours: '', startDate: '',
  specialties: [], responsibilities: [], sources: {},
};
const id = 'test-employee';
const record = (source, fields) => ({ accountId: id, source, ...fields });
const read = (...records) => employeeFields(id, { records });

test('Yalnız yetkili bölümün iş alanları alınır ve kaynak belirtilir', () => {
  const hr = record('hr', { title: ' Şube Müdürü ', startDate: '2024-02-29',
    email: 'login@internal.example', phone: '12345678', salary: 1, address: 'Gizli', auth_user_id: 'hidden', office: 'Ev' });
  const directory = record('directory', { email: 'ekip@ototr.example', phone: '+1 (202) 555-0100', extension: '0123',
    office: 'Test şubesi', title: 'Yanlış unvan', responsibilities: ['Yanlış liste'] });
  const operations = record('operations', { workHours: 'Hafta içi', specialties: ['Test', '', ' Test ', null],
    responsibilities: ['Raporu kontrol eder.', false], extension: '9876', startDate: '2020-01-01' });
  const expected = {
    title: 'Şube Müdürü', startDate: '2024-02-29', email: 'ekip@ototr.example', phone: '+1 (202) 555-0100',
    extension: '0123', office: 'Test şubesi', workHours: 'Hafta içi', specialties: ['Test'],
    responsibilities: ['Raporu kontrol eder.'],
    sources: { title: 'İnsan Kaynakları', startDate: 'İnsan Kaynakları',
      email: 'Bilgi Teknolojileri', extension: 'Bilgi Teknolojileri', phone: 'Bilgi Teknolojileri', office: 'Bilgi Teknolojileri',
      workHours: 'Operasyon', specialties: 'Operasyon', responsibilities: 'Operasyon' },
  };
  assert.deepEqual(read(hr, directory, operations), expected);
  assert.deepEqual(read(operations, directory, hr), expected);
  assert.equal(read(hr).email, '');
  assert.equal(read(hr).phone, '');
});

test('Kimlikler tam ve tekil olmalıdır. Ad, yetki ve oturum kimliği eşleştirme sağlamaz', () => {
  for (const invalid of ['', null, undefined, false, 0, ' ', ' test-employee', 'x y']) {
    assert.deepEqual(employeeFields(invalid, { records: [{ accountId: invalid, source: 'hr', title: 'Saklı' }] }), blank);
  }
  assert.deepEqual(read(null, {}, { id, source: 'hr', title: 'Saklı' },
    { accountId: id.toUpperCase(), source: 'hr', title: 'Saklı' },
    { accountId: 'başka', name: id, role: 'HR', source: 'directory', email: 'abc@ototr.example' },
    { auth_user_id: id, source: 'hr', title: 'Saklı' }, record('other', { title: 'Saklı' }),
    Object.create(record('hr', { title: 'Saklı' }))), blank);
  assert.deepEqual(read(record('hr', { title: 'A' }), record('hr', { title: 'B' })), blank);
  assert.deepEqual(employeeFields(id, { records: null }), blank);
});

test('Boş ve geçersiz alanlar, tarih taşmaları ve bağlantı parametreleri gösterilmez', () => {
  for (const startDate of ['2025-02-29', '2024-02-31', '2023-13-22', '2024-2-1', '2024-01-01T00:00:00Z', 0, null]) {
    assert.equal(read(record('hr', { startDate })).startDate, '');
  }
  for (const email of ['bad..name@ototr.example', 'a@ototr.example?bcc=abc', 'a@ototr.example\r\nbcc:test', 'a@-ototr.example', 'test']) {
    assert.equal(read(record('directory', { email })).email, '');
  }
  for (const extension of ['0000', '123', 1234, '12345', ' ', null, '12a3']) {
    assert.equal(read(record('directory', { extension })).extension, '');
  }
  assert.deepEqual(read(
    record('hr', { title: '<b>Yönetici</b>', startDate: ' ' }),
    record('directory', { phone: 'tel:+12345678', extension: 0, office: false, email: ' ' }),
    record('operations', { workHours: 0, specialties: [' ', { id }], responsibilities: 'dizi değil' }),
  ), blank);
});

test('Kurgusal ve gerçek kaynaklar karışmaz. Tüm örnekler unvanıyla uyumludur', () => {
  const ids = ['coord','finance','franchise','hr','reviews','complaints','worker','viewer','tech-branch',
    'nilufer','tech-nilufer','osmangazi','tech-osmangazi','yonetici'].map(key => 'demo-' + key);
  const extensions = new Set();
  const emails = new Set();
  for (const accountId of ids) {
    const records = [{ accountId, source: 'directory', email: 'ignored@external.example' }];
    const profile = employeeFields(accountId, { demo: true, records });
    assert.equal(profile.title, demoProfile(accountId).title);
    assert.match(profile.email, /@ototr\.example$/);
    assert.match(profile.extension, /^\d{4}$/);
    assert.equal(profile.phone, '');
    assert.equal(profile.sources.phone, undefined);
    assert.equal(Object.keys(profile.sources).length, 8);
    assert.ok(profile.specialties.length >= 2 && profile.responsibilities.length >= 2);
    extensions.add(profile.extension);
    emails.add(profile.email);
    assert.deepEqual(employeeFields(accountId, { records }), blank);
    profile.specialties.length = 0;
    assert.ok(employeeFields(accountId, { demo: true }).specialties.length >= 2);
  }
  assert.equal(extensions.size, ids.length);
  assert.equal(emails.size, ids.length);
  assert.deepEqual(employeeFields(id, { demo: true, records: [record('hr', { title: 'Gerçek' })] }), blank);
  assert.deepEqual(employeeFields('demo-unknown', { demo: true }), blank);
  assert.deepEqual(employeeFields('demo-coord', { demo: 'true' }), blank);
});
