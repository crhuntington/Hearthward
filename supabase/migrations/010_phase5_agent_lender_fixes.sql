-- Toft Phase 5: agent tasks, bulk messages, text consent, partners, home members, sales reps
-- Idempotent. Compatible with 001–009. Does not delete data.

create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references auth.users (id) on delete cascade,
  client_id text,
  client_name text,
  text text not null,
  due_date date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bulk_messages (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references auth.users (id) on delete cascade,
  title text,
  body text not null,
  audience text not null,
  channels text[] not null default array['in_app']::text[],
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent', 'cancelled')),
  send_at timestamptz,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bulk_message_recipients (
  id uuid primary key default gen_random_uuid(),
  bulk_message_id uuid not null references public.bulk_messages (id) on delete cascade,
  client_id text not null,
  client_name text,
  channel text not null,
  status text not null default 'queued',
  error_reason text,
  sent_at timestamptz,
  opened_at timestamptz
);

create table if not exists public.text_consent (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  phone text,
  client_timezone text not null default 'America/Denver',
  agreed_at timestamptz,
  source text,
  opted_out_at timestamptz,
  unique (agent_id, client_id)
);

create table if not exists public.agent_partners (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text not null,
  phone text,
  website text,
  status text not null default 'Active',
  created_at timestamptz not null default now()
);

create table if not exists public.home_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  property_id text,
  email text not null,
  name text,
  role text not null default 'Co-owner',
  tab_access jsonb not null default '["Home","Maintenance","Value","Partners","Vault"]'::jsonb,
  status text not null default 'Invited',
  created_at timestamptz not null default now()
);

create table if not exists public.sales_reps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  status text not null default 'Active',
  created_at timestamptz not null default now()
);

create index if not exists agent_tasks_agent_id_idx on public.agent_tasks (agent_id, created_at desc);
create index if not exists bulk_messages_agent_id_idx on public.bulk_messages (agent_id, created_at desc);
create index if not exists bulk_message_recipients_message_idx on public.bulk_message_recipients (bulk_message_id);
create index if not exists text_consent_agent_client_idx on public.text_consent (agent_id, client_id);
create index if not exists text_consent_phone_idx on public.text_consent (phone);
create index if not exists agent_partners_agent_id_idx on public.agent_partners (agent_id, created_at desc);
create index if not exists home_members_owner_id_idx on public.home_members (owner_id, created_at desc);
create index if not exists sales_reps_email_idx on public.sales_reps (email);

alter table public.agent_tasks enable row level security;
alter table public.bulk_messages enable row level security;
alter table public.bulk_message_recipients enable row level security;
alter table public.text_consent enable row level security;
alter table public.agent_partners enable row level security;
alter table public.home_members enable row level security;
alter table public.sales_reps enable row level security;

drop policy if exists "agent_tasks_own" on public.agent_tasks;
create policy "agent_tasks_own" on public.agent_tasks
  for all to authenticated
  using (auth.uid() = agent_id)
  with check (auth.uid() = agent_id);

drop policy if exists "bulk_messages_own" on public.bulk_messages;
create policy "bulk_messages_own" on public.bulk_messages
  for all to authenticated
  using (auth.uid() = agent_id)
  with check (auth.uid() = agent_id);

drop policy if exists "bulk_message_recipients_own" on public.bulk_message_recipients;
create policy "bulk_message_recipients_own" on public.bulk_message_recipients
  for all to authenticated
  using (
    exists (
      select 1 from public.bulk_messages
      where bulk_messages.id = bulk_message_recipients.bulk_message_id
        and bulk_messages.agent_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.bulk_messages
      where bulk_messages.id = bulk_message_recipients.bulk_message_id
        and bulk_messages.agent_id = auth.uid()
    )
  );

drop policy if exists "text_consent_own" on public.text_consent;
create policy "text_consent_own" on public.text_consent
  for all to authenticated
  using (auth.uid() = agent_id)
  with check (auth.uid() = agent_id);

drop policy if exists "agent_partners_own" on public.agent_partners;
create policy "agent_partners_own" on public.agent_partners
  for all to authenticated
  using (auth.uid() = agent_id)
  with check (auth.uid() = agent_id);

drop policy if exists "home_members_own" on public.home_members;
create policy "home_members_own" on public.home_members
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- sales_reps is server-only. No public or authenticated policies.

grant usage on schema public to service_role;
grant all on table public.agent_tasks to service_role;
grant all on table public.bulk_messages to service_role;
grant all on table public.bulk_message_recipients to service_role;
grant all on table public.text_consent to service_role;
grant all on table public.agent_partners to service_role;
grant all on table public.home_members to service_role;
grant all on table public.sales_reps to service_role;
grant all on all sequences in schema public to service_role;

grant select, insert, update, delete on table public.agent_tasks to authenticated;
grant select, insert, update, delete on table public.bulk_messages to authenticated;
grant select, insert, update, delete on table public.bulk_message_recipients to authenticated;
grant select, insert, update, delete on table public.text_consent to authenticated;
grant select, insert, update, delete on table public.agent_partners to authenticated;
grant select, insert, update, delete on table public.home_members to authenticated;

revoke all on table public.sales_reps from anon, authenticated;
revoke all on table public.agent_tasks from anon;
revoke all on table public.bulk_messages from anon;
revoke all on table public.bulk_message_recipients from anon;
revoke all on table public.text_consent from anon;
revoke all on table public.agent_partners from anon;
revoke all on table public.home_members from anon;
