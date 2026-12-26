-- Change 8: scheduled tips, message sends, push subscriptions, and preferences.
-- Idempotent. Compatible with 001–014. Never deletes or overwrites customer data.

create table if not exists public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  system_key text,
  tip_key text,
  title text not null,
  body text not null,
  audience text not null default 'has' check (audience in ('has', 'all', 'agent', 'noagent', 'away')),
  send_push boolean not null default true,
  send_email boolean not null default false,
  send_date date not null,
  send_time time not null default '09:00',
  repeat_yearly boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled', 'paused', 'sent', 'cancelled')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scheduled_messages_status_date_idx
  on public.scheduled_messages (status, send_date, send_time);
create index if not exists scheduled_messages_tip_key_idx
  on public.scheduled_messages (tip_key)
  where tip_key is not null;

create table if not exists public.message_sends (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.scheduled_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  channel text not null check (channel in ('push', 'email')),
  send_year integer not null default extract(year from now())::integer,
  sent_at timestamptz not null default now(),
  opened_at timestamptz,
  tapped_at timestamptz,
  failed_reason text,
  unique (message_id, user_id, channel, send_year)
);

create index if not exists message_sends_message_id_idx
  on public.message_sends (message_id, sent_at desc);
create index if not exists message_sends_user_id_idx
  on public.message_sends (user_id, sent_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  device text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

create table if not exists public.message_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_tips boolean not null default true,
  email_tips boolean not null default true,
  push_tasks boolean not null default true,
  email_report boolean not null default true,
  unsubscribed_at timestamptz,
  timezone text not null default 'America/Denver',
  tip_of_week_hidden_until date,
  updated_at timestamptz not null default now()
);

-- Helper for the "opened the app on 4+ days this month" admin stat.
-- Kept off the required preference columns so customer preference writes stay simple.
alter table public.message_preferences
  add column if not exists app_open_days date[] not null default '{}';

create table if not exists public.message_settings (
  id text primary key default 'default',
  weekly_limit integer not null default 2,
  auto_monthly_report boolean not null default false,
  auto_log_cost boolean not null default false,
  auto_we_miss_you boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.message_settings (id, weekly_limit, auto_monthly_report, auto_log_cost, auto_we_miss_you)
values ('default', 2, false, false, false)
on conflict (id) do nothing;

-- Stable automatic-message rows so message_sends can reference them.
insert into public.scheduled_messages (
  id, system_key, tip_key, title, body, audience, send_push, send_email, send_date, send_time, repeat_yearly, status
) values
  (
    '00000000-0000-4000-8000-000000000081',
    'auto_monthly_report',
    'auto:monthly_report',
    'Monthly home report',
    'Your monthly home report is ready.',
    'all',
    false,
    true,
    '2099-01-01',
    '09:00',
    true,
    'paused'
  ),
  (
    '00000000-0000-4000-8000-000000000082',
    'auto_log_cost',
    'auto:log_cost',
    'Log the cost?',
    'You marked a task done. Add the cost while it is fresh.',
    'all',
    true,
    false,
    '2099-01-01',
    '09:00',
    false,
    'paused'
  ),
  (
    '00000000-0000-4000-8000-000000000083',
    'auto_we_miss_you',
    'auto:we_miss_you',
    'We miss you',
    'Your home still has a few things coming up. Open Toft when you have a minute.',
    'away',
    true,
    true,
    '2099-01-01',
    '09:00',
    false,
    'paused'
  )
on conflict (id) do nothing;

create or replace function public.touch_scheduled_messages_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists scheduled_messages_touch_updated_at on public.scheduled_messages;
create trigger scheduled_messages_touch_updated_at
  before update on public.scheduled_messages
  for each row execute function public.touch_scheduled_messages_updated_at();

create or replace function public.touch_message_preferences_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists message_preferences_touch_updated_at on public.message_preferences;
create trigger message_preferences_touch_updated_at
  before update on public.message_preferences
  for each row execute function public.touch_message_preferences_updated_at();

create or replace function public.touch_message_settings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists message_settings_touch_updated_at on public.message_settings;
create trigger message_settings_touch_updated_at
  before update on public.message_settings
  for each row execute function public.touch_message_settings_updated_at();

create or replace function public.is_toft_tips_writer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_roles
    where admin_roles.user_id = auth.uid()
      and admin_roles.role in ('super_admin', 'admin')
  )
  or (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'admin'
        and profiles.deleted_at is null
    )
    and not exists (
      select 1
      from public.admin_roles
      where admin_roles.user_id = auth.uid()
        and admin_roles.role = 'cs_rep'
    )
  );
$$;

revoke all on function public.is_toft_tips_writer() from public;
grant execute on function public.is_toft_tips_writer() to authenticated, service_role;

alter table public.scheduled_messages enable row level security;
alter table public.message_sends enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.message_preferences enable row level security;
alter table public.message_settings enable row level security;

drop policy if exists "scheduled_messages_select_admin" on public.scheduled_messages;
create policy "scheduled_messages_select_admin" on public.scheduled_messages
  for select to authenticated
  using (public.is_toft_admin());

drop policy if exists "scheduled_messages_write_admin" on public.scheduled_messages;
create policy "scheduled_messages_write_admin" on public.scheduled_messages
  for all to authenticated
  using (public.is_toft_tips_writer())
  with check (public.is_toft_tips_writer());

drop policy if exists "message_sends_select_admin" on public.message_sends;
create policy "message_sends_select_admin" on public.message_sends
  for select to authenticated
  using (public.is_toft_admin());

drop policy if exists "message_sends_write_admin" on public.message_sends;
create policy "message_sends_write_admin" on public.message_sends
  for all to authenticated
  using (public.is_toft_tips_writer())
  with check (public.is_toft_tips_writer());

drop policy if exists "message_settings_select_admin" on public.message_settings;
create policy "message_settings_select_admin" on public.message_settings
  for select to authenticated
  using (public.is_toft_admin());

drop policy if exists "message_settings_write_admin" on public.message_settings;
create policy "message_settings_write_admin" on public.message_settings
  for all to authenticated
  using (public.is_toft_tips_writer())
  with check (public.is_toft_tips_writer());

drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "message_preferences_own" on public.message_preferences;
create policy "message_preferences_own" on public.message_preferences
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant usage on schema public to service_role;
grant all on table public.scheduled_messages to service_role;
grant all on table public.message_sends to service_role;
grant all on table public.push_subscriptions to service_role;
grant all on table public.message_preferences to service_role;
grant all on table public.message_settings to service_role;

grant select on table public.scheduled_messages to authenticated;
grant select on table public.message_sends to authenticated;
grant select on table public.message_settings to authenticated;
grant select, insert, update, delete on table public.scheduled_messages to authenticated;
grant select, insert, update, delete on table public.message_sends to authenticated;
grant select, insert, update, delete on table public.message_settings to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select, insert, update, delete on table public.message_preferences to authenticated;

revoke all on table public.scheduled_messages from anon;
revoke all on table public.message_sends from anon;
revoke all on table public.push_subscriptions from anon;
revoke all on table public.message_preferences from anon;
revoke all on table public.message_settings from anon;
