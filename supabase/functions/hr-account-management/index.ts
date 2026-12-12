import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const allowedOrigin = Deno.env.get('HR_ACCOUNT_ORIGIN') ?? 'https://samivolkan.github.io';
const redirectTo = Deno.env.get('HR_ACCOUNT_REDIRECT') ?? 'https://samivolkan.github.io/Ototr/gm-ik2/access-password.html';
const cors = {
  'Access-Control-Allow-Origin': allowedOrigin,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { ...cors, 'Cache-Control': 'no-store' },
});

Deno.serve(async request => {
  if (request.headers.get('origin') && request.headers.get('origin') !== allowedOrigin) return json({error:'Geçersiz kaynak.'},403);
  if (request.method === 'OPTIONS') return new Response(null,{headers:cors});
  if (request.method !== 'POST') return json({error:'Geçersiz yöntem.'},405);
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({error:'ERP oturumu gerekli.'},401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const options = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const db = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,options);
  const {data,error:authError} = await db.auth.getUser(token);
  if (authError || !data.user) return json({error:'ERP oturumu doğrulanamadı.'},401);

  const body = await request.json().catch(()=>null);
  if (!body || !['list','create','update','invite','reset'].includes(body.action)) return json({error:'Geçersiz işlem.'},400);
  const run = (operation: string,payload: Record<string,unknown>) => db.rpc('hr_account_operation',{
    actor_auth:data.user.id,operation,payload
  });
  const prepared = await run(body.action,body.payload ?? {});
  if (prepared.error) {
    const code = prepared.error.code;
    const expected = ['42501','22023','40001'].includes(code);
    return json({error:expected?prepared.error.message:'Hesap işlemi tamamlanamadı.'},
      code==='42501'?403:code==='40001'?409:expected?400:500);
  }
  if (!['invite','reset'].includes(body.action)) return json(prepared.data);

  const {email,event} = prepared.data;
  const auth = createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,options).auth;
  let invitedId: string | undefined;
  let sent: boolean;
  if (body.action === 'invite') {
    const delivery = await db.auth.admin.inviteUserByEmail(email,{redirectTo});
    invitedId = delivery.data.user?.id;
    sent = !delivery.error && Boolean(invitedId);
  } else {
    const delivery = await auth.resetPasswordForEmail(email,{redirectTo});
    sent = !delivery.error;
  }
  const result = await run('finish_mail',{event,state:sent?'sent':'failed',auth_id:invitedId});
  if (result.error) return json({error:'E-posta işleminin sonucu kayda alınamadı. Yeniden göndermeden önce işlem geçmişini kontrol edin.'},502);
  if (!sent) return json({error:'E-posta sağlayıcısı isteği tamamlayamadı.'},502);
  return json({state:'sent'});
});
