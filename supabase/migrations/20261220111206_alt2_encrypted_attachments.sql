create table alt2_demo_private.file_chunks (
 room_id text not null references alt2_demo_private.rooms(room_id) on delete cascade,
 file_id text not null check(file_id ~ '^[0-9a-f]{64}$'),
 part integer not null check(part between 0 and 39),
 total integer not null check(total between 1 and 40),
 ciphertext text not null check(length(ciphertext) between 30 and 350000),
 primary key(room_id,file_id,part), check(part<total)
);
alter table alt2_demo_private.file_chunks enable row level security;
revoke all on alt2_demo_private.file_chunks from public,anon,authenticated;

create function alt2_demo_private.file_exchange(p_room text,p_access text,p_file text,p_part integer,p_total integer,p_ciphertext text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n integer; existing_total integer; bytes bigint; payload text;
begin
 if p_file is null or p_file !~ '^[0-9a-f]{64}$' or p_access is null or p_access !~ '^[0-9a-f]{64}$' then return jsonb_build_object('found',false); end if;
 perform 1 from alt2_demo_private.rooms where room_id=p_room and access_hash=pg_catalog.sha256(pg_catalog.convert_to(p_access,'UTF8')) and expires_at>now() for update;
 if not found then return jsonb_build_object('found',false); end if;
 select count(*),max(total) into n,existing_total from alt2_demo_private.file_chunks where room_id=p_room and file_id=p_file;
 if p_ciphertext is null then
  if p_part<0 then return jsonb_build_object('found',true,'complete',n>0 and n=existing_total,'count',n,'total',existing_total); end if;
  if n=0 or n<>existing_total then return jsonb_build_object('found',false); end if;
  select ciphertext into payload from alt2_demo_private.file_chunks where room_id=p_room and file_id=p_file and part=p_part;
  return jsonb_build_object('found',payload is not null,'ciphertext',payload,'total',existing_total);
 end if;
 if p_part is null or p_total is null or p_part<0 or p_part>=p_total or p_total>40 or p_total<1 or length(p_ciphertext) not between 30 and 350000 or p_ciphertext !~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' then raise exception 'Invalid file chunk'; end if;
 if existing_total is not null and existing_total<>p_total then raise exception 'File manifest mismatch'; end if;
 if exists(select 1 from alt2_demo_private.file_chunks where room_id=p_room and file_id=p_file and part=p_part) then
  return jsonb_build_object('found',true,'stored',true);
 end if;
 select coalesce(sum(length(ciphertext)),0) into bytes from alt2_demo_private.file_chunks where room_id=p_room;
 if bytes+length(p_ciphertext)>70000000 then raise exception 'Demo file storage limit reached'; end if;
 insert into alt2_demo_private.file_chunks values(p_room,p_file,p_part,p_total,p_ciphertext);
 return jsonb_build_object('found',true,'stored',true);
end $$;
revoke all on function alt2_demo_private.file_exchange(text,text,text,integer,integer,text) from public,anon,authenticated;
grant execute on function alt2_demo_private.file_exchange(text,text,text,integer,integer,text) to anon,authenticated;
create function public.alt2_demo_room_file(p_room text,p_access text,p_file text,p_part integer,p_total integer,p_ciphertext text) returns jsonb
language sql set search_path='' as $$ select alt2_demo_private.file_exchange(p_room,p_access,p_file,p_part,p_total,p_ciphertext) $$;
revoke all on function public.alt2_demo_room_file(text,text,text,integer,integer,text) from public,anon,authenticated;
grant execute on function public.alt2_demo_room_file(text,text,text,integer,integer,text) to anon,authenticated;
