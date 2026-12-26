begin;

create or replace function public.create_hotel_booking_with_discount(
  p_hotel_id uuid,
  p_room_id uuid,
  p_guest_id uuid,
  p_check_in timestamptz,
  p_expected_check_out timestamptz,
  p_number_of_guests integer,
  p_nightly_rate numeric,
  p_discount_rule_id uuid default null,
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
  v_discount numeric(14,2) := 0;
  v_discount_rule jsonb;
  v_rule_type text;
  v_rule_value numeric;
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

  if p_special_requests is not null
     and char_length(p_special_requests) > 2000 then
    raise exception 'Special requests are too long.';
  end if;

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

  if round(p_nightly_rate, 2) is distinct from v_authoritative_rate then
    raise exception 'Submitted nightly rate does not match the configured room price.';
  end if;

  if not exists (
    select 1
    from public.guests g
    where g.id = p_guest_id
      and g.hotel_id = p_hotel_id
  ) then
    raise exception 'Guest not found in this hotel.';
  end if;

  v_nights := greatest(
    1,
    ceil(
      extract(epoch from (p_expected_check_out - p_check_in))
      / 86400
    )::integer
  );

  v_total := round(v_authoritative_rate * v_nights, 2);

  if v_total > 9999999999.99 then
    raise exception 'Booking total exceeds the permitted amount.';
  end if;

  if p_discount_rule_id is not null then
    select rule
    into v_discount_rule
    from public.hotel_settings hs
    cross join lateral jsonb_array_elements(
      coalesce(hs.discount_settings->'rules', '[]'::jsonb)
    ) as rule
    where hs.hotel_id = p_hotel_id
      and rule->>'id' = p_discount_rule_id::text
      and coalesce((rule->>'active')::boolean, false) = true
    limit 1;

    if v_discount_rule is null then
      raise exception 'The selected discount is not active or does not exist.';
    end if;

    v_rule_type := lower(coalesce(v_discount_rule->>'type', ''));
    v_rule_value := nullif(v_discount_rule->>'value', '')::numeric;

    if v_rule_value is null or v_rule_value <= 0 then
      raise exception 'The selected discount rule is invalid.';
    end if;

    if v_rule_type = 'percentage' then
      if v_rule_value > 100 then
        raise exception 'Percentage discount cannot exceed 100.';
      end if;

      v_discount := round(v_total * v_rule_value / 100, 2);

    elsif v_rule_type = 'fixed' then
      v_discount := least(v_rule_value, v_total);

    else
      raise exception 'Unsupported discount type.';
    end if;
  end if;

  v_discount := greatest(0, least(v_discount, v_total));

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

revoke all on function public.create_hotel_booking_with_discount(
  uuid, uuid, uuid, timestamptz, timestamptz,
  integer, numeric, uuid, text
) from public, anon;

grant execute on function public.create_hotel_booking_with_discount(
  uuid, uuid, uuid, timestamptz, timestamptz,
  integer, numeric, uuid, text
) to authenticated;

commit;
