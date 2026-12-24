-- Toft homeowner parity (Pass 1)
-- Idempotent: safe to re-run. Compatible with 001, 002, and 003.
-- The app falls back locally if these optional columns/tables are not migrated yet.

alter table public.homes add column if not exists share_equity_with_lender boolean default true;
alter table public.homes add column if not exists notify_maint boolean default true;
alter table public.homes add column if not exists notify_agent boolean default true;
alter table public.homes add column if not exists notify_equity boolean default true;

alter table public.profiles add column if not exists license_number text;
alter table public.profiles add column if not exists nmls_number text;
alter table public.profiles add column if not exists extra_disclosure text;
alter table public.profiles add column if not exists onboarding_tour_done boolean default false;
alter table public.profiles add column if not exists checklist_dismissed boolean default false;
alter table public.profiles add column if not exists photo_url text;
alter table public.profiles add column if not exists service_areas text;
alter table public.profiles add column if not exists two_factor_enabled boolean default false;
alter table public.profiles add column if not exists notify_maint boolean default true;
alter table public.profiles add column if not exists notify_agent boolean default true;
alter table public.profiles add column if not exists notify_equity boolean default true;

alter table public.maintenance_tasks add column if not exists completed_by text;
alter table public.maintenance_tasks add column if not exists frequency_days integer;
alter table public.maintenance_tasks add column if not exists reminder_lead_days integer;
alter table public.maintenance_tasks add column if not exists start_date date;
alter table public.maintenance_tasks add column if not exists diy_or_pro text;
alter table public.maintenance_tasks add column if not exists enabled boolean default true;

alter table public.appliances add column if not exists photos jsonb default '[]'::jsonb;
alter table public.appliances add column if not exists year_installed integer;
alter table public.appliances add column if not exists last_serviced date;
alter table public.appliances add column if not exists service_notes text;
alter table public.appliances add column if not exists details jsonb default '{}'::jsonb;

alter table public.home_documents add column if not exists file_data text;

create table if not exists public.task_history_events (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  task_id uuid,
  title text not null,
  action text not null check (action in ('completed', 'undone')),
  who text,
  notes text,
  cost numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.household_memberships (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invite_code text not null,
  created_at timestamptz not null default now(),
  unique (home_id, user_id)
);

create index if not exists task_history_events_home_id_idx on public.task_history_events (home_id);
create index if not exists household_memberships_user_id_idx on public.household_memberships (user_id);
create index if not exists household_memberships_invite_code_idx on public.household_memberships (invite_code);

alter table public.task_history_events enable row level security;
alter table public.household_memberships enable row level security;

drop policy if exists "task_history_events_via_home" on public.task_history_events;
create policy "task_history_events_via_home"
  on public.task_history_events for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = task_history_events.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = task_history_events.home_id and h.owner_id = auth.uid()
    )
  );

drop policy if exists "household_memberships_own" on public.household_memberships;
create policy "household_memberships_own"
  on public.household_memberships for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "homes_select_household_member" on public.homes;
create policy "homes_select_household_member"
  on public.homes for select
  using (
    exists (
      select 1 from public.household_memberships m
      where m.home_id = homes.id and m.user_id = auth.uid()
    )
  );

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.homes to authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.maintenance_tasks to authenticated;
grant select, insert, update, delete on table public.appliances to authenticated;
grant select, insert, update, delete on table public.home_documents to authenticated;
grant select, insert, update, delete on table public.task_history_events to authenticated;
grant select, insert, update, delete on table public.household_memberships to authenticated;
grant select, insert, update, delete on table public.messages to authenticated;
grant select, insert, update, delete on table public.home_partners to authenticated;
grant select, insert, update, delete on table public.partner_inquiries to authenticated;
