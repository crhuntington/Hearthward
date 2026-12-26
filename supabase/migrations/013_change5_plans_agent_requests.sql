-- Change 5: homeowner plans, coverage grace, and agent requests.
-- Idempotent. Compatible with 001–012. Never deletes or overwrites customer data.

create table if not exists public.app_settings (
  id text primary key default 'default',
  coverage_grace_days integer not null default 7,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, coverage_grace_days)
values ('default', 7)
on conflict (id) do nothing;

alter table public.support_settings
  add column if not exists coverage_grace_days integer not null default 7;

update public.support_settings
set coverage_grace_days = 7
where coverage_grace_days is null;

alter table public.profiles
  add column if not exists coverage_grace_ends_at timestamptz;

alter table public.homes
  add column if not exists coverage_grace_ends_at timestamptz;

create table if not exists public.agent_requests (
  id uuid primary key default gen_random_uuid(),
  homeowner_id uuid not null references auth.users (id) on delete cascade,
  home_id uuid references public.homes (id) on delete set null,
  name text not null,
  phone text,
  email text not null,
  area text not null,
  contact_method text not null check (contact_method in ('Text', 'Call', 'Email')),
  best_time text,
  reason text,
  status text not null default 'new' check (status in ('new', 'matched', 'invited', 'connected', 'cancelled')),
  agent_id uuid references auth.users (id) on delete set null,
  passed_agent_ids uuid[] not null default '{}',
  consent_text text not null,
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_requests_homeowner_id_idx
  on public.agent_requests (homeowner_id, created_at desc);
create index if not exists agent_requests_agent_id_idx
  on public.agent_requests (agent_id)
  where agent_id is not null;
create index if not exists agent_requests_status_idx
  on public.agent_requests (status, created_at desc);

create unique index if not exists agent_requests_one_open_per_homeowner
  on public.agent_requests (homeowner_id)
  where status in ('new', 'matched', 'invited');

create table if not exists public.coverage_notifications (
  id uuid primary key default gen_random_uuid(),
  homeowner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  body text not null,
  queued_at timestamptz not null default now(),
  sent_at timestamptz,
  test_mode boolean not null default true
);

create index if not exists coverage_notifications_homeowner_id_idx
  on public.coverage_notifications (homeowner_id, queued_at desc);

create or replace function public.is_toft_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
      and profiles.deleted_at is null
  )
  or exists (
    select 1
    from public.admin_roles
    where admin_roles.user_id = auth.uid()
  );
$$;

create or replace function public.touch_agent_requests_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists agent_requests_touch_updated_at on public.agent_requests;
create trigger agent_requests_touch_updated_at
  before update on public.agent_requests
  for each row execute function public.touch_agent_requests_updated_at();

create or replace function public.protect_agent_request_connect()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  -- Connecting always requires the homeowner. Agents and admins cannot self-connect.
  if new.status = 'connected' and old.status is distinct from 'connected' then
    if auth.uid() is distinct from old.homeowner_id then
      raise exception 'Connecting an agent requires the homeowner';
    end if;
    if old.status is distinct from 'invited' then
      raise exception 'A connect invite is required before connecting';
    end if;
  end if;

  if auth.uid() = old.agent_id and auth.uid() is distinct from old.homeowner_id then
    if old.status not in ('matched', 'invited') then
      raise exception 'Assigned agents can only update matched or invited requests';
    end if;
    if new.status not in ('invited', 'new') then
      raise exception 'Agents can only invite or pass a request';
    end if;
    if new.homeowner_id is distinct from old.homeowner_id
      or new.consent_text is distinct from old.consent_text
      or new.consent_at is distinct from old.consent_at then
      raise exception 'Agents cannot change homeowner request details';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_agent_request_connect on public.agent_requests;
create trigger protect_agent_request_connect
  before update on public.agent_requests
  for each row execute function public.protect_agent_request_connect();

alter table public.app_settings enable row level security;
alter table public.agent_requests enable row level security;
alter table public.coverage_notifications enable row level security;

drop policy if exists "app_settings_select_authenticated" on public.app_settings;
create policy "app_settings_select_authenticated" on public.app_settings
  for select to authenticated
  using (true);

drop policy if exists "app_settings_write_admin" on public.app_settings;
create policy "app_settings_write_admin" on public.app_settings
  for all to authenticated
  using (public.is_toft_admin())
  with check (public.is_toft_admin());

drop policy if exists "agent_requests_select_homeowner" on public.agent_requests;
create policy "agent_requests_select_homeowner" on public.agent_requests
  for select to authenticated
  using (homeowner_id = auth.uid());

drop policy if exists "agent_requests_insert_homeowner" on public.agent_requests;
create policy "agent_requests_insert_homeowner" on public.agent_requests
  for insert to authenticated
  with check (
    homeowner_id = auth.uid()
    and status = 'new'
    and agent_id is null
  );

drop policy if exists "agent_requests_update_homeowner" on public.agent_requests;
create policy "agent_requests_update_homeowner" on public.agent_requests
  for update to authenticated
  using (homeowner_id = auth.uid())
  with check (homeowner_id = auth.uid());

drop policy if exists "agent_requests_select_assigned_agent" on public.agent_requests;
create policy "agent_requests_select_assigned_agent" on public.agent_requests
  for select to authenticated
  using (
    agent_id = auth.uid()
    and status in ('matched', 'invited')
  );

drop policy if exists "agent_requests_update_assigned_agent" on public.agent_requests;
create policy "agent_requests_update_assigned_agent" on public.agent_requests
  for update to authenticated
  using (
    agent_id = auth.uid()
    and status in ('matched', 'invited')
  )
  with check (
    status in ('invited', 'new')
    and (
      (status = 'invited' and agent_id = auth.uid())
      or (status = 'new' and agent_id is null)
    )
  );

drop policy if exists "agent_requests_select_admin" on public.agent_requests;
create policy "agent_requests_select_admin" on public.agent_requests
  for select to authenticated
  using (public.is_toft_admin());

drop policy if exists "agent_requests_update_admin" on public.agent_requests;
create policy "agent_requests_update_admin" on public.agent_requests
  for update to authenticated
  using (public.is_toft_admin())
  with check (
    public.is_toft_admin()
    and status in ('new', 'matched', 'invited', 'cancelled')
  );

grant usage on schema public to service_role;
grant all on table public.app_settings to service_role;
grant all on table public.agent_requests to service_role;
grant all on table public.coverage_notifications to service_role;

grant select on table public.app_settings to authenticated;
grant select, insert, update on table public.agent_requests to authenticated;

revoke all on table public.app_settings from anon;
revoke all on table public.agent_requests from anon;
revoke all on table public.coverage_notifications from anon, authenticated;
revoke delete on table public.agent_requests from authenticated;
revoke insert, update, delete on table public.app_settings from anon;
