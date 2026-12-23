
-- =====================================================
-- HOSPIQ STAFF MANAGEMENT AND ROLE PERMISSIONS
-- Migration: 010
-- Developed by JOMA'S MEDIA
-- =====================================================


-- 1. ADD STAFF TO A HOTEL WORKSPACE
--
-- Owner: can add managers and receptionists.
-- Manager: can add receptionists only.
-- Receptionists cannot add staff.
--
-- The target user must already have a HOSPIQ account.

create or replace function public.add_hotel_staff(
  p_hotel_id uuid,
  p_user_id uuid,
  p_role text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership_id uuid;
  v_actor uuid;
begin

  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if p_user_id is null or p_user_id = v_actor then
    raise exception 'Invalid staff account.';
  end if;

  if p_role not in ('manager', 'receptionist') then
    raise exception 'Only manager and receptionist roles can be assigned.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if public.has_hotel_role(
    p_hotel_id,
    array['owner']::text[]
  ) then
    null;

  elsif public.has_hotel_role(
    p_hotel_id,
    array['manager']::text[]
  ) then

    if p_role <> 'receptionist' then
      raise exception 'Managers can only add receptionists.';
    end if;

  else
    raise exception 'You are not authorized to manage hotel staff.';
  end if;

  if not exists (
    select 1
    from auth.users u
    where u.id = p_user_id
  ) then
    raise exception 'This user does not have a registered HOSPIQ account.';
  end if;

  perform 1
  from public.hotels h
  where h.id = p_hotel_id
  for update;

  if not found then
    raise exception 'Hotel workspace not found.';
  end if;

  if exists (
    select 1
    from public.hotel_memberships hm
    where hm.hotel_id = p_hotel_id
      and hm.user_id = p_user_id
  ) then
    raise exception 'This user already has a membership record. Update the existing membership instead.';
  end if;

  insert into public.hotel_memberships (
    hotel_id,
    user_id,
    role,
    status
  )
  values (
    p_hotel_id,
    p_user_id,
    p_role,
    'active'
  )
  returning id into v_membership_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    p_hotel_id,
    v_actor,
    'staff_added',
    'hotel_membership',
    v_membership_id,
    jsonb_build_object(
      'staff_user_id', p_user_id,
      'assigned_role', p_role
    )
  );

  return v_membership_id;
end;
$$;


-- 2. UPDATE STAFF ROLE OR ACCESS STATUS
--
-- Owner: can manage managers and receptionists.
-- Manager: can manage receptionists only.
-- Owner memberships cannot be changed here.
--
-- Revoked memberships may be reactivated by an owner
-- after a new authorization decision.

create or replace function public.update_hotel_staff(
  p_hotel_id uuid,
  p_membership_id uuid,
  p_new_role text,
  p_new_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_target_user uuid;
  v_old_role text;
  v_old_status text;
  v_is_owner boolean;
begin

  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_new_role not in ('manager', 'receptionist') then
    raise exception 'Invalid staff role.';
  end if;

  if p_new_status not in ('active', 'suspended', 'revoked') then
    raise exception 'Invalid staff access status.';
  end if;

  v_is_owner := public.has_hotel_role(
    p_hotel_id,
    array['owner']::text[]
  );

  if not v_is_owner
     and not public.has_hotel_role(
       p_hotel_id,
       array['manager']::text[]
     ) then
    raise exception 'You are not authorized to manage hotel staff.';
  end if;

  select
    hm.user_id,
    hm.role,
    hm.status
  into
    v_target_user,
    v_old_role,
    v_old_status
  from public.hotel_memberships hm
  where hm.id = p_membership_id
    and hm.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Staff membership not found.';
  end if;

  if v_old_role = 'owner' then
    raise exception 'Owner membership cannot be changed through staff management.';
  end if;

  if v_target_user = v_actor then
    raise exception 'You cannot change your own staff membership.';
  end if;

  if not v_is_owner then

    if v_old_role <> 'receptionist'
       or p_new_role <> 'receptionist' then
      raise exception 'Managers can only manage receptionist accounts.';
    end if;

  end if;

  if v_old_status = 'revoked'
     and p_new_status <> 'active'
     and p_new_status <> 'revoked' then
    raise exception 'Invalid revoked membership transition.';
  end if;

  update public.hotel_memberships
  set
    role = p_new_role,
    status = p_new_status
  where id = p_membership_id
    and hotel_id = p_hotel_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    p_hotel_id,
    v_actor,
    'staff_membership_updated',
    'hotel_membership',
    p_membership_id,
    jsonb_build_object(
      'staff_user_id', v_target_user,
      'old_role', v_old_role,
      'new_role', p_new_role,
      'old_status', v_old_status,
      'new_status', p_new_status
    )
  );

  return true;
end;
$$;


-- 3. REMOVE STAFF ACCESS
--
-- This revokes membership access without deleting
-- the account or historical records.
--
-- Owners can revoke managers and receptionists.
-- Managers can revoke receptionists only.

create or replace function public.revoke_hotel_staff(
  p_hotel_id uuid,
  p_membership_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_target_user uuid;
  v_target_role text;
begin

  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_reason is null
     or char_length(trim(p_reason)) not between 5 and 500 then
    raise exception 'A valid revocation reason is required.';
  end if;

  select hm.user_id, hm.role
  into v_target_user, v_target_role
  from public.hotel_memberships hm
  where hm.id = p_membership_id
    and hm.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Staff membership not found.';
  end if;

  if v_target_role = 'owner' then
    raise exception 'Hotel ownership cannot be revoked through staff management.';
  end if;

  if v_target_user = v_actor then
    raise exception 'You cannot revoke your own staff membership.';
  end if;

  if public.has_hotel_role(
    p_hotel_id,
    array['owner']::text[]
  ) then
    null;

  elsif public.has_hotel_role(
    p_hotel_id,
    array['manager']::text[]
  ) then

    if v_target_role <> 'receptionist' then
      raise exception 'Managers can only revoke receptionist accounts.';
    end if;

  else
    raise exception 'You are not authorized to revoke staff access.';
  end if;

  update public.hotel_memberships
  set status = 'revoked'
  where id = p_membership_id
    and hotel_id = p_hotel_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    p_hotel_id,
    v_actor,
    'staff_access_revoked',
    'hotel_membership',
    p_membership_id,
    jsonb_build_object(
      'staff_user_id', v_target_user,
      'staff_role', v_target_role,
      'reason', trim(p_reason)
    )
  );

  return true;
end;
$$;


-- 4. STAFF MEMBERSHIP LOOKUP
--
-- Returns membership information only to authorized
-- hotel owners and managers.
--
-- This is a minimal staff directory, not a guest-data
-- or financial-data access endpoint.

create or replace function public.get_hotel_staff(
  p_hotel_id uuid
)
returns table (
  membership_id uuid,
  staff_user_id uuid,
  staff_name text,
  staff_email text,
  staff_role text,
  staff_status text,
  joined_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only owners and managers can view the staff directory.';
  end if;

  return query
  select
    hm.id,
    hm.user_id,
    pr.full_name,
    au.email::text,
    hm.role,
    hm.status,
    hm.created_at
  from public.hotel_memberships hm
  join public.profiles pr
    on pr.id = hm.user_id
  join auth.users au
    on au.id = hm.user_id
  where hm.hotel_id = p_hotel_id
  order by
    case hm.role
      when 'owner' then 1
      when 'manager' then 2
      else 3
    end,
    pr.full_name;
end;
$$;


-- 5. RESTRICT DIRECT MEMBERSHIP WRITES
--
-- All staff changes must go through authorized RPCs.

revoke insert, update, delete
on public.hotel_memberships
from anon, authenticated;


-- 6. RESTRICT DIRECT AUDIT LOG WRITES

revoke insert, update, delete
on public.audit_logs
from anon, authenticated;


-- 7. RPC EXECUTION PERMISSIONS

revoke all on function public.add_hotel_staff(
  uuid, uuid, text
) from public, anon;

revoke all on function public.update_hotel_staff(
  uuid, uuid, text, text
) from public, anon;

revoke all on function public.revoke_hotel_staff(
  uuid, uuid, text
) from public, anon;

revoke all on function public.get_hotel_staff(
  uuid
) from public, anon;


grant execute on function public.add_hotel_staff(
  uuid, uuid, text
) to authenticated;

grant execute on function public.update_hotel_staff(
  uuid, uuid, text, text
) to authenticated;

grant execute on function public.revoke_hotel_staff(
  uuid, uuid, text
) to authenticated;

grant execute on function public.get_hotel_staff(
  uuid
) to authenticated;


-- =====================================================
-- END OF MIGRATION 010
-- =====================================================
