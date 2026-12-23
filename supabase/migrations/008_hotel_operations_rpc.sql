
-- =====================================================
-- HOSPIQ HOTEL OPERATIONS RPC
-- Migration: 008
-- FINAL CORRECTION
-- Developed by JOMA'S MEDIA
-- =====================================================

-- Run after migrations 001 through 007.
-- Financial transaction controls are strengthened
-- further in Migration 009.

-- =====================================================
-- 1. FINANCIAL REQUEST TRANSITION GUARD
-- =====================================================

create or replace function public.validate_financial_request_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.hotel_id is distinct from old.hotel_id
     or new.booking_id is distinct from old.booking_id
     or new.payment_id is distinct from old.payment_id
     or new.request_type is distinct from old.request_type
     or new.requested_amount is distinct from old.requested_amount
     or new.reason is distinct from old.reason
     or new.requested_by is distinct from old.requested_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Original financial request details cannot be changed.';
  end if;

  if old.status = 'pending' then

    if new.status = 'pending' then
      if new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at
         or new.review_notes is distinct from old.review_notes
         or new.completed_at is distinct from old.completed_at
         or new.completion_reference is distinct from old.completion_reference then
        raise exception 'Pending requests cannot contain review or completion metadata.';
      end if;

    elsif new.status in ('approved', 'rejected') then
      if new.reviewed_by is null
         or new.reviewed_at is null then
        raise exception 'Reviewer and review timestamp are required.';
      end if;

      if new.reviewed_by = old.requested_by then
        raise exception 'A requester cannot review their own financial request.';
      end if;

      if new.completed_at is not null
         or new.completion_reference is not null then
        raise exception 'Completion metadata cannot be added during review.';
      end if;

    else
      raise exception 'Invalid financial request transition.';
    end if;

  elsif old.status = 'approved' then

    if new.status <> 'completed' then
      raise exception 'Approved requests can only become completed.';
    end if;

    if new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_notes is distinct from old.review_notes then
      raise exception 'Approval details cannot be changed during completion.';
    end if;

    if new.completed_at is null
       or new.completion_reference is null
       or char_length(trim(new.completion_reference)) = 0 then
      raise exception 'Completion timestamp and reference are required.';
    end if;

  elsif old.status in ('rejected', 'completed') then
    raise exception 'Rejected or completed financial requests are immutable.';

  else
    raise exception 'Unknown financial request state.';
  end if;

  return new;
end;
$$;


-- =====================================================
-- 2. CREATE GUEST
-- =====================================================

create or replace function public.create_hotel_guest(
  p_hotel_id uuid,
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_address text default null,
  p_identification_type text default null,
  p_identification_number text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_guest_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if p_hotel_id is null then
    raise exception 'Hotel workspace is required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to register guests.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_full_name is null
     or char_length(trim(p_full_name)) not between 2 and 150 then
    raise exception 'Guest name must contain between 2 and 150 characters.';
  end if;

  if p_phone is not null and char_length(trim(p_phone)) > 40 then
    raise exception 'Phone number is too long.';
  end if;

  if p_email is not null and char_length(trim(p_email)) > 254 then
    raise exception 'Email address is too long.';
  end if;

  if p_address is not null and char_length(trim(p_address)) > 500 then
    raise exception 'Guest address is too long.';
  end if;

  if p_identification_type is not null
     and char_length(trim(p_identification_type)) > 60 then
    raise exception 'Identification type is too long.';
  end if;

  if p_identification_number is not null
     and char_length(trim(p_identification_number)) > 120 then
    raise exception 'Identification number is too long.';
  end if;

  if p_notes is not null and char_length(p_notes) > 2000 then
    raise exception 'Guest notes are too long.';
  end if;

  insert into public.guests (
    hotel_id,
    full_name,
    phone,
    email,
    address,
    identification_type,
    identification_number,
    notes
  )
  values (
    p_hotel_id,
    trim(p_full_name),
    nullif(trim(p_phone), ''),
    nullif(trim(p_email), ''),
    nullif(trim(p_address), ''),
    nullif(trim(p_identification_type), ''),
    nullif(trim(p_identification_number), ''),
    nullif(trim(p_notes), '')
  )
  returning id into v_guest_id;

  return v_guest_id;
end;
$$;


-- =====================================================
-- 3. CREATE BOOKING WITH DATABASE-VERIFIED PRICING
-- =====================================================

create or replace function public.create_hotel_booking(
  p_hotel_id uuid,
  p_room_id uuid,
  p_guest_id uuid,
  p_check_in timestamptz,
  p_expected_check_out timestamptz,
  p_number_of_guests integer,
  p_nightly_rate numeric,
  p_discount_amount numeric default 0,
  p_special_requests text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id uuid;
  v_room_status text;
  v_authoritative_rate numeric(12,2);
  v_nights integer;
  v_total numeric(14,2);
  v_booking_reference text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if p_hotel_id is null
     or p_room_id is null
     or p_guest_id is null then
    raise exception 'Hotel, room and guest are required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to create bookings.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_check_in is null
     or p_expected_check_out is null
     or p_expected_check_out <= p_check_in then
    raise exception 'Invalid booking dates.';
  end if;

  if p_number_of_guests is null
     or p_number_of_guests < 1
     or p_number_of_guests > 100 then
    raise exception 'Number of guests must be between 1 and 100.';
  end if;

  if p_nightly_rate is null
     or p_nightly_rate < 0
     or p_nightly_rate > 9999999999.99 then
    raise exception 'Invalid nightly rate.';
  end if;

  if p_discount_amount is null
     or p_discount_amount < 0 then
    raise exception 'Invalid discount amount.';
  end if;

  if round(p_discount_amount, 2) <> 0 then
    raise exception 'Discounts must be submitted through the financial approval workflow after booking creation.';
  end if;

  if p_special_requests is not null
     and char_length(p_special_requests) > 2000 then
    raise exception 'Special requests are too long.';
  end if;

  -- Lock the room and retrieve its authoritative price.
  -- Room override takes priority over category default.

  select
    r.status,
    coalesce(r.price_override, rc.default_price)
  into
    v_room_status,
    v_authoritative_rate
  from public.rooms r
  join public.room_categories rc
    on rc.id = r.category_id
   and rc.hotel_id = r.hotel_id
  where r.id = p_room_id
    and r.hotel_id = p_hotel_id
  for update of r;

  if not found then
    raise exception 'Room or room category not found in this hotel.';
  end if;

  if v_room_status not in ('available', 'reserved') then
    raise exception 'This room is not available for booking.';
  end if;

  if v_authoritative_rate is null
     or v_authoritative_rate < 0 then
    raise exception 'The room has no valid configured price.';
  end if;

  -- Reject client-supplied prices that differ from
  -- the hotel's actual configured room price.

  if round(p_nightly_rate, 2) is distinct from v_authoritative_rate then
    raise exception 'Submitted nightly rate does not match the configured room price.';
  end if;

  -- Confirm guest belongs to the same hotel.

  if not exists (
    select 1
    from public.guests g
    where g.id = p_guest_id
      and g.hotel_id = p_hotel_id
  ) then
    raise exception 'Guest not found in this hotel.';
  end if;

  -- Calculate accommodation nights using elapsed
  -- 24-hour periods, with a minimum of one night.

  v_nights := greatest(
    1,
    ceil(
      extract(epoch from (p_expected_check_out - p_check_in))
      / 86400
    )::integer
  );

  v_total := round(
    v_authoritative_rate * v_nights,
    2
  );

  if v_total > 9999999999.99 then
    raise exception 'Booking total exceeds the permitted amount.';
  end if;

  v_booking_reference :=
    'HSP-' ||
    upper(
      substr(
        replace(pg_catalog.gen_random_uuid()::text, '-', ''),
        1,
        12
      )
    );

  insert into public.bookings (
    hotel_id,
    room_id,
    guest_id,
    booking_reference,
    check_in,
    expected_check_out,
    number_of_guests,
    nightly_rate,
    total_amount,
    discount_amount,
    status,
    special_requests,
    created_by
  )
  values (
    p_hotel_id,
    p_room_id,
    p_guest_id,
    v_booking_reference,
    p_check_in,
    p_expected_check_out,
    p_number_of_guests,
    v_authoritative_rate,
    v_total,
    0,
    'reserved',
    nullif(trim(p_special_requests), ''),
    auth.uid()
  )
  returning id into v_booking_id;

  update public.rooms
  set status = 'reserved'
  where id = p_room_id
    and hotel_id = p_hotel_id;

  return v_booking_id;

exception
  when exclusion_violation then
    raise exception 'This room already has an overlapping active booking.';
end;
$$;


-- =====================================================
-- 4. CHECK IN BOOKING
-- =====================================================

create or replace function public.check_in_hotel_booking(
  p_hotel_id uuid,
  p_booking_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id uuid;
  v_booking_status text;
  v_room_status text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to check in guests.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  select b.room_id, b.status
  into v_room_id, v_booking_status
  from public.bookings b
  where b.id = p_booking_id
    and b.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking_status <> 'reserved' then
    raise exception 'Only reserved bookings can be checked in.';
  end if;

  select r.status
  into v_room_status
  from public.rooms r
  where r.id = v_room_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking room not found.';
  end if;

  if v_room_status not in ('available', 'reserved') then
    raise exception 'The room cannot currently be checked in.';
  end if;

  update public.bookings
  set status = 'checked_in'
  where id = p_booking_id
    and hotel_id = p_hotel_id;

  update public.rooms
  set status = 'occupied'
  where id = v_room_id
    and hotel_id = p_hotel_id;

  return true;
end;
$$;


-- =====================================================
-- 5. CHECK OUT BOOKING
-- =====================================================
-- Migration 009 replaces this function with the
-- financial-balance-protected checkout implementation.

create or replace function public.check_out_hotel_booking(
  p_hotel_id uuid,
  p_booking_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id uuid;
  v_booking_status text;
  v_room_status text;
  v_checkout_time timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to check out guests.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  select b.room_id, b.status
  into v_room_id, v_booking_status
  from public.bookings b
  where b.id = p_booking_id
    and b.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking_status <> 'checked_in' then
    raise exception 'Only checked-in bookings can be checked out.';
  end if;

  select r.status
  into v_room_status
  from public.rooms r
  where r.id = v_room_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking room not found.';
  end if;

  if v_room_status <> 'occupied' then
    raise exception 'Booking room is not currently occupied.';
  end if;

  v_checkout_time := now();

  update public.bookings
  set
    status = 'checked_out',
    actual_check_out = v_checkout_time
  where id = p_booking_id
    and hotel_id = p_hotel_id;

  if exists (
    select 1
    from public.bookings b
    where b.hotel_id = p_hotel_id
      and b.room_id = v_room_id
      and b.status = 'reserved'
      and b.expected_check_out > v_checkout_time
  ) then
    update public.rooms
    set status = 'reserved'
    where id = v_room_id
      and hotel_id = p_hotel_id;
  else
    update public.rooms
    set status = 'cleaning'
    where id = v_room_id
      and hotel_id = p_hotel_id;
  end if;

  return true;
end;
$$;


-- =====================================================
-- 6. FUNCTION EXECUTION PERMISSIONS
-- =====================================================

revoke all on function public.create_hotel_guest(
  uuid, text, text, text, text, text, text, text
) from public, anon;

revoke all on function public.create_hotel_booking(
  uuid, uuid, uuid, timestamptz, timestamptz,
  integer, numeric, numeric, text
) from public, anon;

revoke all on function public.check_in_hotel_booking(
  uuid, uuid
) from public, anon;

revoke all on function public.check_out_hotel_booking(
  uuid, uuid
) from public, anon;


grant execute on function public.create_hotel_guest(
  uuid, text, text, text, text, text, text, text
) to authenticated;

grant execute on function public.create_hotel_booking(
  uuid, uuid, uuid, timestamptz, timestamptz,
  integer, numeric, numeric, text
) to authenticated;

grant execute on function public.check_in_hotel_booking(
  uuid, uuid
) to authenticated;

grant execute on function public.check_out_hotel_booking(
  uuid, uuid
) to authenticated;


-- =====================================================
-- END OF MIGRATION 008
-- FINAL CORRECTION
-- DEVELOPED BY JOMA'S MEDIA
-- =====================================================
