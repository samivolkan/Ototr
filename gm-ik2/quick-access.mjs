export function initialPassword(random=crypto){
 const pick=chars=>{const b=new Uint8Array(1),limit=256-256%chars.length;do{random.getRandomValues(b);}while(b[0]>=limit);return chars[b[0]%chars.length];};
 const upper='ABCDEFGHJKLMNPQRSTUVWXYZ',lower='abcdefghijkmnopqrstuvwxyz',digits='23456789',symbols='!@#$%+-';
 let value=pick(upper)+pick(lower)+pick(digits)+pick(symbols);const all=upper+lower+digits+symbols;
 while(value.length<16)value+=pick(all);return value;
}
