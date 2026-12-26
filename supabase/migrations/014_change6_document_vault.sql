-- Change 6: document vault rename/replace, private storage, and 7-day share links.
-- Idempotent. Compatible with 001–013. Never deletes or overwrites customer data.

alter table public.home_documents add column if not exists storage_path text;
alter table public.home_documents add column if not exists mime_type text;
alter table public.home_documents add column if not exists size_bytes bigint;
alter table public.home_documents add column if not exists updated_at timestamptz default now();

create table if not exists public.document_links (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.home_documents (id) on delete cascade,
  home_id uuid not null,
  created_by uuid references auth.users (id) on delete set null,
  sent_to text,
  token_hash text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists document_links_document_id_idx on public.document_links (document_id);
create index if not exists document_links_home_id_idx on public.document_links (home_id);
create index if not exists document_links_token_hash_idx on public.document_links (token_hash);
create index if not exists home_documents_storage_path_idx on public.home_documents (storage_path);

create or replace function public.can_access_home_documents(target_home_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  -- Household-only: owner, household memberships, and joined Shared Access.
  -- Connected agents and lenders never receive vault files through this check.
  return public.can_access_home_service_data(target_home_id);
end;
$$;

revoke all on function public.can_access_home_documents(uuid) from public;
grant execute on function public.can_access_home_documents(uuid) to authenticated, service_role;

create or replace function public.home_documents_object_home_id(object_name text)
returns uuid
language plpgsql
immutable
as $$
declare
  first_segment text;
begin
  first_segment := split_part(coalesce(object_name, ''), '/', 1);
  if first_segment ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return first_segment::uuid;
  end if;
  return null;
end;
$$;

revoke all on function public.home_documents_object_home_id(text) from public;
grant execute on function public.home_documents_object_home_id(text) to authenticated, service_role;

create or replace function public.can_view_home_document(target_home_id uuid, doc_name text, doc_category text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  user_email text;
  label text;
  member public.shared_access_members%rowtype;
begin
  if uid is null or target_home_id is null then
    return false;
  end if;

  if exists (
    select 1 from public.homes h
    where h.id = target_home_id and h.owner_id = uid
  ) then
    return true;
  end if;

  if to_regclass('public.household_memberships') is not null then
    if exists (
      select 1
      from public.household_memberships m
      where m.home_id = target_home_id
        and m.user_id = uid
    ) then
      -- Shared Access flags still apply when this user is a joined member.
      null;
    end if;
  end if;

  select p.email into user_email
  from public.profiles p
  where p.id = uid;

  if user_email is not null and to_regclass('public.shared_access_members') is not null then
    select * into member
    from public.shared_access_members s
    where s.home_id = target_home_id
      and s.email is not null
      and lower(s.email) = lower(user_email)
      and s.status = 'joined'
      and (s.access_expires is null or s.access_expires >= current_date)
    order by s.created_at desc
    limit 1;

    if found then
      label := lower(coalesce(doc_category, '') || ' ' || coalesce(doc_name, ''));
      if label like '%inspect%' then
        return member.doc_inspection;
      end if;
      if label like '%clos%' then
        return member.doc_closing;
      end if;
      if label like '%insur%' then
        return member.doc_insurance;
      end if;
      return true;
    end if;
  end if;

  if to_regclass('public.household_memberships') is not null then
    if exists (
      select 1
      from public.household_memberships m
      where m.home_id = target_home_id
        and m.user_id = uid
    ) then
      return true;
    end if;
  end if;

  if user_email is not null and to_regclass('public.home_members') is not null then
    if exists (
      select 1
      from public.home_members hm
      where hm.property_id = target_home_id::text
        and lower(hm.email) = lower(user_email)
        and lower(coalesce(hm.status, '')) in ('active', 'joined', 'accepted')
    ) then
      return true;
    end if;
  end if;

  return false;
end;
$$;

revoke all on function public.can_view_home_document(uuid, text, text) from public;
grant execute on function public.can_view_home_document(uuid, text, text) to authenticated, service_role;

alter table public.home_documents enable row level security;
alter table public.document_links enable row level security;

drop policy if exists "home_documents_via_home" on public.home_documents;
drop policy if exists "home_documents_household" on public.home_documents;
create policy "home_documents_household"
  on public.home_documents
  for all
  to authenticated
  using (public.can_view_home_document(home_id, name, category))
  with check (public.can_access_home_documents(home_id));

drop policy if exists "document_links_household_select" on public.document_links;
create policy "document_links_household_select"
  on public.document_links
  for select
  to authenticated
  using (public.can_access_home_documents(home_id));

drop policy if exists "document_links_household_insert" on public.document_links;
create policy "document_links_household_insert"
  on public.document_links
  for insert
  to authenticated
  with check (public.can_access_home_documents(home_id));

drop policy if exists "document_links_household_update" on public.document_links;
create policy "document_links_household_update"
  on public.document_links
  for update
  to authenticated
  using (public.can_access_home_documents(home_id))
  with check (public.can_access_home_documents(home_id));

drop policy if exists "document_links_household_delete" on public.document_links;
create policy "document_links_household_delete"
  on public.document_links
  for delete
  to authenticated
  using (public.can_access_home_documents(home_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'home-documents',
  'home-documents',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "home_documents_storage_select" on storage.objects;
create policy "home_documents_storage_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'home-documents'
    and public.can_access_home_documents(public.home_documents_object_home_id(name))
  );

drop policy if exists "home_documents_storage_insert" on storage.objects;
create policy "home_documents_storage_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'home-documents'
    and public.can_access_home_documents(public.home_documents_object_home_id(name))
  );

drop policy if exists "home_documents_storage_update" on storage.objects;
create policy "home_documents_storage_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'home-documents'
    and public.can_access_home_documents(public.home_documents_object_home_id(name))
  )
  with check (
    bucket_id = 'home-documents'
    and public.can_access_home_documents(public.home_documents_object_home_id(name))
  );

drop policy if exists "home_documents_storage_delete" on storage.objects;
create policy "home_documents_storage_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'home-documents'
    and public.can_access_home_documents(public.home_documents_object_home_id(name))
  );

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.home_documents to authenticated;
grant select, insert, update, delete on table public.document_links to authenticated;
grant all on table public.home_documents to service_role;
grant all on table public.document_links to service_role;
revoke all on table public.document_links from anon;
revoke all on table public.home_documents from anon;
