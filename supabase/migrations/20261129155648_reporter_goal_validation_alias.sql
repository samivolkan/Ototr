create or replace function app_private.reporter_validate_config(c jsonb) returns void language plpgsql set search_path='' as $$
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
 if (x->>'threshold')::numeric not between 0 and 100 or jsonb_array_length(x->'periods')=0 or jsonb_array_length(x->'dimensions')=0 or not (x->'periods'<@'["daily","weekly","monthly"]'::jsonb) or not ((x->'dimensions')<@(item.definition->'dimensions')) then raise exception 'Geçersiz kategori kapsamı';end if;
 if jsonb_array_length(x->'goals')>500 then raise exception 'Hedef sayısı sınırı';end if;
 for g in select value from jsonb_array_elements(x->'goals') loop
 if not exists(select 1 from jsonb_array_elements(item.definition->'metrics') m where m->>'id'=g->>'metric') or coalesce(g->>'period','') not in ('daily','weekly','monthly') or not ((item.definition->'dimensions') ? (g->>'dimension')) or length(btrim(coalesce(g->>'scope',''))) not between 1 and 100 or jsonb_typeof(g->'value') is distinct from 'number' or coalesce(g->>'direction','') not in ('min','max') then raise exception 'Geçersiz hedef';end if;
 if (g->>'value')::numeric<0 then raise exception 'Hedef negatif olamaz';end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(x->'goals') gg(value) group by gg.value->>'metric',gg.value->>'period',gg.value->>'dimension',btrim(gg.value->>'scope') having count(*)>1) then raise exception 'Yinelenen hedef';end if;
 end loop;
end $$;

;

