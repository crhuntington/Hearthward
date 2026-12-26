-- Toft Phase 3: Stripe sandbox billing tables
-- Idempotent. Compatible with 001–007. Does not delete data.

create table if not exists public.billing_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  plan text,
  status text not null default 'inactive',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  card_brand text,
  card_last4 text,
  updated_at timestamptz not null default now()
);

create table if not exists public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  stripe_invoice_id text unique not null,
  stripe_charge_id text,
  stripe_payment_intent_id text,
  user_id uuid references auth.users (id) on delete set null,
  plan text,
  amount_cents integer not null,
  amount_refunded_cents integer not null default 0,
  status text not null,
  card_brand text,
  card_last4 text,
  failure_reason text,
  hosted_invoice_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_events (
  event_id text primary key,
  event_type text,
  processed_at timestamptz not null default now()
);

create index if not exists billing_customers_stripe_customer_id_idx
  on public.billing_customers (stripe_customer_id);
create index if not exists billing_customers_stripe_subscription_id_idx
  on public.billing_customers (stripe_subscription_id);
create index if not exists billing_customers_status_idx
  on public.billing_customers (status);
create index if not exists billing_invoices_user_id_idx
  on public.billing_invoices (user_id);
create index if not exists billing_invoices_created_at_idx
  on public.billing_invoices (created_at desc);
create index if not exists billing_invoices_status_idx
  on public.billing_invoices (status);
create index if not exists billing_invoices_stripe_charge_id_idx
  on public.billing_invoices (stripe_charge_id);
create index if not exists stripe_events_processed_at_idx
  on public.stripe_events (processed_at desc);

alter table public.billing_customers enable row level security;
alter table public.billing_invoices enable row level security;
alter table public.stripe_events enable row level security;

drop policy if exists "billing_customers_select_own" on public.billing_customers;
create policy "billing_customers_select_own" on public.billing_customers
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "billing_invoices_select_own" on public.billing_invoices;
create policy "billing_invoices_select_own" on public.billing_invoices
  for select to authenticated
  using (auth.uid() = user_id);

-- stripe_events is server-only. No public or authenticated policies.

grant usage on schema public to service_role;
grant all on table public.billing_customers to service_role;
grant all on table public.billing_invoices to service_role;
grant all on table public.stripe_events to service_role;

grant select on table public.billing_customers to authenticated;
grant select on table public.billing_invoices to authenticated;

revoke all on table public.stripe_events from anon, authenticated;
revoke insert, update, delete on table public.billing_customers from anon, authenticated;
revoke insert, update, delete on table public.billing_invoices from anon, authenticated;
