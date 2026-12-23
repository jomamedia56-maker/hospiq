
-- =====================================================
-- HOSPIQ LICENSE AND ACCESS CONTROL
-- Migration: 007
-- Manual Bank Transfer
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. HOTEL LICENSE PAYMENT HISTORY

create table public.hotel_license_payments (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  payment_reference text not null unique
    default (
      'HOSPIQ-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
    ),

  bank_transfer_reference text not null unique
    check (length(btrim(bank_transfer_reference)) > 0),

  sender_name text not null
    check (length(btrim(sender_name)) > 0),

  submitted_by uuid not null
    references auth.users(id) on delete restrict,

  receipt_storage_path text,

  amount_ngn integer not null default 100000
    check (amount_ngn = 100000),

  currency text not null default 'NGN'
    check (currency = 'NGN'),

  payment_status text not null default 'pending'
    check (payment_status in (
      'pending',
      'successful',
      'rejected'
    )),

  payment_gateway text not null default 'manual_bank_transfer'
    check (payment_gateway = 'manual_bank_transfer'),

  verified_by uuid
    references auth.users(id) on delete restrict,

  verified_at timestamptz,

  verification_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. PAYMENT INDEXES

create index license_payments_hotel_idx
on public.hotel_license_payments(hotel_id, created_at desc);

create index license_payments_status_idx
on public.hotel_license_payments(payment_status);

create index license_payments_submitter_idx
on public.hotel_license_payments(submitted_by);

-- Prevent simultaneous pending payments for one hotel.
create unique index license_payments_one_pending_per_hotel_idx
on public.hotel_license_payments(hotel_id)
where payment_status = 'pending';

-- Prevent duplicate bank references with different letter casing
-- or accidental surrounding spaces.
create unique index license_payments_normalized_bank_reference_idx
on public.hotel_license_payments(
  lower(btrim(bank_transfer_reference))
);

-- 3. UPDATED_AT TRIGGER

create trigger license_payments_updated_at
before update on public.hotel_license_payments
for each row
execute function public.set_updated_at();

-- 4. PAYMENT VALIDATION AND STATE PROTECTION

create or replace function public.validate_license_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin

  -- Only the trusted backend may create payment records.
  if tg_op = 'INSERT' then

    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the authorized server can create payment records.';
    end if;

    -- New payments must always begin as pending.
    if new.payment_status <> 'pending' then
      raise exception 'New license payments must begin as pending.';
    end if;

    if new.verified_by is not null
       or new.verified_at is not null then
      raise exception 'New payments cannot contain verification details.';
    end if;

  end if;

  -- Fixed payment requirements.
  if new.amount_ngn <> 100000 then
    raise exception 'HOSPIQ license fee must be NGN 100,000.';
  end if;

  if new.currency <> 'NGN' then
    raise exception 'HOSPIQ license payments must use NGN.';
  end if;

  if new.payment_gateway <> 'manual_bank_transfer' then
    raise exception 'Unsupported payment method.';
  end if;

  if length(btrim(new.bank_transfer_reference)) = 0 then
    raise exception 'A valid bank transfer reference is required.';
  end if;

  if length(btrim(new.sender_name)) = 0 then
    raise exception 'The sender name is required.';
  end if;

  -- Updates are restricted to one final transition:
  -- pending -> successful OR pending -> rejected.
  if tg_op = 'UPDATE' then

    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the authorized server can update payment records.';
    end if;

    if old.payment_status <> 'pending' then
      raise exception 'Finalized payment records cannot be modified.';
    end if;

    if new.payment_status not in ('successful', 'rejected') then
      raise exception 'Invalid payment status transition.';
    end if;

    -- Protect the original payment submission details.
    if new.id is distinct from old.id
       or new.hotel_id is distinct from old.hotel_id
       or new.payment_reference is distinct from old.payment_reference
       or new.bank_transfer_reference is distinct from old.bank_transfer_reference
       or new.sender_name is distinct from old.sender_name
       or new.submitted_by is distinct from old.submitted_by
       or new.receipt_storage_path is distinct from old.receipt_storage_path
       or new.amount_ngn is distinct from old.amount_ngn
       or new.currency is distinct from old.currency
       or new.payment_gateway is distinct from old.payment_gateway
       or new.created_at is distinct from old.created_at then

      raise exception 'Original payment submission details cannot be changed.';
    end if;

  end if;

  -- Both successful and rejected payments require
  -- an identified verifier and verification timestamp.
  if new.payment_status in ('successful', 'rejected') then

    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the authorized server can finalize payments.';
    end if;

    if new.verified_by is null or new.verified_at is null then
      raise exception 'Finalized payments require verification details.';
    end if;

  end if;

  if new.payment_status = 'rejected'
     and (
       new.verification_notes is null
       or length(btrim(new.verification_notes)) = 0
     ) then

    raise exception 'A rejection reason is required.';

  end if;

  return new;
end;
$$;

create trigger validate_license_payment_trigger
before insert or update on public.hotel_license_payments
for each row
execute function public.validate_license_payment();

revoke all on function public.validate_license_payment()
from public, anon, authenticated;

-- 5. AUTOMATIC LICENSE ACTIVATION AFTER VERIFICATION

create or replace function public.activate_hotel_after_license_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin

  if new.payment_status = 'successful' then

    if tg_op = 'INSERT'
       or old.payment_status is distinct from 'successful' then

      update public.hotels
      set license_status = 'active'
      where id = new.hotel_id;

      if not found then
        raise exception 'Hotel workspace not found.';
      end if;

    end if;

  end if;

  return new;
end;
$$;

create trigger activate_hotel_after_license_payment_trigger
after insert or update on public.hotel_license_payments
for each row
execute function public.activate_hotel_after_license_payment();

revoke all on function public.activate_hotel_after_license_payment()
from public, anon, authenticated;

-- 6. LICENSE PAYMENT VISIBILITY

alter table public.hotel_license_payments
enable row level security;

create policy "Hotel owners and managers can view license payments"
on public.hotel_license_payments
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

grant select
on public.hotel_license_payments
to authenticated;

revoke insert, update, delete, truncate
on public.hotel_license_payments
from anon, authenticated;

-- 7. CHECK HOTEL OPERATIONAL ACCESS

create or replace function public.can_operate_hotel(
  p_hotel_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hotels h
    join public.hotel_memberships m
      on m.hotel_id = h.id
    where h.id = p_hotel_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        (
          h.license_status = 'trialing'
          and h.trial_ends_at > now()
        )
        or h.license_status = 'active'
      )
  );
$$;

revoke all on function
  public.can_operate_hotel(uuid)
from public, anon;

grant execute on function
  public.can_operate_hotel(uuid)
to authenticated;

-- 8. LICENSE ACCESS INFORMATION

create or replace function public.get_hotel_license_state(
  p_hotel_id uuid
)
returns table (
  license_status text,
  trial_ends_at timestamptz,
  license_amount_ngn integer,
  operational_access boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.license_status,
    h.trial_ends_at,
    h.license_amount_ngn,
    (
      (
        h.license_status = 'trialing'
        and h.trial_ends_at > now()
      )
      or h.license_status = 'active'
    ) as operational_access
  from public.hotels h
  where h.id = p_hotel_id
    and exists (
      select 1
      from public.hotel_memberships m
      where m.hotel_id = h.id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
    );
$$;

revoke all on function
  public.get_hotel_license_state(uuid)
from public, anon;

grant execute on function
  public.get_hotel_license_state(uuid)
to authenticated;

-- =====================================================
-- END OF MIGRATION 007
-- =====================================================
