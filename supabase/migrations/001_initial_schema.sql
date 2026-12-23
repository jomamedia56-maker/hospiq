
-- ============================================================
-- HOSPIQ DATABASE FOUNDATION
-- Migration: 001
-- Developed by JOMA'S MEDIA
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- 1. USER PROFILES
-- ============================================================

create table public.profiles (
  id uuid primary key
    references auth.users(id) on delete cascade,

  full_name text not null default ''
    check (length(full_name) <= 120),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- 2. HOTEL WORKSPACES
-- ============================================================

create table public.hotels (
  id uuid primary key default gen_random_uuid(),

  hotel_name text not null
    check (
      length(trim(hotel_name)) between 2 and 150
    ),

  email text not null
    check (length(trim(email)) > 0),

  phone text,
  address text,
  city text,
  state text,

  country text not null default 'Nigeria'
    check (length(trim(country)) > 0),

  created_by uuid not null
    references auth.users(id) on delete restrict,

  license_status text not null default 'pending'
    check (
      license_status in (
        'pending',
        'trialing',
        'expired',
        'active'
      )
    ),

  trial_started_at timestamptz,
  trial_ends_at timestamptz,

  license_amount_ngn integer not null default 100000
    check (license_amount_ngn = 100000),

  license_paid_at timestamptz,
  license_payment_reference text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint hotels_trial_dates_valid
    check (
      trial_ends_at is null
      or (
        trial_started_at is not null
        and trial_ends_at > trial_started_at
      )
    )
);

-- ============================================================
-- 3. HOTEL STAFF AND MEMBERSHIPS
-- ============================================================

create table public.hotel_memberships (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  user_id uuid not null
    references auth.users(id) on delete restrict,

  role text not null
    check (
      role in (
        'owner',
        'manager',
        'receptionist'
      )
    ),

  status text not null default 'active'
    check (
      status in (
        'active',
        'suspended',
        'revoked'
      )
    ),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint unique_hotel_user_membership
    unique (hotel_id, user_id)
);

-- A hotel can have only one active owner.
-- Ownership transfers must use an authorized process.

create unique index one_active_owner_per_hotel_idx
on public.hotel_memberships(hotel_id)
where role = 'owner'
  and status = 'active';

-- ============================================================
-- 4. PLATFORM AUDIT LOG
-- ============================================================

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid
    references public.hotels(id) on delete restrict,

  actor_id uuid
    references auth.users(id) on delete set null,

  action text not null
    check (length(trim(action)) > 0),

  entity_type text,
  entity_id uuid,

  old_values jsonb,
  new_values jsonb,
  details jsonb,

  created_at timestamptz not null default now()
);

-- ============================================================
-- 5. INDEXES
-- ============================================================

create index hotels_created_by_idx
on public.hotels(created_by);

create index hotels_license_status_idx
on public.hotels(license_status);

create index hotels_trial_expiry_idx
on public.hotels(trial_ends_at)
where license_status = 'trialing';

create index memberships_user_idx
on public.hotel_memberships(user_id);

create index memberships_hotel_idx
on public.hotel_memberships(hotel_id);

create index memberships_active_user_idx
on public.hotel_memberships(user_id, hotel_id)
where status = 'active';

create index audit_hotel_created_idx
on public.audit_logs(hotel_id, created_at desc);

create index audit_actor_created_idx
on public.audit_logs(actor_id, created_at desc);

-- ============================================================
-- 6. AUTOMATIC UPDATED_AT FUNCTION
-- ============================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create trigger hotels_updated_at
before update on public.hotels
for each row
execute function public.set_updated_at();

create trigger memberships_updated_at
before update on public.hotel_memberships
for each row
execute function public.set_updated_at();

-- ============================================================
-- 7. AUTOMATIC PROFILE CREATION
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
begin
  v_full_name := left(
    trim(
      coalesce(
        new.raw_user_meta_data ->> 'full_name',
        ''
      )
    ),
    120
  );

  insert into public.profiles (
    id,
    full_name
  )
  values (
    new.id,
    v_full_name
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user()
from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- ============================================================
-- 8. ENABLE ROW LEVEL SECURITY
-- ============================================================

alter table public.profiles
enable row level security;

alter table public.hotels
enable row level security;

alter table public.hotel_memberships
enable row level security;

alter table public.audit_logs
enable row level security;

-- ============================================================
-- 9. PROFILE POLICIES
-- ============================================================

create policy "Users can view their own profile"
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
);

create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (
  id = (select auth.uid())
)
with check (
  id = (select auth.uid())
);

-- ============================================================
-- 10. HOTEL WORKSPACE POLICIES
-- ============================================================

create policy "Hotel members can view their workspace"
on public.hotels
for select
to authenticated
using (
  exists (
    select 1
    from public.hotel_memberships m
    where m.hotel_id = hotels.id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  )
);

-- ============================================================
-- 11. MEMBERSHIP POLICIES
-- ============================================================

create policy "Users can view their own memberships"
on public.hotel_memberships
for select
to authenticated
using (
  user_id = (select auth.uid())
);

-- ============================================================
-- 12. CLIENT DATABASE PRIVILEGES
-- ============================================================

grant usage on schema public
to authenticated;

grant select
on public.profiles,
   public.hotels,
   public.hotel_memberships,
   public.audit_logs
to authenticated;

-- Users can update only their own display name.
-- They cannot update profile identity or timestamps.

revoke insert, update, delete, truncate
on public.profiles
from anon, authenticated;

grant update (full_name)
on public.profiles
to authenticated;

-- Hotel workspace, membership and audit writes
-- are reserved for authorized backend/RPC operations.

revoke insert, update, delete, truncate
on public.hotels,
   public.hotel_memberships,
   public.audit_logs
from anon, authenticated;

-- ============================================================
-- 13. RESTRICT DIRECT FUNCTION EXECUTION
-- ============================================================

revoke all on function public.set_updated_at()
from public, anon, authenticated;

-- ============================================================
-- END OF MIGRATION 001
-- HOSPIQ | DEVELOPED BY JOMA'S MEDIA
-- ============================================================
