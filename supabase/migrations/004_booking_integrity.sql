
-- =====================================================
-- HOSPIQ BOOKING INTEGRITY AND ROOM PROTECTION
-- Migration: 004
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. REQUIRED EXTENSION FOR ROOM BOOKING CONFLICTS

create extension if not exists btree_gist;


-- 2. PREVENT OVERLAPPING BOOKINGS FOR THE SAME ROOM
--
-- A room cannot have two active bookings covering
-- overlapping time periods.
--
-- Cancelled and checked-out bookings are excluded.
-- The [) range allows one booking to end exactly
-- when another booking begins.

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'prevent_room_double_booking'
      and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint prevent_room_double_booking
      exclude using gist (
        hotel_id with =,
        room_id with =,
        tstzrange(check_in, expected_check_out, '[)') with &&
      )
      where (status in ('reserved', 'checked_in'));
  end if;
end;
$$;


-- 3. ENSURE CHECKED-OUT BOOKINGS HAVE A CHECKOUT TIME

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'booking_checkout_timestamp_consistency'
      and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint booking_checkout_timestamp_consistency
      check (
        (status = 'checked_out' and actual_check_out is not null)
        or
        (status <> 'checked_out' and actual_check_out is null)
      );
  end if;
end;
$$;


-- 4. VALIDATE BOOKING DATE CHANGES

create or replace function public.validate_booking_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.check_in is null
     or new.expected_check_out is null
     or new.expected_check_out <= new.check_in then
    raise exception 'Expected check-out must be later than check-in.';
  end if;

  if new.actual_check_out is not null
     and new.actual_check_out <= new.check_in then
    raise exception 'Actual check-out must be later than check-in.';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_booking_dates_trigger
on public.bookings;

create trigger validate_booking_dates_trigger
before insert or update of check_in, expected_check_out, actual_check_out
on public.bookings
for each row
execute function public.validate_booking_dates();


-- 5. CONTROL BOOKING STATUS TRANSITIONS
--
-- Allowed:
-- reserved -> checked_in
-- reserved -> cancelled
-- checked_in -> checked_out
--
-- Terminal bookings cannot be reopened.
-- Room, guest and booking dates cannot be changed
-- after check-in or after a booking becomes terminal.

create or replace function public.validate_booking_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then

    if old.status = 'reserved'
       and new.status not in ('checked_in', 'cancelled') then
      raise exception 'Invalid booking status transition.';
    end if;

    if old.status = 'checked_in'
       and new.status <> 'checked_out' then
      raise exception 'A checked-in booking can only be checked out.';
    end if;

    if old.status in ('checked_out', 'cancelled') then
      raise exception 'A completed or cancelled booking cannot be reopened.';
    end if;

  end if;

  if old.status in ('checked_in', 'checked_out', 'cancelled') then
    if new.hotel_id is distinct from old.hotel_id
       or new.room_id is distinct from old.room_id
       or new.guest_id is distinct from old.guest_id
       or new.check_in is distinct from old.check_in
       or new.expected_check_out is distinct from old.expected_check_out then
      raise exception 'Core booking details cannot be changed after check-in or closure.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists booking_transition_guard
on public.bookings;

create trigger booking_transition_guard
before update
on public.bookings
for each row
execute function public.validate_booking_transition();


-- 6. PREVENT DEACTIVATING ROOMS WITH ACTIVE BOOKINGS

create or replace function public.prevent_room_deactivation_with_active_booking()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'deactivated'
     and old.status is distinct from 'deactivated'
     and exists (
       select 1
       from public.bookings b
       where b.hotel_id = old.hotel_id
         and b.room_id = old.id
         and b.status in ('reserved', 'checked_in')
     ) then
    raise exception 'This room cannot be deactivated while it has active bookings.';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_room_deactivation_trigger
on public.rooms;

create trigger prevent_room_deactivation_trigger
before update of status
on public.rooms
for each row
execute function public.prevent_room_deactivation_with_active_booking();


-- 7. INDEXES FOR BOOKING INTEGRITY AND LOOKUPS

create index if not exists bookings_active_room_lookup_idx
on public.bookings (hotel_id, room_id, status)
where status in ('reserved', 'checked_in');

create index if not exists bookings_hotel_checkin_idx
on public.bookings (hotel_id, check_in);

create index if not exists rooms_hotel_status_idx
on public.rooms (hotel_id, status);


-- =====================================================
-- END OF MIGRATION 004
-- =====================================================
