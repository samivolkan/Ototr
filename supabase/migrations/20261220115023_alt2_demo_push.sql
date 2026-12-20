-- Isolated demo push: no task title, evidence or customer content leaves the encrypted room.
create table alt2_demo_private.push_keys (
 singleton boolean primary key default true check(singleton),
 public_key text not null,private_key text not null
);
create table alt2_demo_private.push_subscriptions (
 id uuid primary key default gen_random_uuid(),
 room_id text not null references alt2_demo_private.rooms(room_id) on delete cascade,
 actor text not null check(actor ~ '^demo-[a-z0-9-]{1,80}$'),
 endpoint text not null unique,
 subscription jsonb not null,
 created_at timestamptz not null default now()
);
create table alt2_demo_private.push_outbox (
 id uuid primary key default gen_random_uuid(),
 room_id text not null references alt2_demo_private.rooms(room_id) on delete cascade,
 subscription_id uuid not null references alt2_demo_private.push_subscriptions(id) on delete cascade,
 event_id text not null,
 kind text not null check(kind in ('assignment','test')),
 state text not null default 'pending' check(state in ('pending','sending','sent','failed')),
 attempts integer not null default 0,
 next_attempt_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 sent_at timestamptz,
 unique(subscription_id,event_id)
);
create index alt2_push_outbox_room_state on alt2_demo_private.push_outbox(room_id,state,next_attempt_at);
alter table alt2_demo_private.push_keys enable row level security;
alter table alt2_demo_private.push_subscriptions enable row level security;
alter table alt2_demo_private.push_outbox enable row level security;
revoke all on alt2_demo_private.push_keys,alt2_demo_private.push_subscriptions,alt2_demo_private.push_outbox from public,anon,authenticated;

create function alt2_demo_private.push_room_ok(p_room text,p_access text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from alt2_demo_private.rooms where room_id=p_room and access_hash=pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')) and expires_at>now())
$$;
create function public.alt2_push_keys(p_public text,p_private text) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 insert into alt2_demo_private.push_keys(singleton,public_key,private_key) values(true,p_public,p_private) on conflict(singleton) do nothing;
 select jsonb_build_object('publicKey',public_key,'privateKey',private_key) into result from alt2_demo_private.push_keys where singleton;
 return result;
end $$;
create function public.alt2_push_register(p_room text,p_access text,p_actor text,p_endpoint text,p_subscription jsonb,p_remove boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not alt2_demo_private.push_room_ok(p_room,p_access) then return false;end if;
 if p_remove then delete from alt2_demo_private.push_subscriptions where room_id=p_room and actor=p_actor and endpoint=p_endpoint;return true;end if;
 perform 1 from alt2_demo_private.rooms where room_id=p_room for update;
 if length(p_endpoint)>2048 or p_actor !~ '^demo-[a-z0-9-]{1,80}$' or p_subscription->>'endpoint'<>p_endpoint then return false;end if;
 if exists(select 1 from alt2_demo_private.push_subscriptions where endpoint=p_endpoint and room_id=p_room and actor=p_actor) then
  update alt2_demo_private.push_subscriptions set subscription=p_subscription where endpoint=p_endpoint;return true;
 end if;
 if (select count(*) from alt2_demo_private.push_subscriptions where room_id=p_room)>=30 then return false;end if;
 delete from alt2_demo_private.push_subscriptions where endpoint=p_endpoint;
 insert into alt2_demo_private.push_subscriptions(room_id,actor,endpoint,subscription) values(p_room,p_actor,p_endpoint,p_subscription);
 return true;
end $$;
create function public.alt2_push_write(p_room text,p_access text,p_expected_version bigint,p_ciphertext text,p_events jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result=alt2_demo_private.write_room(p_room,p_access,p_expected_version,p_ciphertext);
 if result->>'found'='true' and coalesce(result->>'conflict','false')<>'true' and jsonb_typeof(p_events)='array' then
  insert into alt2_demo_private.push_outbox(room_id,subscription_id,event_id,kind)
   select p_room,s.id,e.value->>'id','assignment' from jsonb_array_elements(p_events) with ordinality e(value,idx)
   join alt2_demo_private.push_subscriptions s on s.room_id=p_room and s.actor=e.value->>'actor'
   where e.idx<=50 and e.value->>'id' ~ '^[0-9a-f]{64}$'
   on conflict(subscription_id,event_id) do nothing;
 end if;
 return result;
end $$;
create function public.alt2_push_test(p_room text,p_access text,p_actor text,p_endpoint text,p_event text) returns boolean
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not alt2_demo_private.push_room_ok(p_room,p_access) then return false;end if;
 select id into target from alt2_demo_private.push_subscriptions where room_id=p_room and actor=p_actor and endpoint=p_endpoint;
 if target is null or exists(select 1 from alt2_demo_private.push_outbox where subscription_id=target and kind='test' and created_at>now()-interval '15 seconds') then return false;end if;
 insert into alt2_demo_private.push_outbox(room_id,subscription_id,event_id,kind) values(p_room,target,p_event,'test');
 return true;
end $$;
create function public.alt2_push_claim(p_room text,p_access text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not alt2_demo_private.push_room_ok(p_room,p_access) then return null;end if;
 with picked as (
  select o.id from alt2_demo_private.push_outbox o where o.room_id=p_room and o.state in ('pending','sending') and o.attempts<3 and o.next_attempt_at<=now()
   order by o.created_at limit 20 for update skip locked
 ), claimed as (
  update alt2_demo_private.push_outbox o set state='sending',attempts=attempts+1,next_attempt_at=now()+interval '60 seconds'
  from picked where o.id=picked.id returning o.*
 ) select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'eventId',c.event_id,'kind',c.kind,'actor',s.actor,'subscription',s.subscription)),'[]'::jsonb) into result
 from claimed c join alt2_demo_private.push_subscriptions s on s.id=c.subscription_id and s.room_id=c.room_id;
 return result;
end $$;
create function public.alt2_push_result(p_id uuid,p_result text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_result='gone' then
  delete from alt2_demo_private.push_subscriptions where id=(select subscription_id from alt2_demo_private.push_outbox where id=p_id);
 elsif p_result='sent' then
  update alt2_demo_private.push_outbox set state='sent',sent_at=now() where id=p_id and state='sending';
 else
  update alt2_demo_private.push_outbox set state=case when attempts>=3 then 'failed' else 'pending' end,next_attempt_at=now()+interval '15 seconds' where id=p_id and state='sending';
 end if;
 return true;
end $$;
revoke all on function alt2_demo_private.push_room_ok(text,text) from public,anon,authenticated;
revoke all on function public.alt2_push_keys(text,text),public.alt2_push_register(text,text,text,text,jsonb,boolean),public.alt2_push_write(text,text,bigint,text,jsonb),public.alt2_push_test(text,text,text,text,text),public.alt2_push_claim(text,text),public.alt2_push_result(uuid,text) from public,anon,authenticated;
grant execute on function public.alt2_push_keys(text,text),public.alt2_push_register(text,text,text,text,jsonb,boolean),public.alt2_push_write(text,text,bigint,text,jsonb),public.alt2_push_test(text,text,text,text,text),public.alt2_push_claim(text,text),public.alt2_push_result(uuid,text) to service_role;
