export const days=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
const weekday={Mon:0,Tue:1,Wed:2,Thu:3,Fri:4,Sat:5,Sun:6};
const local=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',weekday:'short',hour:'2-digit',hourCycle:'h23'});
export function timingCells(posts,range=90,now=Date.now()){
  const cells=Array.from({length:168},(_,i)=>({day:Math.floor(i/24),hour:i%24,count:0,reach:0,interactions:0,rate:null}));
  let count=0;
  for(const p of posts||[]){
    const t=Date.parse(p.published_at),reach=p.reach,interactions=p.interactions;
    if(!Number.isFinite(t)||t>now||t<now-range*86400000||!Number.isFinite(reach)||reach<=0||!Number.isFinite(interactions)||interactions<0)continue;
    const parts=Object.fromEntries(local.formatToParts(t).map(x=>[x.type,x.value]));
    const cell=cells[weekday[parts.weekday]*24+Number(parts.hour)];
    if(!cell)continue;
    cell.count++;cell.reach+=reach;cell.interactions+=interactions;count++;
  }
  for(const c of cells)if(c.count)c.rate=100*c.interactions/c.reach;
  const recommendations=count>=10?cells.filter(c=>c.count>=3).sort((a,b)=>b.rate-a.rate||b.count-a.count).slice(0,3):[];
  return {cells,count,recommendations};
}
export function wedge(day,hour){
  const inner=34+day*13,outer=inner+10,start=hour*Math.PI/12-Math.PI/2+.012,end=(hour+1)*Math.PI/12-Math.PI/2-.012;
  const pt=(r,a)=>`${140+r*Math.cos(a)},${140+r*Math.sin(a)}`;
  return `M ${pt(outer,start)} A ${outer},${outer} 0 0 1 ${pt(outer,end)} L ${pt(inner,end)} A ${inner},${inner} 0 0 0 ${pt(inner,start)} Z`;
}
