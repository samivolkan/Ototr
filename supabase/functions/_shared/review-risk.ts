// Deterministic second-line screening for automatic publication.
// A match requires human review. Absence of a match never grants permission.
export function normalizeReviewText(value: unknown): string {
  return String(value ?? '').toLocaleLowerCase('tr-TR').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

const signals: Array<[string, RegExp]> = [
  ['legal', /\b(dava\w*|avukat\w*|hukuk\w*|mahkeme\w*|savcilik\w*|sikayetvar|tazminat\w*|dolandir\w*|suc duyuru\w*)\b/],
  ['privacy', /\b(kisisel veri\w*|kvkk|telefon numara\w*|kimlik numara\w*|plaka\w*|veri ihlal\w*)\b/],
  ['safety', /\b(guvenlik\w*|can guven\w*|yaralan\w*|kaza\w*|tehdit\w*|ayrimcilik\w*|hakaret\w*)\b/],
  ['financial', /\b(iade\w*|ucret geri\w*|para geri\w*|fazla ucret\w*|haksiz ucret\w*|odeme sorunu\w*)\b/],
  ['quality', /\b(rapor\w* (hata\w*|yanlis\w*|eksik\w*|itiraz\w*)|yanlis rapor\w*|eksik rapor\w*|ciddi teknik\w*|kusur\w*|gozden kacir\w*|tespit edileme\w*)\b/],
  ['complaint', /\b(memnun kalma\w*|memnun degil\w*|tavsiye etme\w*|onermiyor\w*|sikayet\w*|gecik\w*|beklet\w*|kaba\w*|ilgisiz\w*|rezalet\w*|berbat\w*|kotu\w*|sorun\w*|magdur\w*)\b/],
];

export function reviewRiskSignals(comment: unknown): string[] {
  // Common positive forms should not be mistaken for complaints.
  const text = normalizeReviewText(comment)
    .replace(/\b(sorunsuz|kusursuz)\b/g, '')
    .replace(/\bsorun (yasamadim|yasamadik|olmadi|yoktu|yok)\b/g, '');
  return signals.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

// Recommendations for internal work items. Human assignment and closure remain explicit.
export function suggestedReviewTask(snapshot: any): 'legal' | 'crisis' | 'quality' | 'complaint' | null {
  const signals = reviewRiskSignals(snapshot?.comment);
  const route = snapshot?.ai_analysis?.suggested_route;
  if (signals.includes('legal') || signals.includes('privacy') || route === 'legal') return 'legal';
  if (signals.includes('safety') || route === 'crisis') return 'crisis';
  if (signals.includes('quality')) return 'quality';
  if (signals.length || Number(snapshot?.rating) <= 2 ||
      (snapshot?.ai_analysis?.requires_human_review === true && route !== 'standard')) return 'complaint';
  return null;
}
