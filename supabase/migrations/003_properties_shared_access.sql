-- Toft properties, shared access, documents, and service logs
-- Idempotent: safe to re-run. Compatible with 001 and 002.

-- Extra home / property columns
alter table public.homes add column if not exists nickname text;
alter table public.homes add column if not exists property_type text;
alter table public.homes add column if not exists bedrooms numeric;
alter table public.homes add column if not exists bathrooms numeric;
alter table public.homes add column if not exists lot_size text;
alter table public.homes add column if not exists lender_name text;
alter table public.homes add column if not exists loan_term integer;
alter table public.homes add column if not exists loan_term_years integer;
alter table public.homes add column if not exists origination_date text;
alter table public.homes add column if not exists loan_origination_date text;
alter table public.homes add column if not exists property_tax numeric;
alter table public.homes add column if not exists annual_property_tax numeric;
alter table public.homes add column if not exists insurance numeric;
alter table public.homes add column if not exists annual_insurance numeric;
alter table public.homes add column if not exists invite_code text;
alter table public.homes add column if not exists lender_toft_id text;
alter table public.homes add column if not exists lender_connected boolean default true;
alter table public.homes add column if not exists agent_connected boolean default true;

alter table public.home_systems add column if not exists photos jsonb default '[]'::jsonb;
alter table public.home_systems add column if not exists details jsonb default '{}'::jsonb;

create table if not exists public.shared_access_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  home_id uuid not null references public.homes (id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'Family' check (role in ('Owner', 'Partner', 'Family', 'Tenant', 'Property Manager')),
  status text not null default 'pending' check (status in ('pending', 'joined', 'cancelled')),
  joined_at timestamptz,
  access_expires date,
  lease_note text,
  tab_home boolean not null default true,
  tab_maint boolean not null default true,
  tab_value boolean not null default false,
  tab_partners boolean not null default true,
  tab_profile boolean not null default false,
  doc_inspection boolean not null default true,
  doc_closing boolean not null default false,
  doc_insurance boolean not null default true,
  notify_maint boolean not null default true,
  notify_agent boolean not null default false,
  notify_equity boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.system_service_logs (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  system_id uuid not null references public.home_systems (id) on delete cascade,
  title text not null,
  notes text,
  service_date date,
  cost numeric,
  kind text not null default 'DIY' check (kind in ('DIY', 'Pro service', 'Repair', 'Inspection')),
  created_at timestamptz not null default now()
);

create table if not exists public.home_documents (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  name text not null,
  category text,
  file_name text,
  file_size text,
  mime_type text,
  uploaded_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists shared_access_members_owner_id_idx on public.shared_access_members (owner_id);
create index if not exists shared_access_members_home_id_idx on public.shared_access_members (home_id);
create index if not exists system_service_logs_home_id_idx on public.system_service_logs (home_id);
create index if not exists system_service_logs_system_id_idx on public.system_service_logs (system_id);
create index if not exists home_documents_home_id_idx on public.home_documents (home_id);
create index if not exists homes_invite_code_idx on public.homes (invite_code);

alter table public.shared_access_members enable row level security;
alter table public.system_service_logs enable row level security;
alter table public.home_documents enable row level security;

drop policy if exists "shared_access_members_owner" on public.shared_access_members;
create policy "shared_access_members_owner"
  on public.shared_access_members for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "system_service_logs_via_home" on public.system_service_logs;
create policy "system_service_logs_via_home"
  on public.system_service_logs for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = system_service_logs.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = system_service_logs.home_id and h.owner_id = auth.uid()
    )
  );

drop policy if exists "home_documents_via_home" on public.home_documents;
create policy "home_documents_via_home"
  on public.home_documents for all
  using (
    exists (
      select 1 from public.homes h
      where h.id = home_documents.home_id
        and (h.owner_id = auth.uid() or h.agent_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.homes h
      where h.id = home_documents.home_id and h.owner_id = auth.uid()
    )
  );

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.homes to authenticated;
grant select, insert, update, delete on table public.home_systems to authenticated;
grant select, insert, update, delete on table public.shared_access_members to authenticated;
grant select, insert, update, delete on table public.system_service_logs to authenticated;
grant select, insert, update, delete on table public.home_documents to authenticated;
