
-- =====================================================
-- HOSPIQ HOTEL OWNERSHIP TRANSFER
-- Migration: 011
-- Developed by JOMA'S MEDIA
-- =====================================================


-- =====================================================
-- 1. OWNERSHIP TRANSFER REQUESTS
-- =====================================================

create table public.hotel_ownership_transfer_requests (
  id uuid primary key default public.gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  current_owner_id uuid not null
    references auth.users(id) on delete restrict,

  proposed_owner_id uuid not null
    references auth.users(id) on delete restrict,

  reason text not null
    check (char_length(trim(reason)) between 10 and 1000),

  status text not null default 'pending'
    check (
      status in (
        'pending',
        'accepted',
        'rejected',
        'cancelled',
        'expired'
      )
    ),

  requested_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '72 hours'),

  accepted_at timestamptz,
  rejected_at timestamptz,
  cancelled_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint different_transfer_owners
    check (current_owner_id <> proposed_owner_id),

  constraint valid_transfer_expiry
    check (expires_at > requested_at),

  constraint valid_transfer_completion
    check (
      (status <> 'accepted' or accepted_at is not null)
      and
      (status <> 'rejected' or rejected_at is not null)
      and
      (status <> 'cancelled' or cancelled_at is not null)
    )
);


-- =====================================================
-- 2. INDEXES
-- =====================================================

create unique index one_pending_ownership_transfer_per_hotel
on public.hotel_ownership_transfer_requests(hotel_id)
where status = 'pending';

create index ownership_transfer_current_owner_idx
on public.hotel_ownership_transfer_requests(current_owner_id);

create index ownership_transfer_proposed_owner_idx
on public.hotel_ownership_transfer_requests(proposed_owner_id);

create index ownership_transfer_hotel_idx
on public.hotel_ownership_transfer_requests(hotel_id);

create index ownership_transfer_expiry_idx
on public.hotel_ownership_transfer_requests(expires_at)
where status = 'pending';


-- =====================================================
-- 3. UPDATED AT TRIGGER
-- =====================================================

create trigger set_ownership_transfer_updated_at
before update on public.hotel_ownership_transfer_requests
for each row
execute function public.set_updated_at();


-- =====================================================
-- 4. ROW LEVEL SECURITY
-- =====================================================

alter table public.hotel_ownership_transfer_requests
enable row level security;

create policy "Transfer participants can view requests"
on public.hotel_ownership_transfer_requests
for select
to authenticated
using (
  auth.uid() = current_owner_id
  or auth.uid() = proposed_owner_id
);


-- =====================================================
-- 5. RESTRICT DIRECT WRITES
-- =====================================================

revoke all on public.hotel_ownership_transfer_requests
from anon, authenticated;

grant select on public.hotel_ownership_transfer_requests
to authenticated;


-- =====================================================
-- 6. INITIATE OWNERSHIP TRANSFER
-- =====================================================

create or replace function public.request_hotel_ownership_transfer(
  p_hotel_id uuid,
  p_proposed_owner_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_request_id uuid;
  v_membership_id uuid;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if p_hotel_id is null
     or p_proposed_owner_id is null
     or p_proposed_owner_id = v_actor then
    raise exception 'Invalid ownership transfer details.';
  end if;

  if p_reason is null
     or char_length(trim(p_reason)) < 10
     or char_length(trim(p_reason)) > 1000 then
    raise exception 'Provide a reason between 10 and 1000 characters.';
  end if;

  -- Lock hotel first to maintain consistent lock ordering.
  perform 1
  from public.hotels
  where id = p_hotel_id
  for update;

  if not found then
    raise exception 'Hotel workspace not found.';
  end if;

  -- Confirm current active owner.
  select id
  into v_membership_id
  from public.hotel_memberships
  where hotel_id = p_hotel_id
    and user_id = v_actor
    and role = 'owner'
    and status = 'active'
  for update;

  if v_membership_id is null then
    raise exception 'Only the active hotel owner can request a transfer.';
  end if;

  -- Proposed owner must already be an active staff member.
  select id
  into v_membership_id
  from public.hotel_memberships
  where hotel_id = p_hotel_id
    and user_id = p_proposed_owner_id
    and status = 'active'
    and role in ('manager', 'receptionist')
  for update;

  if v_membership_id is null then
    raise exception 'The proposed owner must first be an active hotel staff member.';
  end if;

  -- Expire previous pending requests whose deadlines have passed.
  update public.hotel_ownership_transfer_requests
  set status = 'expired'
  where hotel_id = p_hotel_id
    and status = 'pending'
    and expires_at <= now();

  -- Create new request.
  insert into public.hotel_ownership_transfer_requests (
    hotel_id,
    current_owner_id,
    proposed_owner_id,
    reason
  )
  values (
    p_hotel_id,
    v_actor,
    p_proposed_owner_id,
    trim(p_reason)
  )
  returning id into v_request_id;

  -- Audit the request.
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
    'ownership_transfer_requested',
    'hotel_ownership_transfer',
    v_request_id,
    jsonb_build_object(
      'proposed_owner_id', p_proposed_owner_id,
      'expires_at', (
        select expires_at
        from public.hotel_ownership_transfer_requests
        where id = v_request_id
      )
    )
  );

  return v_request_id;
end;
$$;


-- =====================================================
-- 7. ACCEPT OWNERSHIP TRANSFER
-- =====================================================

create or replace function public.accept_hotel_ownership_transfer(
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_request public.hotel_ownership_transfer_requests%rowtype;
  v_hotel_id uuid;
  v_old_membership_id uuid;
  v_new_membership_id uuid;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if p_request_id is null then
    raise exception 'A valid transfer request is required.';
  end if;

  -- Read hotel ID first without locking the request.
  select hotel_id
  into v_hotel_id
  from public.hotel_ownership_transfer_requests
  where id = p_request_id;

  if not found then
    raise exception 'Ownership transfer request not found.';
  end if;

  -- Lock hotel first to maintain consistent lock ordering.
  perform 1
  from public.hotels
  where id = v_hotel_id
  for update;

  if not found then
    raise exception 'Hotel workspace not found.';
  end if;

  -- Lock and re-read the transfer request.
  select *
  into v_request
  from public.hotel_ownership_transfer_requests
  where id = p_request_id
    and hotel_id = v_hotel_id
  for update;

  if not found then
    raise exception 'Ownership transfer request not found.';
  end if;

  if v_request.proposed_owner_id <> v_actor then
    raise exception 'Only the proposed new owner can accept this request.';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'This transfer request is no longer pending.';
  end if;

  -- Expire without raising an exception afterwards.
  -- An exception would roll back the expiry update.
  if v_request.expires_at <= now() then
    update public.hotel_ownership_transfer_requests
    set status = 'expired'
    where id = p_request_id
      and hotel_id = v_hotel_id;

    return;
  end if;

  -- Confirm original owner still holds active ownership.
  select id
  into v_old_membership_id
  from public.hotel_memberships
  where hotel_id = v_hotel_id
    and user_id = v_request.current_owner_id
    and role = 'owner'
    and status = 'active'
  for update;

  if v_old_membership_id is null then
    raise exception 'The original owner is no longer authorized to transfer this hotel.';
  end if;

  -- Confirm proposed owner remains an active staff member.
  select id
  into v_new_membership_id
  from public.hotel_memberships
  where hotel_id = v_hotel_id
    and user_id = v_actor
    and role in ('manager', 'receptionist')
    and status = 'active'
  for update;

  if v_new_membership_id is null then
    raise exception 'You must remain an active hotel staff member to accept ownership.';
  end if;

  -- Demote previous owner first.
  -- This satisfies the one-active-owner unique index.
  update public.hotel_memberships
  set role = 'manager'
  where id = v_old_membership_id
    and hotel_id = v_hotel_id;

  if not found then
    raise exception 'Could not update the previous owner membership.';
  end if;

  -- Promote proposed owner.
  update public.hotel_memberships
  set role = 'owner'
  where id = v_new_membership_id
    and hotel_id = v_hotel_id;

  if not found then
    raise exception 'Could not promote the proposed owner.';
  end if;

  -- Mark request accepted.
  update public.hotel_ownership_transfer_requests
  set
    status = 'accepted',
    accepted_at = now()
  where id = p_request_id
    and hotel_id = v_hotel_id;

  -- Record transfer in audit log.
  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    v_hotel_id,
    v_actor,
    'ownership_transfer_accepted',
    'hotel_ownership_transfer',
    p_request_id,
    jsonb_build_object(
      'previous_owner_id', v_request.current_owner_id,
      'new_owner_id', v_actor,
      'previous_owner_new_role', 'manager',
      'accepted_at', now()
    )
  );
end;
$$;


-- =====================================================
-- 8. REJECT OWNERSHIP TRANSFER
-- =====================================================

create or replace function public.reject_hotel_ownership_transfer(
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_request public.hotel_ownership_transfer_requests%rowtype;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  select *
  into v_request
  from public.hotel_ownership_transfer_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Ownership transfer request not found.';
  end if;

  if v_request.proposed_owner_id <> v_actor then
    raise exception 'Only the proposed owner can reject this request.';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'This request is no longer pending.';
  end if;

  if v_request.expires_at <= now() then
    update public.hotel_ownership_transfer_requests
    set status = 'expired'
    where id = p_request_id;

    return;
  end if;

  update public.hotel_ownership_transfer_requests
  set
    status = 'rejected',
    rejected_at = now()
  where id = p_request_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    v_request.hotel_id,
    v_actor,
    'ownership_transfer_rejected',
    'hotel_ownership_transfer',
    p_request_id,
    '{}'::jsonb
  );
end;
$$;


-- =====================================================
-- 9. CANCEL OWNERSHIP TRANSFER
-- =====================================================

create or replace function public.cancel_hotel_ownership_transfer(
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_request public.hotel_ownership_transfer_requests%rowtype;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  select *
  into v_request
  from public.hotel_ownership_transfer_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Ownership transfer request not found.';
  end if;

  if v_request.current_owner_id <> v_actor then
    raise exception 'Only the current owner can cancel this request.';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'This request is no longer pending.';
  end if;

  if v_request.expires_at <= now() then
    update public.hotel_ownership_transfer_requests
    set status = 'expired'
    where id = p_request_id;

    return;
  end if;

  update public.hotel_ownership_transfer_requests
  set
    status = 'cancelled',
    cancelled_at = now()
  where id = p_request_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    v_request.hotel_id,
    v_actor,
    'ownership_transfer_cancelled',
    'hotel_ownership_transfer',
    p_request_id,
    '{}'::jsonb
  );
end;
$$;


-- =====================================================
-- 10. FUNCTION PERMISSIONS
-- =====================================================

revoke all on function public.request_hotel_ownership_transfer(uuid, uuid, text)
from public, anon;

revoke all on function public.accept_hotel_ownership_transfer(uuid)
from public, anon;

revoke all on function public.reject_hotel_ownership_transfer(uuid)
from public, anon;

revoke all on function public.cancel_hotel_ownership_transfer(uuid)
from public, anon;


grant execute on function public.request_hotel_ownership_transfer(uuid, uuid, text)
to authenticated;

grant execute on function public.accept_hotel_ownership_transfer(uuid)
to authenticated;

grant execute on function public.reject_hotel_ownership_transfer(uuid)
to authenticated;

grant execute on function public.cancel_hotel_ownership_transfer(uuid)
to authenticated;


-- =====================================================
-- END OF MIGRATION 011
-- DEVELOPED BY JOMA'S MEDIA
-- =====================================================
