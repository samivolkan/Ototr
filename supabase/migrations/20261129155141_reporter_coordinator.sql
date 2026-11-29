-- Raportör: private reports, coordinator gate, owner decisions, Istanbul schedule.
create table app_private.reporter_settings (
 singleton boolean primary key default true check(singleton), config jsonb not null,
 version integer not null default 1, owner_id uuid references public.app_users(id),
 updated_at timestamptz not null default now()
);
create table app_private.reporter_catalog (id text primary key, definition jsonb not null);
create table app_private.reporter_reports (
 id uuid primary key default gen_random_uuid(), period text not null check(period in ('daily','weekly','monthly')),
 period_start date not null, period_end date not null, created_at timestamptz not null default now(),
 status text not null default 'coordinator_pending' check(status in ('coordinator_pending','revision_requested','management_presented','decision_pending','decided')),
 snapshot jsonb not null, config_version integer not null, version integer not null default 1,
 analysis text, directions text, decision_question text, reviewed_by uuid references public.app_users(id), reviewed_at timestamptz,
 presented_at timestamptz, decision text, decided_by uuid references public.app_users(id), decided_at timestamptz,
 unique(period,period_start,period_end),check(period_start<period_end)
);
create table app_private.reporter_events (
 id bigint generated always as identity primary key, report_id uuid references app_private.reporter_reports(id),
 actor_id uuid, action text not null, request_id uuid unique, payload jsonb not null default '{}', at timestamptz not null default now()
);
create table app_private.reporter_actions (
 id uuid primary key default gen_random_uuid(),report_id uuid not null references app_private.reporter_reports(id),
 title text not null check(length(title) between 3 and 1000),assignee text not null check(length(assignee) between 2 and 100),
 due_date date not null,status text not null default 'open' check(status in ('open','done')),completion_note text,created_at timestamptz not null default now()
);
alter table app_private.reporter_settings enable row level security;
alter table app_private.reporter_catalog enable row level security;
alter table app_private.reporter_reports enable row level security;
alter table app_private.reporter_events enable row level security;
alter table app_private.reporter_actions enable row level security;
revoke all on app_private.reporter_settings,app_private.reporter_catalog,app_private.reporter_reports,app_private.reporter_events,app_private.reporter_actions from public,anon,authenticated;

insert into app_private.reporter_catalog(id,definition) values ('complaints','{"id":"complaints","name":"Müşteri şikâyetleri","metrics":[{"id":"complaints_1","label":"Yeni şikâyet"},{"id":"complaints_2","label":"Açık şikâyet"},{"id":"complaints_3","label":"Çözülen şikâyet"},{"id":"complaints_4","label":"Geciken şikâyet"},{"id":"complaints_5","label":"Tekrar açılan şikâyet"},{"id":"complaints_6","label":"İlk yanıt süresi"},{"id":"complaints_7","label":"Çözüm süresi"},{"id":"complaints_8","label":"100 işlem başına şikâyet"},{"id":"complaints_9","label":"Çözüm sonrası memnuniyet"}],"dimensions":["network","region","dealer","branch","hq","channel","reason","priority"]}'),('reviews','{"id":"reviews","name":"Müşteri yorumları","metrics":[{"id":"reviews_1","label":"Yeni yorum"},{"id":"reviews_2","label":"Ortalama puan"},{"id":"reviews_3","label":"Yanıtsız yorum"},{"id":"reviews_4","label":"Yanıt süresi"},{"id":"reviews_5","label":"Yanıt oranı"},{"id":"reviews_6","label":"Olumlu yorum"},{"id":"reviews_7","label":"Olumsuz yorum"},{"id":"reviews_8","label":"Tekrar eden konular"}],"dimensions":["network","region","dealer","branch","hq","channel","reason"]}'),('sales','{"id":"sales","name":"Satış performansı","metrics":[{"id":"sales_1","label":"İşlem adedi"},{"id":"sales_2","label":"Satış tutarı"},{"id":"sales_3","label":"Ortalama satış"},{"id":"sales_4","label":"Paket dağılımı"},{"id":"sales_5","label":"Ek hizmet satışı"},{"id":"sales_6","label":"İndirim"},{"id":"sales_7","label":"İptal"},{"id":"sales_8","label":"İade"}],"dimensions":["network","region","dealer","branch","hq","channel","service"]}'),('field_sales','{"id":"field_sales","name":"Saha satış / kurumsal müşteri","metrics":[{"id":"field_sales_1","label":"Galeri ziyareti"},{"id":"field_sales_2","label":"Yeni müşteri"},{"id":"field_sales_3","label":"Ziyaretten satışa dönüşüm"},{"id":"field_sales_4","label":"Aktif galeri"},{"id":"field_sales_5","label":"Pasif galeri"},{"id":"field_sales_6","label":"Tekrar satın alma"},{"id":"field_sales_7","label":"Müşteri başına işlem"}],"dimensions":["network","region","dealer","branch","hq","employee","channel"]}'),('hr','{"id":"hr","name":"İnsan kaynakları","metrics":[{"id":"hr_1","label":"Kadro ihtiyacı"},{"id":"hr_2","label":"İşe giriş"},{"id":"hr_3","label":"İşten çıkış"},{"id":"hr_4","label":"Personel devri"},{"id":"hr_5","label":"Devamsızlık"},{"id":"hr_6","label":"Fazla mesai"},{"id":"hr_7","label":"Eğitim tamamlama"},{"id":"hr_8","label":"Yetkinlik"},{"id":"hr_9","label":"Performans"}],"dimensions":["network","region","dealer","branch","hq","department","employee"]}'),('finance','{"id":"finance","name":"Finans","metrics":[{"id":"finance_1","label":"Satış tutarı"},{"id":"finance_2","label":"İşlem adedi"},{"id":"finance_3","label":"Ortalama satış"},{"id":"finance_4","label":"Tahsilat"},{"id":"finance_5","label":"Vadesi geçen alacak"},{"id":"finance_6","label":"Alacak yaşlandırması"},{"id":"finance_7","label":"Gider kalemleri"},{"id":"finance_8","label":"Nakit akışı"},{"id":"finance_9","label":"Kârlılık"}],"dimensions":["network","region","dealer","branch","hq","department"]}'),('royalty','{"id":"royalty","name":"Royalty","metrics":[{"id":"royalty_1","label":"Royalty matrahı"},{"id":"royalty_2","label":"Tahakkuk"},{"id":"royalty_3","label":"Tahsil edilen royalty"},{"id":"royalty_4","label":"Geciken royalty"},{"id":"royalty_5","label":"Hesaplama farkı"},{"id":"royalty_6","label":"Sözleşme istisnaları"}],"dimensions":["network","region","dealer","branch","hq"]}'),('operations','{"id":"operations","name":"Operasyon","metrics":[{"id":"operations_1","label":"Açılan iş emri"},{"id":"operations_2","label":"Tamamlanan iş emri"},{"id":"operations_3","label":"İşlem süresi"},{"id":"operations_4","label":"Bekleme süresi"},{"id":"operations_5","label":"Kapasite kullanımı"},{"id":"operations_6","label":"Tekrar işlem"},{"id":"operations_7","label":"Eksik rapor"},{"id":"operations_8","label":"Hizmet kesintisi"}],"dimensions":["network","region","dealer","branch","hq","service"]}'),('franchise','{"id":"franchise","name":"Franchise geliştirme","metrics":[{"id":"franchise_1","label":"Aday başvurusu"},{"id":"franchise_2","label":"İlk temas"},{"id":"franchise_3","label":"Görüşme"},{"id":"franchise_4","label":"Teklif"},{"id":"franchise_5","label":"Sözleşme"},{"id":"franchise_6","label":"Kayıp aday"},{"id":"franchise_7","label":"Kayıp nedenleri"},{"id":"franchise_8","label":"Aday dönüşüm oranı"}],"dimensions":["network","region","dealer","branch","hq","channel","candidate_stage","reason"]}'),('dealer_health','{"id":"dealer_health","name":"Franchise açılış / bayi sağlığı","metrics":[{"id":"dealer_health_1","label":"Planlanan açılış"},{"id":"dealer_health_2","label":"Tamamlanan açılış"},{"id":"dealer_health_3","label":"Açılış gecikmesi"},{"id":"dealer_health_4","label":"Yatırım hazırlığı"},{"id":"dealer_health_5","label":"Eğitim hazırlığı"},{"id":"dealer_health_6","label":"Ekipman hazırlığı"},{"id":"dealer_health_7","label":"Sistem kurulumu"},{"id":"dealer_health_8","label":"İlk dönem performansı"},{"id":"dealer_health_9","label":"Standartlara uyum"}],"dimensions":["network","region","dealer","branch","hq","candidate_stage"]}'),('quality','{"id":"quality","name":"Kalite / teknik denetim","metrics":[{"id":"quality_1","label":"Denetim sonucu"},{"id":"quality_2","label":"Uygunsuzluk"},{"id":"quality_3","label":"Rapor hatası"},{"id":"quality_4","label":"Açık düzeltici faaliyet"},{"id":"quality_5","label":"Tekrarlayan sorun"},{"id":"quality_6","label":"Kalibrasyon gecikmesi"},{"id":"quality_7","label":"Düzeltme süresi"}],"dimensions":["network","region","dealer","branch","hq","service","device","reason"]}'),('marketing','{"id":"marketing","name":"Pazarlama / dijital görünürlük","metrics":[{"id":"marketing_1","label":"Kampanya harcaması"},{"id":"marketing_2","label":"Başvuru"},{"id":"marketing_3","label":"Randevu"},{"id":"marketing_4","label":"Doğrulanmış satış dönüşümü"},{"id":"marketing_5","label":"Müşteri edinme maliyeti"},{"id":"marketing_6","label":"Organik görünürlük"}],"dimensions":["network","region","dealer","branch","hq","channel"]}'),('customer_experience','{"id":"customer_experience","name":"Randevu / müşteri deneyimi","metrics":[{"id":"customer_experience_1","label":"Randevu adedi"},{"id":"customer_experience_2","label":"Gelmeme"},{"id":"customer_experience_3","label":"Randevu iptali"},{"id":"customer_experience_4","label":"Bekleme süresi"},{"id":"customer_experience_5","label":"Memnuniyet"},{"id":"customer_experience_6","label":"Tekrar ziyaret"},{"id":"customer_experience_7","label":"Randevudan işleme dönüşüm"}],"dimensions":["network","region","dealer","branch","hq","channel","service"]}'),('procurement','{"id":"procurement","name":"Stok / satın alma / bakım","metrics":[{"id":"procurement_1","label":"Kritik stok"},{"id":"procurement_2","label":"Sarf tüketimi"},{"id":"procurement_3","label":"Satın alma gideri"},{"id":"procurement_4","label":"Tedarik süresi"},{"id":"procurement_5","label":"Cihaz arızası"},{"id":"procurement_6","label":"Bakım gecikmesi"},{"id":"procurement_7","label":"Duruş süresi"}],"dimensions":["network","region","dealer","branch","hq","supplier","device"]}'),('actions','{"id":"actions","name":"Görev / aksiyon takibi","metrics":[{"id":"actions_1","label":"Açılan görev"},{"id":"actions_2","label":"Tamamlanan görev"},{"id":"actions_3","label":"Geciken görev"},{"id":"actions_4","label":"Rapordan doğan aksiyon"},{"id":"actions_5","label":"Tekrarlayan gecikme"},{"id":"actions_6","label":"Zamanında tamamlama"}],"dimensions":["network","region","dealer","branch","hq","department","employee","priority"]}'),('data_health','{"id":"data_health","name":"Veri / sistem sağlığı","metrics":[{"id":"data_health_1","label":"Veri göndermeyen şube"},{"id":"data_health_2","label":"Eksik kayıt"},{"id":"data_health_3","label":"Senkronizasyon hatası"},{"id":"data_health_4","label":"Eski veri"},{"id":"data_health_5","label":"Başarısız rapor gönderimi"},{"id":"data_health_6","label":"Veri tamamlık oranı"}],"dimensions":["network","region","dealer","branch","hq","department"]}');
insert into app_private.reporter_settings(config) values ('{"version":1,"timezone":"Europe/Istanbul","schedules":{"daily":{"enabled":true,"time":"00:15","day":1},"weekly":{"enabled":true,"time":"09:00","day":1},"monthly":{"enabled":true,"time":"09:00","day":1}},"categories":{"complaints":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","channel","reason","priority"],"goals":[],"threshold":10,"missing":"flag"},"reviews":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","channel","reason"],"goals":[],"threshold":10,"missing":"flag"},"sales":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","channel","service"],"goals":[],"threshold":10,"missing":"flag"},"field_sales":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","employee","channel"],"goals":[],"threshold":10,"missing":"flag"},"hr":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","department","employee"],"goals":[],"threshold":10,"missing":"flag"},"finance":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","department"],"goals":[],"threshold":10,"missing":"flag"},"royalty":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq"],"goals":[],"threshold":10,"missing":"flag"},"operations":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","service"],"goals":[],"threshold":10,"missing":"flag"},"franchise":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","channel","candidate_stage","reason"],"goals":[],"threshold":10,"missing":"flag"},"dealer_health":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","candidate_stage"],"goals":[],"threshold":10,"missing":"flag"},"quality":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","service","device","reason"],"goals":[],"threshold":10,"missing":"flag"},"marketing":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","channel"],"goals":[],"threshold":10,"missing":"flag"},"customer_experience":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","channel","service"],"goals":[],"threshold":10,"missing":"flag"},"procurement":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","supplier","device"],"goals":[],"threshold":10,"missing":"flag"},"actions":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","department","employee","priority"],"goals":[],"threshold":10,"missing":"flag"},"data_health":{"enabled":true,"periods":["daily","weekly","monthly"],"dimensions":["network","region","dealer","branch","hq","department"],"goals":[],"threshold":10,"missing":"flag"}}}');

create function app_private.reporter_validate_config(c jsonb) returns void language plpgsql set search_path='' as $$
declare k text; s jsonb; item record; x jsonb; g jsonb;
begin
 if jsonb_typeof(c) is distinct from 'object' or c->>'timezone' is distinct from 'Europe/Istanbul' or octet_length(c::text)>100000 then raise exception 'Geçersiz yapılandırma';end if;
 foreach k in array array['daily','weekly','monthly'] loop
 s:=c->'schedules'->k;
 if s is null or jsonb_typeof(s->'enabled') is distinct from 'boolean' or coalesce(s->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(s->>'day','')!~ '^[0-9]{1,2}$' then raise exception 'Geçersiz takvim';end if;
 if (s->>'day')::int not between 1 and (case when k='weekly' then 7 else 28 end) then raise exception 'Geçersiz gün';end if;
 end loop;

 for item in select * from app_private.reporter_catalog loop
 x:=c->'categories'->item.id;
 if x is null or jsonb_typeof(x->'enabled') is distinct from 'boolean' or jsonb_typeof(x->'periods') is distinct from 'array' or jsonb_typeof(x->'dimensions') is distinct from 'array' or jsonb_typeof(x->'goals') is distinct from 'array' or coalesce(x->>'missing','') not in ('flag','hold') or jsonb_typeof(x->'threshold') is distinct from 'number' then raise exception 'Eksik kategori ayarı: %',item.id;end if;
 if (x->>'threshold')::numeric not between 0 and 100 or jsonb_array_length(x->'periods')=0 or jsonb_array_length(x->'dimensions')=0 or not (x->'periods'<@'["daily","weekly","monthly"]'::jsonb) or not (x->'dimensions'<@item.definition->'dimensions') then raise exception 'Geçersiz kategori kapsamı';end if;
 if jsonb_array_length(x->'goals')>500 then raise exception 'Hedef sayısı sınırı';end if;
 for g in select value from jsonb_array_elements(x->'goals') loop
 if not exists(select 1 from jsonb_array_elements(item.definition->'metrics') m where m->>'id'=g->>'metric') or coalesce(g->>'period','') not in ('daily','weekly','monthly') or not ((item.definition->'dimensions') ? (g->>'dimension')) or length(btrim(coalesce(g->>'scope',''))) not between 1 and 100 or jsonb_typeof(g->'value') is distinct from 'number' or coalesce(g->>'direction','') not in ('min','max') then raise exception 'Geçersiz hedef';end if;
 if (g->>'value')::numeric<0 then raise exception 'Hedef negatif olamaz';end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(x->'goals') g group by g->>'metric',g->>'period',g->>'dimension',btrim(g->>'scope') having count(*)>1) then raise exception 'Yinelenen hedef';end if;
 end loop;
end $$;

-- Aggregate only verified live Google branches; never expose review text or customer identity.
create function app_private.reporter_review_metrics(a date,b date) returns jsonb language sql stable security definer set search_path='' as $$
 with branches as (
 select id,name,region,last_sync_at from public.google_review_branch_registry where active and mode='live' and google_verified_at is not null
 ), metrics as (
 select r.id,r.name,r.region,r.last_sync_at,count(g.id) n,avg(g.rating) rating,
 count(g.id) filter(where coalesce(g.reply,'')='') unanswered,
 count(g.id) filter(where coalesce(g.reply,'')<>'') answered,
 count(g.id) filter(where g.rating>=4) positive,count(g.id) filter(where g.rating<=2) negative
 from branches r left join public.google_reviews g on g.branch_id=r.id and g.review_date >= a::timestamp at time zone 'Europe/Istanbul' and g.review_date < b::timestamp at time zone 'Europe/Istanbul'
 group by r.id,r.name,r.region,r.last_sync_at
 ) select coalesce(jsonb_agg(jsonb_build_object('branch',id,'label',name,'region',region,'fresh',last_sync_at>now()-interval '24 hours','updated_at',last_sync_at,
 'values',jsonb_build_object('reviews_1',n,'reviews_2',rating,'reviews_3',unanswered,'reviews_5',case when n>0 then round(answered*100.0/n,2) else null end,'reviews_6',positive,'reviews_7',negative))),'[]'::jsonb) from metrics;
$$;

create function app_private.reporter_build(p_period text,p_start date,p_end date) returns uuid language plpgsql security definer set search_path='' as $$
declare settings app_private.reporter_settings; item record; x jsonb; parts jsonb:='[]'; vals jsonb; prev jsonb; report_id uuid; expected_start date; interval_size interval;
begin
 select * into strict settings from app_private.reporter_settings where singleton for update;
 if p_period not in ('daily','weekly','monthly') or p_period is null then raise exception 'Geçersiz dönem';end if;
 interval_size:=case p_period when 'daily' then interval '1 day' when 'weekly' then interval '1 week' else interval '1 month' end;
 expected_start:=date_trunc(case p_period when 'daily' then 'day' when 'weekly' then 'week' else 'month' end,p_start::timestamp)::date;
 if p_start is null or p_end is null or p_start<>expected_start or p_end<>(p_start+interval_size)::date or p_end>(now() at time zone 'Europe/Istanbul')::date then raise exception 'Yalnız kapanmış tam dönem raporlanır';end if;
 select id into report_id from app_private.reporter_reports where period=p_period and period_start=p_start and period_end=p_end;
 if found then return report_id;end if;
 for item in select * from app_private.reporter_catalog order by id loop
 x:=settings.config->'categories'->item.id;
 if (x->>'enabled')::boolean and x->'periods' ? p_period then
 vals:='[]';prev:='[]';
 if item.id='reviews' then vals:=app_private.reporter_review_metrics(p_start,p_end);prev:=app_private.reporter_review_metrics((p_start-interval_size)::date,p_start);end if;
 parts:=parts||jsonb_build_array(jsonb_build_object('id',item.id,'name',item.definition->>'name','metrics',item.definition->'metrics','config',x,'rows',vals,'previous_rows',prev,
 'coverage',case when item.id='reviews' and jsonb_array_length(vals)>0 then 'partial' else 'missing' end,
 'source',case when item.id='reviews' then 'google_reviews · doğrulanmış canlı şubeler' else 'Doğrulanmış rapor veri bağlantısı bekleniyor' end,
 'limitation',case when item.id='reviews' then 'Yalnız bağlı canlı şubeler; yanıt durumu rapor üretim anına aittir. Diğer platformlar, bayi eşlemesi, yanıt süresi ve konu analizi kapsam dışıdır.' else 'Veri yok sıfır demek değildir. Hedef ve kırılımlar tanımlı; kaynak doğrulanmadan gerçekleşen hesaplanmaz.' end));
 end if;end loop;
 if jsonb_array_length(parts)=0 then return null;end if;
 insert into app_private.reporter_reports(period,period_start,period_end,config_version,snapshot)
 values(p_period,p_start,p_end,settings.version,jsonb_build_object('sections',parts,'generated_at',now(),'timezone','Europe/Istanbul','financial_state','provisional','source_state','partial','producer','RAP-01','recipient','COO-01')) returning id into report_id;
 insert into app_private.reporter_events(report_id,action) values(report_id,'generated');
 return report_id;
end $$;

create function app_private.reporter_tick() returns void language plpgsql security definer set search_path='' as $$
declare c jsonb; k text; s jsonb; local_now timestamp:=now() at time zone 'Europe/Istanbul';boundary date;
begin
 select config into c from app_private.reporter_settings where singleton;
 foreach k in array array['daily','weekly','monthly'] loop
 s:=c->'schedules'->k;
 if (s->>'enabled')::boolean and local_now::time >= (s->>'time')::time and
 (k='daily' or k='weekly' and extract(isodow from local_now)>=(s->>'day')::int or k='monthly' and extract(day from local_now)>=(s->>'day')::int) then
 boundary:=date_trunc(case k when 'daily' then 'day' when 'weekly' then 'week' else 'month' end,local_now)::date;
 perform app_private.reporter_build(k,(boundary-case k when 'daily' then interval '1 day' when 'weekly' then interval '1 week' else interval '1 month' end)::date,boundary);
 end if;end loop;
end $$;

create function public.office_reporter(p_action text default 'read',p_payload jsonb default '{}',p_request_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.app_users; settings app_private.reporter_settings; report app_private.reporter_reports; ev app_private.reporter_events; result jsonb; k text; boundary date; action_row app_private.reporter_actions;
begin
 if auth.uid() is null or app_private.franchise_office_manager() is not true then raise exception 'Merkez yönetici yetkisi gerekli' using errcode='42501';end if;
 select * into strict actor from public.app_users where auth_user_id=auth.uid() and is_active;
 if p_action is null or p_action not in ('read','save','initialize','generate','review','return','present','decide','add_action','complete_action') or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>120000 then raise exception 'Geçersiz işlem';end if;
 select * into strict settings from app_private.reporter_settings where singleton for update;
 if p_action<>'read' then
 if p_request_id is null then raise exception 'Tekil istek kimliği gerekli';end if;
 select * into ev from app_private.reporter_events where request_id=p_request_id;
 if found then
 if ev.actor_id is distinct from actor.id or ev.action<>p_action or ev.payload<>p_payload then raise exception 'İstek kimliği farklı içerikle kullanıldı';end if;
 return public.office_reporter('read','{}',null);end if;
 if p_action='initialize' then
 if actor.role not in ('CEO','GENERAL_MANAGER') then raise exception 'Karar sahibi için CEO veya genel müdür yetkisi gerekli' using errcode='42501';end if;
 if settings.owner_id is not null and settings.owner_id<>actor.id then raise exception 'Karar sahibi zaten atanmış';end if;
 update app_private.reporter_settings set owner_id=actor.id where singleton;
 elsif p_action='save' then
 if coalesce((p_payload->>'version')::int,-1)<>settings.version then raise exception 'Ayarlar değişmiş; yeniden yükleyin' using errcode='40001';end if;
 perform app_private.reporter_validate_config(p_payload->'config');
 update app_private.reporter_settings set config=p_payload->'config',version=version+1,updated_at=now() where singleton;
 elsif p_action='generate' then
 k:=p_payload->>'period';if k is null or k not in ('daily','weekly','monthly') then raise exception 'Geçersiz dönem';end if;
 boundary:=date_trunc(case k when 'daily' then 'day' when 'weekly' then 'week' else 'month' end,now() at time zone 'Europe/Istanbul')::date;
 perform app_private.reporter_build(k,(boundary-case k when 'daily' then interval '1 day' when 'weekly' then interval '1 week' else interval '1 month' end)::date,boundary);
 elsif p_action='complete_action' then
 select * into strict action_row from app_private.reporter_actions where id=(p_payload->>'id')::uuid for update;
 if action_row.status<>'open' or length(btrim(coalesce(p_payload->>'note',''))) not between 5 and 2000 then raise exception 'Açık aksiyon ve sonuç kanıtı gerekli';end if;
 update app_private.reporter_actions set status='done',completion_note=p_payload->>'note' where id=action_row.id;
 else
 select * into strict report from app_private.reporter_reports where id=(p_payload->>'id')::uuid for update;
 if coalesce((p_payload->>'version')::int,-1)<>report.version then raise exception 'Rapor değişmiş; yeniden yükleyin' using errcode='40001';end if;
 if p_action='review' then
 if report.status not in ('coordinator_pending','revision_requested') then raise exception 'Rapor inceleme aşamasında değil';end if;
 if length(btrim(coalesce(p_payload->>'analysis',''))) not between 10 and 4000 or length(btrim(coalesce(p_payload->>'directions',''))) not between 5 and 4000 or length(coalesce(p_payload->>'question',''))>2000 then raise exception 'Analiz ve yönlendirme gerekli';end if;
 update app_private.reporter_reports set analysis=p_payload->>'analysis',directions=p_payload->>'directions',decision_question=nullif(btrim(p_payload->>'question'),''),reviewed_by=actor.id,reviewed_at=now(),status='coordinator_pending',version=version+1 where id=report.id;
 elsif p_action='return' then
 if report.status<>'coordinator_pending' or length(btrim(coalesce(p_payload->>'note',''))) not between 5 and 2000 then raise exception 'İade gerekçesi gerekli';end if;
 update app_private.reporter_reports set status='revision_requested',analysis=p_payload->>'note',reviewed_by=null,reviewed_at=null,version=version+1 where id=report.id;
 elsif p_action='present' then
 if report.status<>'coordinator_pending' or report.reviewed_by is null or not exists(select 1 from public.app_users where id=report.reviewed_by and is_active) then raise exception 'Önce Koordinatör incelemesi gerekli';end if;
 if exists(select 1 from jsonb_array_elements(report.snapshot->'sections') s where s->'config'->>'missing'='hold' and s->>'coverage'<>'complete') then raise exception 'Eksik veri nedeniyle sunum bekletiliyor';end if;
 if report.decision_question is not null and (settings.owner_id is null or not exists(select 1 from public.app_users where id=settings.owner_id and is_active and role in ('CEO','GENERAL_MANAGER'))) then raise exception 'Etkin karar sahibi atanmalı';end if;
 update app_private.reporter_reports set status=case when decision_question is null then 'management_presented' else 'decision_pending' end,presented_at=now(),version=version+1 where id=report.id;
 elsif p_action='decide' then
 if settings.owner_id is distinct from actor.id or actor.role not in ('CEO','GENERAL_MANAGER') then raise exception 'Yalnız atanmış karar sahibi yanıtlayabilir' using errcode='42501';end if;
 if report.status<>'decision_pending' or length(btrim(coalesce(p_payload->>'decision',''))) not between 5 and 4000 then raise exception 'Bekleyen karar ve açıklama gerekli';end if;
 update app_private.reporter_reports set status='decided',decision=p_payload->>'decision',decided_by=actor.id,decided_at=now(),version=version+1 where id=report.id;
 elsif p_action='add_action' then
 if report.reviewed_by is null then raise exception 'Önce Koordinatör incelemesi gerekli';end if;
 insert into app_private.reporter_actions(report_id,title,assignee,due_date) values(report.id,btrim(p_payload->>'title'),btrim(p_payload->>'assignee'),(p_payload->>'due_date')::date);
 update app_private.reporter_reports set version=version+1 where id=report.id;
 end if;
 end if;
 insert into app_private.reporter_events(report_id,actor_id,action,request_id,payload) values(report.id,actor.id,p_action,p_request_id,p_payload);
 end if;
 select * into strict settings from app_private.reporter_settings where singleton;
 select jsonb_build_object('source','office_reporter','config',settings.config,'version',settings.version,'owner_configured',settings.owner_id is not null,'is_owner',settings.owner_id=actor.id,'can_initialize',settings.owner_id is null and actor.role in ('CEO','GENERAL_MANAGER'),
 'reports',coalesce((select jsonb_agg(to_jsonb(r)-'reviewed_by'-'decided_by' order by r.created_at desc) from (select * from app_private.reporter_reports order by created_at desc limit 90) r),'[]'::jsonb),
 'actions',coalesce((select jsonb_agg(to_jsonb(a) order by a.due_date) from app_private.reporter_actions a where status='open' or created_at>now()-interval '90 days'),'[]'::jsonb),
 'scheduler',jsonb_build_object('active',exists(select 1 from cron.job where jobname='ototr-reporter' and active),'last_run',(select max(end_time) from cron.job_run_details where jobid=(select jobid from cron.job where jobname='ototr-reporter'))),
 'checked_at',now()) into result;
 return result;
end $$;
revoke all on function app_private.reporter_validate_config(jsonb),app_private.reporter_review_metrics(date,date),app_private.reporter_build(text,date,date),app_private.reporter_tick() from public,anon,authenticated;
revoke all on function public.office_reporter(text,jsonb,uuid) from public,anon;
grant execute on function public.office_reporter(text,jsonb,uuid) to authenticated;
select cron.schedule('ototr-reporter','*/5 * * * *','select app_private.reporter_tick()');

;

