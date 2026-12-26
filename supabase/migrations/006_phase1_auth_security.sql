-- Toft Phase 1: login, invites, password emails, and admin security lockdown
-- Idempotent. Compatible with 001–005. Does not delete data.

alter table public.profiles add column if not exists setup_step integer;
alter table public.profiles alter column setup_step set default 0;
update public.profiles set setup_step = 0 where setup_step is null;
alter table public.profiles alter column setup_step set not null;

alter table public.profiles add column if not exists setup_updated_at timestamptz;

alter table public.profiles add column if not exists must_change_password boolean;
alter table public.profiles alter column must_change_password set default false;
update public.profiles set must_change_password = false where must_change_password is null;
alter table public.profiles alter column must_change_password set not null;

-- Public sign-up must never create an admin profile.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  safe_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'homeowner');
  if requested_role in ('homeowner', 'agent', 'lender') then
    safe_role := requested_role;
  else
    safe_role := 'homeowner';
  end if;

  insert into public.profiles (id, email, full_name, role, company, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    safe_role,
    new.raw_user_meta_data ->> 'company',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(excluded.full_name, ''), public.profiles.full_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Signed-in clients cannot change profiles.role (including escalating to admin).
create or replace function public.prevent_client_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only server admins can change account role';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_client_role_escalation on public.profiles;
create trigger prevent_client_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_client_role_escalation();

alter table public.profiles enable row level security;

grant select, insert, update, delete on table public.profiles to authenticated;
