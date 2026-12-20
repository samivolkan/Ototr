-- Alt 2 test rooms are independent of ERP workspaces. Clients encrypt all contents.
create schema if not exists alt2_demo_private;
revoke all on schema alt2_demo_private from public, anon, authenticated;
grant usage on schema alt2_demo_private to anon, authenticated;

create table alt2_demo_private.rooms (
  room_id text primary key check (room_id ~ '^[0-9a-f]{64}$'),
  access_hash bytea not null,
  version bigint not null default 1 check (version > 0),
  ciphertext text not null check (length(ciphertext) between 50 and 1400000),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
alter table alt2_demo_private.rooms enable row level security;
revoke all on alt2_demo_private.rooms from public, anon, authenticated;

create function alt2_demo_private.valid_packet(p_room text,p_access text,p_ciphertext text) returns boolean
language sql immutable set search_path = '' as $$
 select coalesce(p_room ~ '^[0-9a-f]{64}$' and p_access ~ '^[0-9a-f]{64}$' and length(p_ciphertext) between 50 and 1400000 and p_ciphertext ~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$',false);
$$;

create function alt2_demo_private.create_room(p_room text,p_access text,p_ciphertext text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare item alt2_demo_private.rooms%rowtype;
begin
 if not alt2_demo_private.valid_packet(p_room,p_access,p_ciphertext) then raise exception 'Invalid encrypted demo packet'; end if;
 perform pg_catalog.pg_advisory_xact_lock(71203652001);
 delete from alt2_demo_private.rooms where expires_at <= pg_catalog.now();
 select * into item from alt2_demo_private.rooms where room_id=p_room;
 if found then
  if item.access_hash<>pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')) then raise exception 'Room unavailable'; end if;
  return pg_catalog.jsonb_build_object('version',item.version,'ciphertext',item.ciphertext,'expires_at',item.expires_at);
 end if;
 if (select count(*) from alt2_demo_private.rooms)>=200 then raise exception 'Demo room capacity reached'; end if;
 insert into alt2_demo_private.rooms(room_id,access_hash,ciphertext) values(p_room,pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')),p_ciphertext) returning * into item;
 return pg_catalog.jsonb_build_object('version',item.version,'ciphertext',item.ciphertext,'expires_at',item.expires_at);
end; $$;

create function alt2_demo_private.read_room(p_room text,p_access text,p_known_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare item alt2_demo_private.rooms%rowtype;
begin
 if p_room is null or p_room !~ '^[0-9a-f]{64}$' or p_access is null or p_access !~ '^[0-9a-f]{64}$' then return pg_catalog.jsonb_build_object('found',false); end if;
 select * into item from alt2_demo_private.rooms where room_id=p_room and access_hash=pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')) and expires_at>pg_catalog.now();
 if not found then return pg_catalog.jsonb_build_object('found',false); end if;
 return pg_catalog.jsonb_build_object('found',true,'version',item.version,'ciphertext',case when item.version=p_known_version then null else item.ciphertext end,'expires_at',item.expires_at);
end; $$;

create function alt2_demo_private.write_room(p_room text,p_access text,p_expected_version bigint,p_ciphertext text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare item alt2_demo_private.rooms%rowtype;
begin
 if not alt2_demo_private.valid_packet(p_room,p_access,p_ciphertext) then raise exception 'Invalid encrypted demo packet'; end if;
 update alt2_demo_private.rooms set ciphertext=p_ciphertext,version=version+1,updated_at=pg_catalog.now(),expires_at=pg_catalog.now()+interval '30 days'
 where room_id=p_room and access_hash=pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')) and version=p_expected_version and expires_at>pg_catalog.now() returning * into item;
 if found then return pg_catalog.jsonb_build_object('found',true,'version',item.version,'expires_at',item.expires_at); end if;
 select * into item from alt2_demo_private.rooms where room_id=p_room and access_hash=pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')) and expires_at>pg_catalog.now();
 if not found then return pg_catalog.jsonb_build_object('found',false); end if;
 return pg_catalog.jsonb_build_object('found',true,'conflict',true,'version',item.version,'expires_at',item.expires_at);
end; $$;

create function alt2_demo_private.close_room(p_room text,p_access text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if p_room is null or p_room !~ '^[0-9a-f]{64}$' or p_access is null or p_access !~ '^[0-9a-f]{64}$' then return false; end if;
 delete from alt2_demo_private.rooms where room_id=p_room and access_hash=pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8'));
 return found;
end; $$;

-- Only these bounded capability-based operations are reachable through the Data API.
create function public.alt2_demo_room_create(p_room text,p_access text,p_ciphertext text) returns jsonb language sql set search_path='' as $$ select alt2_demo_private.create_room(p_room,p_access,p_ciphertext) $$;
create function public.alt2_demo_room_read(p_room text,p_access text,p_known_version bigint) returns jsonb language sql set search_path='' as $$ select alt2_demo_private.read_room(p_room,p_access,p_known_version) $$;
create function public.alt2_demo_room_write(p_room text,p_access text,p_expected_version bigint,p_ciphertext text) returns jsonb language sql set search_path='' as $$ select alt2_demo_private.write_room(p_room,p_access,p_expected_version,p_ciphertext) $$;
create function public.alt2_demo_room_close(p_room text,p_access text) returns boolean language sql set search_path='' as $$ select alt2_demo_private.close_room(p_room,p_access) $$;
revoke all on all functions in schema alt2_demo_private from public, anon, authenticated;
grant execute on function alt2_demo_private.create_room(text,text,text),alt2_demo_private.read_room(text,text,bigint),alt2_demo_private.write_room(text,text,bigint,text),alt2_demo_private.close_room(text,text) to anon,authenticated;
revoke all on function public.alt2_demo_room_create(text,text,text),public.alt2_demo_room_read(text,text,bigint),public.alt2_demo_room_write(text,text,bigint,text),public.alt2_demo_room_close(text,text) from public,anon,authenticated;
grant execute on function public.alt2_demo_room_create(text,text,text),public.alt2_demo_room_read(text,text,bigint),public.alt2_demo_room_write(text,text,bigint,text),public.alt2_demo_room_close(text,text) to anon,authenticated;
