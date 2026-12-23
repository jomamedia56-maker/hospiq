
-- =====================================================
-- HOSPIQ BOOKING INTEGRITY
-- Migration: 004
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. SUPPORT ROOM OVERLAP CONSTRAINTS
create extension if not exists btree_gist;

-- 2. PREVENT OVERLAPPING BOOKINGS
-- A room cannot have two reserved or checked-in
-- bookings covering the same period.

alter table public.bookings
add constraint prevent_room_double_booking
exclude using gist (
  hotel_id with =,
  room_id with =,
  tstzrange(check_in, expected_check_out, '[)') with &&
)
where (
  status in ('reserved', 'checked_in')
);

-- 3. VALIDATE ACTUAL CHECKOUT TIME
alter table public.bookings
add constraint valid_actual_checkout
check (
  actual_check_out is null
  or actual_check_out > check_in
);

-- 4. PREVENT DEACTIVATING OCCUPIED ROOMS
create or replace function public.prevent_occupied_room_deactivation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'deactivated'
     and old.status <> 'deactivated'
     and exists (
       select 1
       from public.bookings b
       where b.hotel_id = old.hotel_id
         and b.room_id = old.id
         and b.status = 'checked_in'
     )
  then
    raise exception
      'This room cannot be deactivated while a guest is checked in.';
  end if;

  return new;
end;
$$;

create trigger prevent_occupied_room_deactivation_trigger
before update of status on public.rooms
for each row
execute function public.prevent_occupied_room_deactivation();

-- 5. PREVENT INVALID BOOKING DATE UPDATES
create or replace function public.validate_booking_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.expected_check_out <= new.check_in then
    raise exception 'Expected checkout must be after check-in.';
  end if;

  if new.actual_check_out is not null
     and new.actual_check_out <= new.check_in then
    raise exception 'Actual checkout must be after check-in.';
  end if;

  return new;
end;
$$;

create trigger validate_booking_dates_trigger
before insert or update of check_in, expected_check_out, actual_check_out
on public.bookings
for each row
execute function public.validate_booking_dates();

-- =====================================================
-- END OF MIGRATION 004
-- =====================================================
