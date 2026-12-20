-- Isolated preview editorial data. No DML on ERP operational tables.
create table public.ototr_web_preview (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('branch','blog')),
 scope text check(scope = 'inegol' or scope ~ '^[0-9a-f-]{36}$'),
 slug text not null check(length(slug) between 2 and 96 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 title text not null check(char_length(btrim(title)) between 3 and 160),
 summary text not null default '' check(length(summary)<=350),
 body text not null default '' check(length(body)<=30000),
 details jsonb not null default '{}' check(jsonb_typeof(details)='object'),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 constraint ototr_preview_kind check(kind='blog' or scope is not null),
 constraint ototr_preview_published check(status<>'published' or (length(btrim(summary))>=30 and length(btrim(body))>=100)),
 unique(kind,slug)
);
create unique index ototr_web_preview_location on public.ototr_web_preview(scope) where kind='branch';
create unique index ototr_web_preview_booking on public.ototr_web_preview((details->>'bookingId')) where kind='branch' and status='published';
create index ototr_web_preview_updates on public.ototr_web_preview(status,updated_at desc);
alter table public.ototr_web_preview enable row level security;
revoke all on public.ototr_web_preview from PUBLIC,anon,authenticated;
grant select,insert,update on public.ototr_web_preview to service_role;
-- The service authenticates ERP editors and scopes all writes. No direct browser table access.

