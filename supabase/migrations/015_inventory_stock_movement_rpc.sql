
-- HOSPIQ MIGRATION 015
-- Atomic inventory stock movement recording.
-- Keeps quantity updates and movement history in one transaction.

create or replace function public.record_inventory_movement(
  p_hotel_id uuid,
  p_item_id uuid,
  p_movement_type text,
  p_quantity numeric,
  p_reason text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.inventory_items%rowtype;
  v_movement public.inventory_movements%rowtype;
begin
  if p_movement_type not in ('in', 'out', 'adjustment') then
    raise exception 'Invalid inventory movement type.';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero.';
  end if;

  if p_reason is null
     or char_length(trim(p_reason)) < 3
     or char_length(trim(p_reason)) > 500 then
    raise exception 'A valid movement reason is required.';
  end if;

  if p_movement_type = 'out' then
    update public.inventory_items
    set quantity = quantity - p_quantity
    where id = p_item_id
      and hotel_id = p_hotel_id
      and quantity >= p_quantity
    returning * into v_item;

    if not found then
      raise exception 'Insufficient stock or inventory item not found.';
    end if;
  elsif p_movement_type = 'in' then
    update public.inventory_items
    set quantity = quantity + p_quantity
    where id = p_item_id
      and hotel_id = p_hotel_id
    returning * into v_item;

    if not found then
      raise exception 'Inventory item not found.';
    end if;
  else
    update public.inventory_items
    set quantity = p_quantity
    where id = p_item_id
      and hotel_id = p_hotel_id
    returning * into v_item;

    if not found then
      raise exception 'Inventory item not found.';
    end if;
  end if;

  insert into public.inventory_movements (
    hotel_id,
    item_id,
    movement_type,
    quantity,
    reason,
    created_by
  )
  values (
    p_hotel_id,
    p_item_id,
    p_movement_type,
    p_quantity,
    trim(p_reason),
    p_user_id
  )
  returning * into v_movement;

  return jsonb_build_object(
    'item', to_jsonb(v_item),
    'movement', to_jsonb(v_movement)
  );
end;
$$;

revoke all on function public.record_inventory_movement(
  uuid, uuid, text, numeric, text, uuid
) from public, anon, authenticated;

grant execute on function public.record_inventory_movement(
  uuid, uuid, text, numeric, text, uuid
) to service_role;
