-- Toft initial schema
-- Idempotent: safe to re-run against an existing project.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'homeowner' check (role in ('homeowner', 'agent', 'lender')),
  company text,
  phone text,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.homes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  agent_id uuid references public.profiles (id) on delete set null,
  name text,
  address text,
  city text,
  state text,
  zip text,
  year_built integer,
  sqft integer,
  home_type text,
  created_at timestamptz not null default now()
);

create table if not exists public.home_systems (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  system_key text not null,
  name text not null,
  category text,
  enabled boolean not null default true,
  install_year integer,
  brand text,
  model text,
  notes text,
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  unique (home_id, system_key)
);

create table if not exists public.maintenance_tasks (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  system_id uuid references public.home_systems (id) on delete set null,
  title text not null,
  description text,
  season text,
  frequency text,
  due_date date,
  status text not null default 'upcoming' check (status in ('upcoming', 'due', 'overdue', 'completed')),
  completed_at timestamptz,
  completed_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.appliances (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  name text not null,
  category text,
  brand text,
  model text,
  serial_number text,
  purchase_date date,
  warranty_expiry date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_invites (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.profiles (id) on delete cascade,
  homeowner_name text,
  homeowner_email text,
  home_address text,
  invite_token text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now()
);

create index if not exists homes_owner_id_idx on public.homes (owner_id);
create index if not exists homes_agent_id_idx on public.homes (agent_id);
create index if not exists home_systems_home_id_idx on public.home_systems (home_id);
create index if not exists maintenance_tasks_home_id_idx on public.maintenance_tasks (home_id);
create index if not exists maintenance_tasks_system_id_idx on public.maintenance_tasks (system_id);
create index if not exists appliances_home_id_idx on public.appliances (home_id);
create index if not exists agent_invites_agent_id_idx on public.agent_invites (agent_id);
create index if not exists agent_invites_token_idx on public.agent_invites (invite_token);

-- ---------------------------------------------------------------------------
-- Profile bootstrap
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, company, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'role', 'homeowner'),
    new.raw_user_meta_data ->> 'company',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(excluded.full_name, ''), public.profiles.full_name),
        role = coalesce(excluded.role, public.profiles.role);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Invite helpers (security definer so a signed-out visitor can preview a link)
-- ---------------------------------------------------------------------------

create or replace function public.get_invite_by_token(p_token text)
returns table (
  id uuid,
  agent_id uuid,
  homeowner_name text,
  homeowner_email text,
  home_address text,
  invite_token text,
  status text,
  agent_name text,
  agent_company text
)
language sql
security definer
set search_path = public
as $$
  select
    i.id,
    i.agent_id,
    i.homeowner_name,
    i.homeowner_email,
    i.home_address,
    i.invite_token,
    i.status,
    p.full_name as agent_name,
    p.company as agent_company
  from public.agent_invites i
  left join public.profiles p on p.id = i.agent_id
  where i.invite_token = p_token
  limit 1;
$$;

create or replace function public.accept_agent_invite(p_token text, p_home_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.agent_invites%rowtype;
  v_owner uuid;
begin
  select * into v_invite
  from public.agent_invites
  where invite_token = p_token
  for update;

  if not found then
    raise exception 'Invite not found';
  end if;

  select owner_id into v_owner from public.homes where id = p_home_id;
  if v_owner is distinct from auth.uid() then
    raise exception 'Not allowed to attach this home';
  end if;

  update public.homes
    set agent_id = v_invite.agent_id
    where id = p_home_id;

  update public.agent_invites
    set status = 'accepted'
    where id = v_invite.id;
end;
$$;

grant execute on function public.get_invite_by_token(text) to anon, authenticated;
grant execute on function public.accept_agent_invite(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.homes enable row level security;
alter table public.home_systems enable row level security;
alter table public.maintenance_tasks enable row level security;
alter table public.appliances enable row level security;
alter table public.agent_invites enable row level security;

drop policy if exists "profiles_select_own_or_connected" on public.profiles;
create policy "profiles_select_own_or_connected"
  on public.profiles for select
  using (
    id = auth.uid()
    or exists (
      select 1 from public.homes h
      where h.agent_id = auth.uid() and h.owner_id = profiles.id
    )
    or exists (
      select 1 from public.homes h
      where h.owner_id = auth.uid() and h.agent_id = profiles.id
    )
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "homes_select_owner_or_agent" on public.homes;
create policy "homes_select_owner_or_agent"
  on public.homes for select
  using (owner_id = auth.uid() or agent_id = auth.uid());

drop policy if exists "homes_insert_owner" on public.homes;
create policy "homes_insert_owner"
  on public.homes for insert
  with check (owner_id = auth.uid());

drop policy if exists "homes_update_owner" on public.homes;
create policy "homes_update_owner"
  on public.homes for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "homes_delete_owner" on public.homes;
create policy "homes_delete_owner"
  on public.homes for delete
  using (owner_id = auth.uid());

drop policy if exists "home_systems_all_via_home" on public.home_systems;
create policy "home_systems_all_via_home"
  on public.home_systems for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = home_systems.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = home_systems.home_id and h.owner_id = auth.uid()
    )
  );

drop policy if exists "maintenance_tasks_all_via_home" on public.maintenance_tasks;
create policy "maintenance_tasks_all_via_home"
  on public.maintenance_tasks for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = maintenance_tasks.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = maintenance_tasks.home_id and h.owner_id = auth.uid()
    )
  );

drop policy if exists "appliances_all_via_home" on public.appliances;
create policy "appliances_all_via_home"
  on public.appliances for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = appliances.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = appliances.home_id and h.owner_id = auth.uid()
    )
  );

drop policy if exists "agent_invites_select_own" on public.agent_invites;
create policy "agent_invites_select_own"
  on public.agent_invites for select
  using (agent_id = auth.uid());

drop policy if exists "agent_invites_insert_own" on public.agent_invites;
create policy "agent_invites_insert_own"
  on public.agent_invites for insert
  with check (agent_id = auth.uid());

drop policy if exists "agent_invites_update_own" on public.agent_invites;
create policy "agent_invites_update_own"
  on public.agent_invites for update
  using (agent_id = auth.uid())
  with check (agent_id = auth.uid());

drop policy if exists "agent_invites_delete_own" on public.agent_invites;
create policy "agent_invites_delete_own"
  on public.agent_invites for delete
  using (agent_id = auth.uid());
