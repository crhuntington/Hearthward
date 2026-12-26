-- Change 4: store only a Google Place ID on partner rows.
-- Idempotent. Compatible with 001–011. Never deletes or overwrites existing data.
-- RLS policies on home_partners and agent_partners stay unchanged.

alter table if exists public.home_partners
  add column if not exists google_place_id text;

alter table if exists public.home_partners
  add column if not exists google_place_id_checked_at timestamptz;

alter table if exists public.agent_partners
  add column if not exists google_place_id text;

alter table if exists public.agent_partners
  add column if not exists google_place_id_checked_at timestamptz;

create index if not exists home_partners_google_place_id_idx
  on public.home_partners (google_place_id)
  where google_place_id is not null;

create index if not exists agent_partners_google_place_id_idx
  on public.agent_partners (google_place_id)
  where google_place_id is not null;
