// Legacy seed projects store elapsed minutes; ERP/demo projects store epoch
// milliseconds. Normalize before using the shared relative date formatter.
export function projectActivityTimestamp(value,now=Date.now()){
 if(value==null||value===''||!Number.isFinite(now))return null;
 if(!['number','string'].includes(typeof value))return null;
 const numeric=typeof value==='number'||/^\d+(?:\.\d+)?$/.test(value);
 const n=numeric?Number(value):NaN;
 const time=numeric?(n>=1e11?n:now-n*60000):Date.parse(value);
 if(numeric&&(!Number.isFinite(n)||n<0))return null;
 return Number.isFinite(time)&&Number.isFinite(new Date(time).getTime())?time:null;
}
