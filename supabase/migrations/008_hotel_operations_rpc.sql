
-- =====================================================
-- HOSPIQ HOTEL OPERATIONS RPC
-- Migration: 008
-- Developed by JOMA'S MEDIA
-- =====================================================


-- 1. CORRECT FINANCIAL REQUEST TRANSITIONS
--
-- Allows:
-- pending -> approved
-- pending -> rejected
-- approved -> completed
--
-- The original requester cannot approve their request.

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
     or new.requested_by is distinct from old.requested_by then
    raise exception 'Original financial request details cannot be changed.';
  end if;

  if new.status is distinct from old.status then

    if old.status = 'pending'
       and new.status in ('approved', 'rejected') then

      if new.reviewed_by is null
         or new.reviewed_at is null then
        raise exception 'A reviewer and review timestamp are required.';
      end if;

      if new.reviewed_by = old.requested_by then
        raise exception 'A requester cannot review their own financial request.';
      end if;

    elsif old.status = 'approved'
       and new.status = 'completed' then

      if new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at then
        raise exception 'The original approval details cannot be changed.';
      end if;

      if new.completed_at is null
         or new.completion_reference is null
         or char_length(trim(new.completion_reference)) = 0 then
        raise exception 'Completion timestamp and reference are required.';
      end if;

    else
      raise exception 'Invalid financial request status transition.';
    end if;

  end if;

  if old.status <> 'pending'
     and (
       new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_notes is distinct from old.review_notes
     ) then
    raise exception 'Financial review details cannot be changed.';
  end if;

  if old.status = 'completed'
     and (
       new.completed_at is distinct from old.completed_at
       or new.completion_reference is distinct from old.completion_reference
     ) then
    raise exception 'Completed financial records are immutable.';
  end if;

  return new;
end;
$$;


-- 2. CREATE GUEST
--
-- Owner, manager and receptionist can register guests.
-- The hotel must have operational access.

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

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to register guests for this hotel.';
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

  if p_identification_type is not null
     and char_length(trim(p_identification_type)) > 60 then
    raise exception 'Identification type is too long.';
  end if;

  if p_identification_number is not null
     and char_length(trim(p_identification_number)) > 120 then
    raise exception 'Identification number is too long.';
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


-- 3. CREATE BOOKING
--
-- Room availability is locked before booking creation.
-- The exclusion constraint in Migration 004 provides
-- an additional database-level overlap safeguard.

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
  v_nights integer;
  v_total numeric(14,2);
  v_discount numeric(14,2);
  v_booking_reference text;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to create bookings for this hotel.';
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
     or p_number_of_guests < 1 then
    raise exception 'At least one guest is required.';
  end if;

  if p_nightly_rate is null
     or p_nightly_rate < 0 then
    raise exception 'Invalid nightly rate.';
  end if;

  if p_discount_amount is null
     or p_discount_amount < 0 then
    raise exception 'Invalid discount amount.';
  end if;

  if p_special_requests is not null
     and char_length(p_special_requests) > 2000 then
    raise exception 'Special requests are too long.';
  end if;

  -- Lock the room to serialize booking attempts.
  select r.status
  into v_room_status
  from public.rooms r
  where r.id = p_room_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Room not found in this hotel.';
  end if;

  if v_room_status not in ('available', 'reserved') then
    raise exception 'This room is not available for booking.';
  end if;

  -- Verify the guest belongs to this hotel.
  if not exists (
    select 1
    from public.guests g
    where g.id = p_guest_id
      and g.hotel_id = p_hotel_id
  ) then
    raise exception 'Guest not found in this hotel.';
  end if;

  -- Calculate nights using elapsed 24-hour periods.
  v_nights := greatest(
    1,
    ceil(
      extract(epoch from (p_expected_check_out - p_check_in))
      / 86400
    )::integer
  );

  v_total := round(
    p_nightly_rate * v_nights,
    2
  );

  v_discount := round(p_discount_amount, 2);

  if v_discount > v_total then
    raise exception 'Discount cannot exceed the booking total.';
  end if;

  v_booking_reference :=
    'HSP-' ||
    upper(
      substr(
        replace(gen_random_uuid()::text, '-', ''),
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
    p_nightly_rate,
    v_total,
    v_discount,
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


-- 4. CHECK IN BOOKING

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


-- 5. CHECK OUT BOOKING
--
-- Room becomes reserved if another active reservation
-- exists; otherwise it becomes cleaning.
--
-- Financial settlement is deliberately separate.
-- Unpaid checkout requires a financial approval workflow.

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
  v_next_room_status text;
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

  select r.id
  into v_room_id
  from public.rooms r
  where r.id = v_room_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking room not found.';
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
    v_next_room_status := 'reserved';
  else
    v_next_room_status := 'cleaning';
  end if;

  update public.rooms
  set status = v_next_room_status
  where id = v_room_id
    and hotel_id = p_hotel_id;

  return true;
end;
$$;


-- 6. FUNCTION EXECUTION PERMISSIONS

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
-- =====================================================
