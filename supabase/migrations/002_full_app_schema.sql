-- Toft full-app schema additions
-- Idempotent: safe to re-run. Compatible with 001_initial_schema.sql.

-- Extra home valuation / mortgage fields
alter table public.homes add column if not exists estimated_value numeric;
alter table public.homes add column if not exists purchase_price numeric;
alter table public.homes add column if not exists mortgage_balance numeric;
alter table public.homes add column if not exists interest_rate numeric;
alter table public.homes add column if not exists monthly_payment numeric;
alter table public.homes add column if not exists bedrooms numeric;
alter table public.homes add column if not exists bathrooms numeric;
alter table public.homes add column if not exists lot_size text;
alter table public.homes add column if not exists lender_name text;
alter table public.homes add column if not exists loan_term integer;
alter table public.homes add column if not exists origination_date text;
alter table public.homes add column if not exists property_tax numeric;
alter table public.homes add column if not exists insurance numeric;

alter table public.maintenance_tasks add column if not exists completed_cost numeric;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  home_id uuid references public.homes (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  recipient_id uuid references public.profiles (id) on delete set null,
  thread_key text,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  audience text,
  status text not null default 'sent' check (status in ('scheduled', 'sent')),
  created_at timestamptz not null default now()
);

create table if not exists public.partner_inquiries (
  id uuid primary key default gen_random_uuid(),
  home_id uuid references public.homes (id) on delete cascade,
  requester_id uuid references public.profiles (id) on delete set null,
  partner_name text not null,
  message text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.home_partners (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  name text not null,
  category text,
  phone text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists messages_home_id_idx on public.messages (home_id);
create index if not exists broadcasts_author_id_idx on public.broadcasts (author_id);
create index if not exists partner_inquiries_home_id_idx on public.partner_inquiries (home_id);
create index if not exists home_partners_home_id_idx on public.home_partners (home_id);

alter table public.messages enable row level security;
alter table public.broadcasts enable row level security;
alter table public.partner_inquiries enable row level security;
alter table public.home_partners enable row level security;

drop policy if exists "messages_participants" on public.messages;
create policy "messages_participants"
  on public.messages for all
  using (sender_id = auth.uid() or recipient_id = auth.uid())
  with check (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "broadcasts_author_or_reader" on public.broadcasts;
create policy "broadcasts_author_or_reader"
  on public.broadcasts for select
  using (true);

drop policy if exists "broadcasts_insert_own" on public.broadcasts;
create policy "broadcasts_insert_own"
  on public.broadcasts for insert
  with check (author_id = auth.uid());

drop policy if exists "broadcasts_update_own" on public.broadcasts;
create policy "broadcasts_update_own"
  on public.broadcasts for update
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists "partner_inquiries_owner" on public.partner_inquiries;
create policy "partner_inquiries_owner"
  on public.partner_inquiries for all
  using (requester_id = auth.uid())
  with check (requester_id = auth.uid());

drop policy if exists "home_partners_via_home" on public.home_partners;
create policy "home_partners_via_home"
  on public.home_partners for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = home_partners.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = home_partners.home_id and h.owner_id = auth.uid()
    )
  );

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.homes to authenticated;
grant select, insert, update, delete on table public.home_systems to authenticated;
grant select, insert, update, delete on table public.maintenance_tasks to authenticated;
grant select, insert, update, delete on table public.appliances to authenticated;
grant select, insert, update, delete on table public.agent_invites to authenticated;
grant select, insert, update, delete on table public.messages to authenticated;
grant select, insert, update, delete on table public.broadcasts to authenticated;
grant select, insert, update, delete on table public.partner_inquiries to authenticated;
grant select, insert, update, delete on table public.home_partners to authenticated;
grant select on table public.broadcasts to anon;
