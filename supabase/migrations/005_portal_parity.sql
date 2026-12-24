-- Toft portal parity (Pass 2)
-- Idempotent. Compatible with 001–004. App falls back locally if not applied.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('homeowner', 'agent', 'lender', 'admin'));

alter table public.profiles add column if not exists title text;
alter table public.profiles add column if not exists website text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists brand_color text;
alter table public.profiles add column if not exists auto_accept boolean default true;
alter table public.profiles add column if not exists notify_inquiries boolean default true;
alter table public.profiles add column if not exists notify_rate_drop boolean default true;
alter table public.profiles add column if not exists notify_digest boolean default false;
alter table public.profiles add column if not exists notification_email text;

create table if not exists public.portal_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.portal_state enable row level security;

drop policy if exists "portal_state_own" on public.portal_state;
create policy "portal_state_own" on public.portal_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.portal_state to authenticated;
