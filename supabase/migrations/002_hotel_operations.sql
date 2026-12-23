
-- ============================================================
-- HOSPIQ HOTEL OPERATIONS DATABASE
-- Migration: 002
-- Developed by JOMA'S MEDIA
-- ============================================================

-- ============================================================
-- 1. ROOM CATEGORIES
-- ============================================================

create table public.room_categories (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  name text not null
    check (length(trim(name)) between 2 and 100),

  description text,

  default_price numeric(12,2) not null default 0
    check (default_price >= 0),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (hotel_id, id),
  unique (hotel_id, name)
);

create index room_categories_hotel_idx
on public.room_categories(hotel_id);

-- ============================================================
-- 2. ROOMS
-- ============================================================

create table public.rooms (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  category_id uuid not null,

  room_number text not null
    check (length(trim(room_number)) between 1 and 30),

  floor text,

  price_override numeric(12,2)
    check (
      price_override is null
      or price_override >= 0
    ),

  status text not null default 'available'
    check (
      status in (
        'available',
        'reserved',
        'occupied',
        'checkout_pending',
        'cleaning',
        'maintenance',
        'deactivated'
      )
    ),

  notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (hotel_id, id),

  foreign key (hotel_id, category_id)
    references public.room_categories(hotel_id, id)
    on delete restrict
);

-- Room numbers are unique regardless of letter casing
-- or accidental surrounding spaces.

create unique index rooms_hotel_room_number_normalized_idx
on public.rooms(hotel_id, lower(trim(room_number)));

create index rooms_hotel_status_idx
on public.rooms(hotel_id, status);

create index rooms_category_idx
on public.rooms(hotel_id, category_id);

-- ============================================================
-- 3. GUESTS
-- ============================================================

create table public.guests (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  full_name text not null
    check (length(trim(full_name)) between 2 and 150),

  phone text,
  email text,
  address text,

  identification_type text,
  identification_number text,

  notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (hotel_id, id)
);

create index guests_hotel_name_idx
on public.guests(hotel_id, full_name);

create index guests_hotel_phone_idx
on public.guests(hotel_id, phone);

-- ============================================================
-- 4. BOOKINGS
-- ============================================================

create table public.bookings (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  room_id uuid not null,
  guest_id uuid not null,

  booking_reference text not null
    check (
      length(trim(booking_reference)) between 1 and 60
    ),

  check_in timestamptz not null,
  expected_check_out timestamptz not null,
  actual_check_out timestamptz,

  number_of_guests integer not null default 1
    check (number_of_guests > 0),

  nightly_rate numeric(12,2) not null
    check (nightly_rate >= 0),

  -- Gross accommodation amount before discount.
  -- Calculated by trusted booking RPC functions.

  total_amount numeric(12,2) not null default 0
    check (total_amount >= 0),

  discount_amount numeric(12,2) not null default 0
    check (
      discount_amount >= 0
      and discount_amount <= total_amount
    ),

  status text not null default 'reserved'
    check (
      status in (
        'reserved',
        'checked_in',
        'checked_out',
        'cancelled'
      )
    ),

  special_requests text,

  created_by uuid
    references auth.users(id) on delete set null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (hotel_id, id),

  unique (hotel_id, booking_reference),

  check (expected_check_out > check_in),

  check (
    actual_check_out is null
    or actual_check_out > check_in
  ),

  check (
    status <> 'checked_out'
    or actual_check_out is not null
  ),

  foreign key (hotel_id, room_id)
    references public.rooms(hotel_id, id)
    on delete restrict,

  foreign key (hotel_id, guest_id)
    references public.guests(hotel_id, id)
    on delete restrict
);

create index bookings_hotel_status_idx
on public.bookings(hotel_id, status);

create index bookings_room_dates_idx
on public.bookings(
  hotel_id,
  room_id,
  check_in,
  expected_check_out
);

create index bookings_guest_idx
on public.bookings(hotel_id, guest_id);

create index bookings_hotel_created_idx
on public.bookings(hotel_id, created_at desc);

-- ============================================================
-- 5. PAYMENTS
-- ============================================================

create table public.payments (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  booking_id uuid not null,

  transaction_reference text not null
    check (
      length(trim(transaction_reference)) between 1 and 100
    ),

  amount numeric(12,2) not null
    check (amount > 0),

  payment_method text not null
    check (
      payment_method in (
        'cash',
        'bank_transfer',
        'pos',
        'online'
      )
    ),

  verification_status text not null default 'not_required'
    check (
      verification_status in (
        'not_required',
        'pending',
        'verified',
        'unverified'
      )
    ),

  payment_status text not null default 'recorded'
    check (
      payment_status in (
        'recorded',
        'reversal_pending',
        'reversed'
      )
    ),

  recorded_by uuid
    references auth.users(id) on delete set null,

  verified_by uuid
    references auth.users(id) on delete set null,

  verified_at timestamptz,

  payment_notes text,

  created_at timestamptz not null default now(),

  unique (hotel_id, id),

  unique (hotel_id, transaction_reference),

  foreign key (hotel_id, booking_id)
    references public.bookings(hotel_id, id)
    on delete restrict,

  -- Verified payments must have verification metadata.
  -- Other verification states must not retain it.

  check (
    (
      verification_status = 'verified'
      and verified_by is not null
      and verified_at is not null
    )
    or
    (
      verification_status <> 'verified'
      and verified_by is null
      and verified_at is null
    )
  )
);

create index payments_booking_idx
on public.payments(hotel_id, booking_id);

create index payments_hotel_date_idx
on public.payments(hotel_id, created_at desc);

create index payments_hotel_verification_idx
on public.payments(hotel_id, verification_status);

create index payments_hotel_status_idx
on public.payments(hotel_id, payment_status);

-- ============================================================
-- 6. AUTOMATIC UPDATED_AT TRIGGERS
-- ============================================================

create trigger room_categories_updated_at
before update on public.room_categories
for each row
execute function public.set_updated_at();

create trigger rooms_updated_at
before update on public.rooms
for each row
execute function public.set_updated_at();

create trigger guests_updated_at
before update on public.guests
for each row
execute function public.set_updated_at();

create trigger bookings_updated_at
before update on public.bookings
for each row
execute function public.set_updated_at();

-- Original payment records are intentionally immutable.
-- They do not receive an updated_at trigger.

-- ============================================================
-- 7. ENABLE ROW LEVEL SECURITY
-- ============================================================

alter table public.room_categories
enable row level security;

alter table public.rooms
enable row level security;

alter table public.guests
enable row level security;

alter table public.bookings
enable row level security;

alter table public.payments
enable row level security;

-- ============================================================
-- 8. CLIENT DATABASE PRIVILEGES
-- ============================================================

grant select
on public.room_categories,
   public.rooms,
   public.guests,
   public.bookings,
   public.payments
to authenticated;

revoke insert, update, delete, truncate
on public.room_categories,
   public.rooms,
   public.guests,
   public.bookings,
   public.payments
from anon, authenticated;

-- No direct browser-side operational writes.
-- Authorized PostgreSQL RPC functions will handle
-- all operational modifications.

-- ============================================================
-- END OF MIGRATION 002
-- HOSPIQ | DEVELOPED BY JOMA'S MEDIA
-- ============================================================
