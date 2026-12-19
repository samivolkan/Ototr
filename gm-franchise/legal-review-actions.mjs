export function legalReviewActions(role) {
  if (!['lawyer','admin','dealer','manager'].includes(role)) return [];
  return [
    ['suggested','YZ önerisini uygula'],
    [role==='dealer'?'commercial_accepted':role==='manager'?'manager_accepted':'accepted',role==='manager'?'Onayla (yönetici)':'Onayla'],
    ['changes','Talep gir']
  ];
}
