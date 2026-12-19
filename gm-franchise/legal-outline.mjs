const groups = [
  ['Taraflar ve kuruluş', ['1','2','3','24']],
  ['Bölge ve yönetim', ['4','8']],
  ['Mali koşullar ve giderler', ['5','6','7','9','10','11','12','25']],
  ['Hizmet, marka ve veri', ['13','14','15','16']],
  ['Garanti ve geri alım', ['17','18']],
  ['Denetim ve sözleşme sonu', ['19','20','21','22','23']],
  ['Sözleşme ekleri', ['26','27','28','29','30','31','32','33','34','35']]
];

export function buildLegalOutline(clauses) {
  const remaining = new Map(clauses.map(c => [String(c.id), c]));
  const result = [];
  for (const [title, ids] of groups) {
    const items = ids.flatMap(id => remaining.has(id) ? [remaining.get(id)] : []);
    items.forEach(c => remaining.delete(String(c.id)));
    if (items.length) result.push({title, items});
  }
  if (remaining.size) result.push({title:'Diğer maddeler', items:[...remaining.values()]});
  return result;
}
