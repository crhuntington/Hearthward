-- Change 2: service log entries, private files, household-only access
-- Idempotent. Compatible with 001–010. Never deletes customer data.

create table if not exists public.service_entries (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null,
  system_key text,
  custom_appliance_id text,
  title text not null,
  service_date date not null,
  cost_cents integer,
  provider text,
  notes text,
  type text not null default 'diy' check (type in ('diy', 'pro', 'repair', 'inspection')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_files (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.service_entries (id) on delete cascade,
  home_id uuid not null,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists service_entries_home_id_idx on public.service_entries (home_id, service_date desc);
create index if not exists service_entries_system_key_idx on public.service_entries (home_id, system_key);
create index if not exists service_entries_custom_appliance_id_idx on public.service_entries (home_id, custom_appliance_id);
create index if not exists service_files_entry_id_idx on public.service_files (entry_id);
create index if not exists service_files_home_id_idx on public.service_files (home_id);

create or replace function public.can_access_home_service_data(target_home_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  user_email text;
  has_homes_user_id boolean;
begin
  if uid is null or target_home_id is null then
    return false;
  end if;

  -- Owner: homes.owner_id is the canonical column in 001–010.
  -- homes.user_id is checked only if a later schema added it.
  if exists (
    select 1
    from public.homes h
    where h.id = target_home_id
      and h.owner_id = uid
  ) then
    return true;
  end if;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'homes'
      and column_name = 'user_id'
  ) into has_homes_user_id;

  if has_homes_user_id then
    if exists (
      select 1
      from public.homes h
      where h.id = target_home_id
        and (to_jsonb(h) ->> 'user_id')::uuid = uid
    ) then
      return true;
    end if;
  end if;

  -- Connected agents and lenders never receive service costs or files,
  -- even when homes.agent_id or a lender connection matches auth.uid().

  if to_regclass('public.household_memberships') is not null then
    if exists (
      select 1
      from public.household_memberships m
      where m.home_id = target_home_id
        and m.user_id = uid
    ) then
      return true;
    end if;
  end if;

  select p.email into user_email
  from public.profiles p
  where p.id = uid;

  if user_email is not null and to_regclass('public.shared_access_members') is not null then
    if exists (
      select 1
      from public.shared_access_members s
      where s.home_id = target_home_id
        and s.email is not null
        and lower(s.email) = lower(user_email)
        and s.status = 'joined'
        and (s.access_expires is null or s.access_expires >= current_date)
    ) then
      return true;
    end if;
  end if;

  if user_email is not null and to_regclass('public.home_members') is not null then
    if exists (
      select 1
      from public.home_members hm
      where hm.property_id = target_home_id::text
        and lower(hm.email) = lower(user_email)
        and lower(coalesce(hm.status, '')) in ('active', 'joined', 'accepted')
    ) then
      return true;
    end if;
  end if;

  return false;
end;
$$;

revoke all on function public.can_access_home_service_data(uuid) from public;
grant execute on function public.can_access_home_service_data(uuid) to authenticated, service_role;

create or replace function public.service_files_object_home_id(object_name text)
returns uuid
language plpgsql
immutable
as $$
declare
  first_segment text;
begin
  first_segment := split_part(coalesce(object_name, ''), '/', 1);
  if first_segment ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return first_segment::uuid;
  end if;
  return null;
end;
$$;

revoke all on function public.service_files_object_home_id(text) from public;
grant execute on function public.service_files_object_home_id(text) to authenticated, service_role;

alter table public.service_entries enable row level security;
alter table public.service_files enable row level security;

drop policy if exists "service_entries_household" on public.service_entries;
create policy "service_entries_household"
  on public.service_entries
  for all
  to authenticated
  using (public.can_access_home_service_data(home_id))
  with check (public.can_access_home_service_data(home_id));

drop policy if exists "service_files_household" on public.service_files;
create policy "service_files_household"
  on public.service_files
  for all
  to authenticated
  using (public.can_access_home_service_data(home_id))
  with check (public.can_access_home_service_data(home_id));

-- Tighten the older system_service_logs policy that allowed h.agent_id = auth.uid().
do $$
begin
  if to_regclass('public.system_service_logs') is not null then
    execute 'alter table public.system_service_logs enable row level security';
    execute 'drop policy if exists "system_service_logs_via_home" on public.system_service_logs';
    execute $policy$
      create policy "system_service_logs_via_home"
        on public.system_service_logs
        for all
        to authenticated
        using (public.can_access_home_service_data(home_id))
        with check (public.can_access_home_service_data(home_id))
    $policy$;
  end if;
end
$$;

-- Copy existing system_service_logs into service_entries without duplicating or deleting.
do $$
begin
  if to_regclass('public.system_service_logs') is not null then
    insert into public.service_entries (
      id,
      home_id,
      system_key,
      custom_appliance_id,
      title,
      service_date,
      cost_cents,
      provider,
      notes,
      type,
      created_at,
      updated_at
    )
    select
      ssl.id,
      ssl.home_id,
      hs.system_key,
      case
        when hs.id is null then ssl.system_id::text
        else null
      end,
      ssl.title,
      coalesce(ssl.service_date, ssl.created_at::date, current_date),
      case
        when ssl.cost is null then null
        else round(ssl.cost * 100)::integer
      end,
      null,
      ssl.notes,
      case ssl.kind
        when 'Pro service' then 'pro'
        when 'Repair' then 'repair'
        when 'Inspection' then 'inspection'
        else 'diy'
      end,
      coalesce(ssl.created_at, now()),
      coalesce(ssl.created_at, now())
    from public.system_service_logs ssl
    left join public.home_systems hs on hs.id = ssl.system_id
    where not exists (
      select 1 from public.service_entries se where se.id = ssl.id
    );
  end if;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'service-files',
  'service-files',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "service_files_storage_select" on storage.objects;
create policy "service_files_storage_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'service-files'
    and public.can_access_home_service_data(public.service_files_object_home_id(name))
  );

drop policy if exists "service_files_storage_insert" on storage.objects;
create policy "service_files_storage_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'service-files'
    and public.can_access_home_service_data(public.service_files_object_home_id(name))
  );

drop policy if exists "service_files_storage_update" on storage.objects;
create policy "service_files_storage_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'service-files'
    and public.can_access_home_service_data(public.service_files_object_home_id(name))
  )
  with check (
    bucket_id = 'service-files'
    and public.can_access_home_service_data(public.service_files_object_home_id(name))
  );

drop policy if exists "service_files_storage_delete" on storage.objects;
create policy "service_files_storage_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'service-files'
    and public.can_access_home_service_data(public.service_files_object_home_id(name))
  );

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.service_entries to authenticated;
grant select, insert, update, delete on table public.service_files to authenticated;
grant all on table public.service_entries to service_role;
grant all on table public.service_files to service_role;
revoke all on table public.service_entries from anon;
revoke all on table public.service_files from anon;
