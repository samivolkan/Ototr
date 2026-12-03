create schema branch_goals_private;
revoke all on schema branch_goals_private from public;
grant usage on schema branch_goals_private to authenticated;

create table branch_goals_private.monthly_goals (
  branch_id uuid not null references public.branches(id),
  month date not null check (extract(day from month) = 1),
  version integer not null default 1 check (version > 0),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  primary key (branch_id, month)
);

alter table branch_goals_private.monthly_goals enable row level security;
revoke all on table branch_goals_private.monthly_goals from public, anon, authenticated;

create function branch_goals_private.authorized_branch(p_branch text, p_month date)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  branch_keys uuid[];
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'ERP authentication required';
  end if;
  if p_branch is distinct from 'branch-google-nilufer'
     or p_month is null or p_month not between date '2000-01-01' and date '2100-12-01'
     or extract(day from p_month) <> 1 then
    raise exception using errcode = '22023', message = 'Invalid branch or month';
  end if;

  select array_agg(branch.id) into branch_keys
  from public.branches as branch
  where branch.is_active
    and lower(btrim(branch.city)) = 'bursa'
    and translate(lower(btrim(branch.district)), 'üı', 'ui') = 'nilufer';

  if cardinality(branch_keys) is distinct from 1 then
    raise exception using errcode = '42501', message = 'Branch mapping unavailable';
  end if;
  if not exists (
    select 1 from public.app_users as actor
    where actor.auth_user_id = auth.uid() and actor.is_active
      and (actor.role = 'GENERAL_MANAGER'
        or (actor.role = 'BRANCH_MANAGER' and actor.branch_id = branch_keys[1]))
  ) then
    raise exception using errcode = '42501', message = 'Branch performance permission required';
  end if;
  return branch_keys[1];
end;
$$;

create function branch_goals_private.read_month(p_branch text, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  branch_key uuid := branch_goals_private.authorized_branch(p_branch, p_month);
  result jsonb;
begin
  select jsonb_build_object(
    'version', coalesce(current_month.version, 0),
    'items', coalesce(current_month.items, '[]'::jsonb),
    'previous_items', coalesce(previous_month.items, '[]'::jsonb)
  ) into result
  from (select 1) as row_anchor
  left join branch_goals_private.monthly_goals as current_month
    on current_month.branch_id = branch_key and current_month.month = p_month
  left join branch_goals_private.monthly_goals as previous_month
    on previous_month.branch_id = branch_key and previous_month.month = (p_month - interval '1 month')::date;
  return result;
end;
$$;

create function branch_goals_private.save_month(
  p_branch text, p_month date, p_expected_version integer, p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  branch_key uuid := branch_goals_private.authorized_branch(p_branch, p_month);
  item jsonb;
  metric_id text;
  metric_name text;
  unit text;
  is_custom boolean;
  number_value jsonb;
  amount numeric;
  seen_ids text[] := array[]::text[];
  seen_names text[] := array[]::text[];
  normalized jsonb := '[]'::jsonb;
  next_version integer;
  builtins constant text[] := array['cash','vehicles','reviewTotal','reviewNew','visits','converted','bulk'];
begin
  if p_expected_version is null or p_expected_version < 0
     or jsonb_typeof(p_items) is distinct from 'array' or pg_column_size(p_items) > 24576 then
    raise exception using errcode = '22023', message = 'Invalid performance plan';
  end if;
  if jsonb_array_length(p_items) not between 7 and 37 then
    raise exception using errcode = '22023', message = 'Invalid performance item count';
  end if;

  for item in select value from jsonb_array_elements(p_items)
  loop
    metric_id := item->>'id';
    metric_name := btrim(item->>'name');
    unit := item->>'unit';
    is_custom := item->'custom' = 'true'::jsonb;
    if jsonb_typeof(item) is distinct from 'object'
       or jsonb_typeof(item->'id') is distinct from 'string'
       or jsonb_typeof(item->'name') is distinct from 'string'
       or jsonb_typeof(item->'unit') is distinct from 'string'
       or jsonb_typeof(item->'custom') is distinct from 'boolean'
       or length(metric_name) not between 1 and 60
       or unit not in ('adet','TL','%')
       or metric_id = any(seen_ids) or lower(metric_name) = any(seen_names)
       or (is_custom and metric_id !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
       or (not is_custom and (not (metric_id = any(builtins))
           or unit <> case when metric_id = 'cash' then 'TL' else 'adet' end)) then
      raise exception using errcode = '22023', message = 'Invalid or duplicate performance item';
    end if;
    if metric_id in ('reviewTotal','reviewNew') and item->'actual' is distinct from 'null'::jsonb then
      raise exception using errcode = '22023', message = 'Google actuals are read only';
    end if;
    foreach number_value in array array[item->'target',item->'actual']
    loop
      if number_value = 'null'::jsonb then continue; end if;
      if jsonb_typeof(number_value) is distinct from 'number' then
        raise exception using errcode = '22023', message = 'Invalid performance value';
      end if;
      amount := (number_value #>> '{}')::numeric;
      if amount < 0 or amount > 999999999999 or amount <> round(amount, 2)
         or (unit = 'adet' and amount <> trunc(amount)) or (unit = '%' and amount > 100) then
        raise exception using errcode = '22023', message = 'Performance value out of range';
      end if;
    end loop;
    seen_ids := array_append(seen_ids, metric_id);
    seen_names := array_append(seen_names, lower(metric_name));
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'id', metric_id, 'name', metric_name, 'unit', unit,
      'target', item->'target', 'actual', item->'actual', 'custom', is_custom
    ));
  end loop;
  if not (seen_ids @> builtins) then
    raise exception using errcode = '22023', message = 'Required performance items missing';
  end if;

  if p_expected_version = 0 then
    insert into branch_goals_private.monthly_goals (branch_id, month, items, updated_by)
    values (branch_key, p_month, normalized, auth.uid())
    on conflict (branch_id, month) do nothing
    returning version into next_version;
  else
    update branch_goals_private.monthly_goals
    set items = normalized, version = version + 1, updated_at = now(), updated_by = auth.uid()
    where branch_id = branch_key and month = p_month and version = p_expected_version
    returning version into next_version;
  end if;
  if next_version is null then
    raise exception using errcode = '40001', message = 'Performance plan version changed';
  end if;
  return jsonb_build_object('version', next_version);
end;
$$;

create function public.branch_performance_read(p_branch text, p_month date)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select branch_goals_private.read_month(p_branch, p_month); $$;

create function public.branch_performance_save(p_branch text, p_month date, p_expected_version integer, p_items jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$ select branch_goals_private.save_month(p_branch, p_month, p_expected_version, p_items); $$;

revoke execute on all functions in schema branch_goals_private from public, anon, authenticated;
revoke execute on function public.branch_performance_read(text,date),
  public.branch_performance_save(text,date,integer,jsonb) from public, anon, authenticated;
grant execute on function branch_goals_private.read_month(text,date),
  branch_goals_private.save_month(text,date,integer,jsonb),
  public.branch_performance_read(text,date),
  public.branch_performance_save(text,date,integer,jsonb) to authenticated;

