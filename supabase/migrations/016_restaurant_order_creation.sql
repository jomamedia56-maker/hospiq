
-- HOSPIQ MIGRATION 016
-- ATOMIC RESTAURANT ORDER CREATION

create or replace function public.create_restaurant_order(
  p_hotel_id uuid,
  p_guest_name text,
  p_room_number text,
  p_notes text,
  p_items jsonb,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_reference text;
  v_subtotal numeric(14,2) := 0;
  v_item jsonb;
  v_menu_item_id uuid;
  v_quantity integer;
  v_menu_item record;
  v_order_items jsonb := '[]'::jsonb;
begin
  if p_hotel_id is null then
    raise exception 'A valid hotel is required.';
  end if;

  if p_guest_name is null
     or char_length(trim(p_guest_name)) < 2
     or char_length(trim(p_guest_name)) > 150 then
    raise exception 'Enter a valid guest name.';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Add between 1 and 50 order items.';
  end if;

  v_reference :=
    'ORD-' ||
    to_char(now(), 'YYYYMMDD') ||
    '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.restaurant_orders (
    hotel_id,
    order_reference,
    guest_name,
    room_number,
    status,
    payment_status,
    subtotal,
    notes,
    created_by
  )
  values (
    p_hotel_id,
    v_reference,
    trim(p_guest_name),
    nullif(trim(coalesce(p_room_number, '')), ''),
    'Pending',
    'Unpaid',
    0,
    nullif(trim(coalesce(p_notes, '')), ''),
    p_user_id
  )
  returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    begin
      v_menu_item_id := (v_item->>'menu_item_id')::uuid;
      v_quantity := (v_item->>'quantity')::integer;
    exception when others then
      raise exception 'An order item contains invalid information.';
    end;

    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'Item quantity must be between 1 and 100.';
    end if;

    select id, name, price
    into v_menu_item
    from public.restaurant_menu_items
    where id = v_menu_item_id
      and hotel_id = p_hotel_id
      and is_available = true
    for share;

    if not found then
      raise exception 'A selected menu item is unavailable.';
    end if;

    v_subtotal := v_subtotal + (v_menu_item.price * v_quantity);

    insert into public.restaurant_order_items (
      hotel_id,
      order_id,
      menu_item_id,
      item_name,
      unit_price,
      quantity,
      line_total
    )
    values (
      p_hotel_id,
      v_order_id,
      v_menu_item.id,
      v_menu_item.name,
      v_menu_item.price,
      v_quantity,
      v_menu_item.price * v_quantity
    );

    v_order_items := v_order_items || jsonb_build_array(
      jsonb_build_object(
        'menu_item_id', v_menu_item.id,
        'item_name', v_menu_item.name,
        'unit_price', v_menu_item.price,
        'quantity', v_quantity,
        'line_total', v_menu_item.price * v_quantity
      )
    );
  end loop;

  update public.restaurant_orders
  set subtotal = v_subtotal
  where id = v_order_id
    and hotel_id = p_hotel_id;

  return jsonb_build_object(
    'id', v_order_id,
    'order_reference', v_reference,
    'guest_name', trim(p_guest_name),
    'room_number', nullif(trim(coalesce(p_room_number, '')), ''),
    'status', 'Pending',
    'payment_status', 'Unpaid',
    'subtotal', v_subtotal,
    'items', v_order_items
  );
end;
$$;

revoke all on function public.create_restaurant_order(
  uuid, text, text, text, jsonb, uuid
) from public, anon, authenticated;

grant execute on function public.create_restaurant_order(
  uuid, text, text, text, jsonb, uuid
) to service_role;
