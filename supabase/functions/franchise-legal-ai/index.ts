const cors = {'Access-Control-Allow-Origin':'https://samivolkan.github.io',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{
  status,headers:{...cors,'Content-Type':'application/json'}});

Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:cors});
  if(req.method!=='POST')return json({error:'Yöntem desteklenmiyor'},405);
  try{
    const url=Deno.env.get('SUPABASE_URL'), anon=Deno.env.get('SUPABASE_ANON_KEY');
    const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), key=Deno.env.get('OPENAI_API_KEY');
    if(!url||!anon||!service||!key)return json({error:'YZ hizmeti yapılandırılmadı'},503);
    const auth=req.headers.get('Authorization')||'';
    if(!auth.startsWith('Bearer '))return json({error:'Oturum gerekli'},401);
    const headers={apikey:anon,Authorization:auth,'Content-Type':'application/json'};
    const userResponse=await fetch(url+'/auth/v1/user',{headers});
    if(!userResponse.ok)return json({error:'Oturum doğrulanamadı'},401);
    const user=await userResponse.json();
    const access=await fetch(url+'/rest/v1/rpc/franchise_legal_review_load',{method:'POST',headers,body:'{}'});
    if(!access.ok)return json({error:'İnceleme yetkisi yok'},403);
    const snapshot=await access.json();
    if(snapshot.role==='viewer')return json({error:'Öneri oluşturma yetkisi yok'},403);
    const input=await req.json();
    const clause=snapshot.version?.clauses?.find((c:{id:string})=>String(c.id)===String(input.clause));
    if(!clause)return json({error:'Madde bulunamadı'},400);
    const id=String(clause.id), part=String(input.part), body=String(clause.body||'');
    if(!/^\d{1,3}$/.test(id)||!/^\d{1,3}(\.\d{1,3}[a-z]?)?$/.test(part))return json({error:'Geçersiz bölüm'},400);
    const matches:RegExpMatchArray[]=[];
    let last=0, suffix='';
    for(const m of body.matchAll(new RegExp('(?:^|\\s)('+id+'\\.\\d{1,2}[a-z]?)\\s+','g'))){
      const rank=m[1].slice(id.length+1).match(/^(\d+)([a-z]?)$/)!;
      const n=Number(rank[1]), s=rank[2];
      if(/(?:madde|maddesi)\s*$/iu.test(body.slice(0,m.index))||n<last||(n===last&&s<suffix))continue;
      matches.push(m);last=n;suffix=s;
    }
    let text='';
    if(!matches.length&&part===id)text=body.trim();
    else if(part===id&&matches.length)text=body.slice(0,matches[0].index).trim();
    else for(let i=0;i<matches.length;i++)if(matches[i][1]===part){
      const start=matches[i].index!+matches[i][0].length;
      text+=' '+body.slice(start,matches[i+1]?.index??body.length).trim();
    }
    if(!text.trim()||text.length>12000)return json({error:'Bölüm metni geçersiz veya çok uzun'},400);
    const ai=await fetch('https://api.openai.com/v1/responses',{method:'POST',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model:Deno.env.get('LEGAL_REVIEW_MODEL')||Deno.env.get('OPENAI_MODEL')||'gpt-4.1-mini',
        max_output_tokens:2500,store:false,input:[
          {role:'system',content:'Türkçe franchise sözleşmesi için yalnız verilen alt maddeyi daha açık hukuki taslak diliyle yeniden yaz. Ticari oranları, süreleri ve yükümlülükleri değiştirme; belirsizlikleri uydurma. Sadece önerilen madde metnini döndür. Bu metin avukat incelemesine tabidir.'},
          {role:'user',content:'Madde '+part+'\n'+text.trim()}
        ]})});
    if(!ai.ok)return json({error:'YZ yanıtı alınamadı'},502);
    const response=await ai.json();
    const proposed=(response.output||[]).flatMap((o:{content?:Array<{text?:string}>})=>o.content||[])
      .map((c:{text?:string})=>c.text||'').join('\n').trim();
    if(!proposed||proposed.length>12000)return json({error:'Geçersiz YZ yanıtı'},502);
    const saved=await fetch(url+'/rest/v1/rpc/franchise_legal_ai_store',{method:'POST',
      headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify({p_actor:user.id,p_version:snapshot.id,p_clause:id,p_part:part,p_text:proposed})});
    if(!saved.ok)return json({error:'Öneri kaydedilemedi'},500);
    return json({id:await saved.json(),clause_id:id,part_id:part,text:proposed,accepted:false,created_at:new Date().toISOString()});
  }catch{return json({error:'İşlem tamamlanamadı'},500);}
});
