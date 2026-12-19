export function legalReviewActions(role) {
  if (!['lawyer','admin','dealer'].includes(role)) return [];
  return [
    ['suggested','YZ önerisini uygula'],
    [role==='dealer'?'commercial_accepted':'accepted','Onayla'],
    ['changes','Talep gir']
  ];
}
