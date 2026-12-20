create table alt2_demo_private.ai_requests (
 room_id text not null references alt2_demo_private.rooms(room_id) on delete cascade,
 request_id text not null check(request_id ~ '^[0-9a-f-]{36}$'),
 created_at timestamptz not null default now(),
 primary key(room_id,request_id)
);
alter table alt2_demo_private.ai_requests enable row level security;
revoke all on alt2_demo_private.ai_requests from public,anon,authenticated;
create function public.alt2_ai_reserve(p_room text,p_access text,p_request text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not alt2_demo_private.push_room_ok(p_room,p_access) or p_request !~ '^[0-9a-f-]{36}$' then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(71203652002);
 if (select count(*) from alt2_demo_private.ai_requests where created_at>now()-interval '24 hours')>=100 or
 (select count(*) from alt2_demo_private.ai_requests where room_id=p_room and created_at>now()-interval '24 hours')>=12 then return false;end if;
 insert into alt2_demo_private.ai_requests(room_id,request_id) values(p_room,p_request) on conflict do nothing;
 return found;
end $$;
revoke all on function public.alt2_ai_reserve(text,text,text) from public,anon,authenticated;
grant execute on function public.alt2_ai_reserve(text,text,text) to service_role;
