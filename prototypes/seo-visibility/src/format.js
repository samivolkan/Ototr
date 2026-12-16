export const nf = (n,d=0) => n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d});
export const pct = n => n==null||!Number.isFinite(Number(n))?'—':`%${nf(n,1)}`;
export const delta = (value,old) => value==null||old==null||!Number.isFinite(value)||!Number.isFinite(old)||old===0 ? null : (value-old)/old*100;
