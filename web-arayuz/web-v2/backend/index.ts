import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {central,cleanPage,publicRows,pagePath} from './rules.mjs';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const origins=['https://samivolkan.github.io','https://ototr-ekspertiz.samivolkan.chatgpt.site','https://ototr.com','https://www.ototr.com','http://127.0.0.1:4173'];
const fields='id,kind,slug,title,summary,body,details,scope,status,revision,created_at,updated_at';
const entries=()=>db.from('ototr_web_preview');
async function listBranches(){
 const {data,error}=await db.from('branches').select('id,name,city,district,address,status,is_active').order('name').limit(1000);
 if(error)throw error;
 const branches=data.filter(b=>!/(?:demo|sentetik|deneme|test|scope-)/iu.test(b.name||'')).map(b=>({id:b.id,name:b.name,city:b.city||'',district:b.district||'',address:b.address||'',active:b.is_active&&b.status==='ACTIVE'}));
 // This legacy location has no verified ERP record yet. No fabricated ERP key.
 branches.push({id:'inegol',name:'OtoTR İnegöl · Web kaydı',city:'Bursa',district:'İnegöl',address:'',active:true});
 return branches;
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':origins.includes(origin)?origin:origins[0],'Access-Control-Allow-Headers':'content-type,authorization,apikey,x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
 const out=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers});
 const refuse=(error:string,s=400)=>out({error},s);
 if(origin && !origins.includes(origin))return refuse('Kaynak izni yok.',403);
 if(req.method==='OPTIONS')return out({ok:true});
 const path=new URL(req.url).pathname.split('/').filter(Boolean).pop();
 try{
  if(path==='content' && req.method==='GET'){
   const [branches,{data,error}]=await Promise.all([listBranches(),entries().select(fields).eq('status','published').order('updated_at',{ascending:false})]);
   if(error)throw error;
   return out({items:publicRows(data||[],branches)});
  }
  if(path!=='admin' || !['GET','POST'].includes(req.method))return refuse('Bulunamadı.',404);
  const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!jwt)return refuse('ERP oturumu gerekli.',401);
  const {data:identity,error:authError}=await db.auth.getUser(jwt);
  if(authError||!identity.user)return refuse('Oturumu yenileyin.',401);
  const {data:actor,error:roleError}=await db.from('app_users').select('role,branch_id').eq('auth_user_id',identity.user.id).eq('is_active',true).maybeSingle();
  if(roleError||!actor||!(central.includes(actor.role)||actor.role==='BRANCH_MANAGER'&&actor.branch_id))return refuse('Web yayın yetkiniz yok.',403);
  const restricted=actor.role==='BRANCH_MANAGER';
  const branches=(await listBranches()).filter(b=>!restricted||(b.active&&b.id===actor.branch_id));
  if(restricted&&!branches.length)return refuse('Etkin şube bulunamadı.',403);
  if(req.method==='GET'){
   let q=entries().select(fields).order('updated_at',{ascending:false});
   if(restricted)q=q.eq('scope',actor.branch_id);
   const {data,error}=await q;
   if(error)throw error;
   return out({role:actor.role,branches,items:data});
  }
  if(!req.headers.get('content-type')?.includes('application/json'))return refuse('JSON bekleniyor.',415);
  const raw=await req.text();if(raw.length>50000)return refuse('Kayıt çok uzun.',413);
  const input=JSON.parse(raw);
  if(!input||typeof input!=='object'||Array.isArray(input))return refuse('Geçersiz kayıt.');
  let current=null;
  if(input.id){
   if(typeof input.id!=='string'||!/^[a-f0-9-]{36}$/.test(input.id)||!Number.isInteger(input.revision))return refuse('Kayıt veya sürüm geçersiz.');
   let q=entries().select('id,kind,scope,slug,status,revision').eq('id',input.id);
   if(restricted)q=q.eq('scope',actor.branch_id);
   const {data,error}=await q.maybeSingle();
   if(error)throw error;
   if(!data||data.revision!==input.revision)return refuse('Bu kayıt değişti. Listeyi yenileyin.',409);
   current=data;
  }
  let record;
  try{record=cleanPage(input,actor,branches,current)}catch(e){return refuse((e as Error).message)}
  if(record.status==='published'&&record.kind==='branch'){
   const route=pagePath(record.details);
   if(route.split('/').some(part=>!part||part.length>80))return refuse('İl ve ilçe adı geçersiz.');
   const {data:offices,error}=await entries().select('id,details').eq('kind','branch').eq('status','published');
   if(error)throw error;
   for(const office of offices||[]){
    if(office.id===current?.id&&pagePath(office.details)!==route)return refuse('Yayındaki şubenin adres yolu değişiyor. Önce yönlendirmeyi ve eski yayını kontrol edin.');
    if(office.id!==current?.id&&pagePath(office.details)===route)return refuse('Bu il ve ilçe adresinde başka bir şube yayında.');
   }
  }
  if(record.kind==='blog'&&record.scope&&record.status==='published'){
   const {data:office,error}=await entries().select('id').eq('kind','branch').eq('scope',record.scope).eq('status','published').maybeSingle();
   if(error)throw error;
   if(!office)return refuse('Yazıyı yayımlamak için önce şube profilini yayımlayın.');
  }
  const q=current?entries().update({...record,revision:current.revision+1,updated_at:new Date().toISOString()}).eq('id',current.id).eq('revision',current.revision):entries().insert(record);
  const {data:item,error}=await q.select(fields).maybeSingle();
  if(error?.code==='23505')return refuse('Sayfa adresi, şube veya randevu numarası başka kayıtta kullanılıyor.',409);
  if(error)throw error;
  if(!item)return refuse('Kayıt başka bir oturumda değişti. Yenileyin.',409);
  return out({item});
 }catch(e){return e instanceof SyntaxError?refuse('JSON okunamadı.'):refuse('Yayın servisi yanıt veremedi.',503)}
});
