-- Toft Phase 2: admin accounts, roles, and immutable audit log
-- Idempotent. Compatible with 001–006. Does not delete data.

alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists website text;
alter table public.profiles add column if not exists office_address text;
alter table public.profiles add column if not exists plan text;
alter table public.profiles add column if not exists status text;
alter table public.profiles alter column status set default 'Setting Up';
update public.profiles set status = 'Setting Up' where status is null;
alter table public.profiles add column if not exists deleted_at timestamptz;
alter table public.profiles add column if not exists referrer text;
alter table public.profiles add column if not exists account_code text;

create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('super_admin', 'cs_rep')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_name text,
  target_id text,
  target_name text,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);
create index if not exists profiles_deleted_at_idx on public.profiles (deleted_at);
create index if not exists profiles_account_code_idx on public.profiles (account_code);

alter table public.admin_roles enable row level security;
alter table public.audit_log enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "admin_roles_select_own" on public.admin_roles;
create policy "admin_roles_select_own" on public.admin_roles
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "audit_log_select_admin" on public.audit_log;
create policy "audit_log_select_admin" on public.audit_log
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log rows are immutable';
end;
$$;

drop trigger if exists prevent_audit_log_mutation on public.audit_log;
create trigger prevent_audit_log_mutation
  before update or delete on public.audit_log
  for each row execute function public.prevent_audit_log_mutation();

create or replace function public.prevent_client_account_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if new.deleted_at is distinct from old.deleted_at
      or new.status is distinct from old.status
      or new.plan is distinct from old.plan
      or new.account_code is distinct from old.account_code
      or new.referrer is distinct from old.referrer then
      raise exception 'Only server admins can change account admin fields';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_client_account_admin_fields on public.profiles;
create trigger prevent_client_account_admin_fields
  before update on public.profiles
  for each row execute function public.prevent_client_account_admin_fields();

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

grant select on table public.admin_roles to authenticated;
grant select on table public.audit_log to authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
