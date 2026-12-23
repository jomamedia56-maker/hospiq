
-- =====================================================
-- HOSPIQ LICENCE AND ACCESS CONTROL
-- Migration: 007
-- Manual Bank Transfer
-- Developed by JOMA'S MEDIA
-- =====================================================


-- 1. HOTEL LICENCE PAYMENT HISTORY

create table public.hotel_license_payments (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  payment_reference text not null unique
    default (
      'HOSPIQ-' ||
      upper(
        substr(
          replace(gen_random_uuid()::text, '-', ''),
          1,
          12
        )
      )
    ),

  transfer_reference text,
  sender_name text,

  receipt_storage_path text,

  submitted_by uuid not null
    references auth.users(id) on delete restrict,

  amount_ngn integer not null default 100000
    check (amount_ngn = 100000),

  currency text not null default 'NGN'
    check (currency = 'NGN'),

  gateway text not null default 'manual_bank_transfer'
    check (gateway = 'manual_bank_transfer'),

  status text not null default 'pending'
    check (
      status in ('pending', 'successful', 'rejected')
    ),

  verified_by uuid
    references auth.users(id) on delete restrict,

  verified_at timestamptz,
  verification_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint license_payment_verification_consistency
    check (
      (
        status = 'pending'
        and verified_by is null
        and verified_at is null
      )
      or
      (
        status in ('successful', 'rejected')
        and verified_by is not null
        and verified_at is not null
      )
    )
);


-- 2. LICENCE PAYMENT INDEXES

create index license_payments_hotel_status_idx
on public.hotel_license_payments (
  hotel_id,
  status,
  created_at desc
);

create index license_payments_submitter_idx
on public.hotel_license_payments (
  submitted_by,
  created_at desc
);

create unique index one_pending_license_payment_per_hotel_idx
on public.hotel_license_payments (hotel_id)
where status = 'pending';

create unique index normalized_license_transfer_reference_idx
on public.hotel_license_payments (
  lower(trim(transfer_reference))
)
where transfer_reference is not null
  and trim(transfer_reference) <> '';


-- 3. UPDATED_AT TRIGGER

drop trigger if exists license_payments_updated_at
on public.hotel_license_payments;

create trigger license_payments_updated_at
before update on public.hotel_license_payments
for each row
execute function public.set_updated_at();


-- 4. VALIDATE LICENCE PAYMENT SUBMISSIONS
--
-- Only the service role may insert or update payment
-- verification records through the trusted Worker.
--
-- A submitted receipt is not proof of payment.
-- Verification requires independent confirmation
-- that the money reached the designated account.

create or replace function public.validate_license_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin

  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only the authorized platform payment service can process licence payments.';
  end if;

  if tg_op = 'INSERT' then

    if new.status <> 'pending' then
      raise exception 'New licence payments must begin as pending.';
    end if;

    if new.verified_by is not null
       or new.verified_at is not null then
      raise exception 'New licence payments cannot contain verification details.';
    end if;

    if new.amount_ngn <> 100000
       or new.currency <> 'NGN'
       or new.gateway <> 'manual_bank_transfer' then
      raise exception 'Invalid HOSPIQ licence payment configuration.';
    end if;

    if new.submitted_by is null then
      raise exception 'A payment submitter is required.';
    end if;

    if new.transfer_reference is not null
       and char_length(trim(new.transfer_reference)) > 120 then
      raise exception 'Transfer reference is too long.';
    end if;

    if new.sender_name is not null
       and char_length(trim(new.sender_name)) > 150 then
      raise exception 'Sender name is too long.';
    end if;

    if new.receipt_storage_path is not null
       and char_length(trim(new.receipt_storage_path)) > 500 then
      raise exception 'Receipt storage path is too long.';
    end if;

    return new;
  end if;


  if tg_op = 'UPDATE' then

    if old.status <> 'pending' then
      raise exception 'A processed licence payment cannot be changed.';
    end if;

    if new.id is distinct from old.id
       or new.hotel_id is distinct from old.hotel_id
       or new.payment_reference is distinct from old.payment_reference
       or new.transfer_reference is distinct from old.transfer_reference
       or new.sender_name is distinct from old.sender_name
       or new.receipt_storage_path is distinct from old.receipt_storage_path
       or new.submitted_by is distinct from old.submitted_by
       or new.amount_ngn is distinct from old.amount_ngn
       or new.currency is distinct from old.currency
       or new.gateway is distinct from old.gateway
       or new.created_at is distinct from old.created_at then
      raise exception 'Submitted licence payment details cannot be altered during verification.';
    end if;

    if new.status not in ('successful', 'rejected') then
      raise exception 'A pending payment can only be approved or rejected.';
    end if;

    if new.verified_by is null
       or new.verified_at is null then
      raise exception 'Verification identity and timestamp are required.';
    end if;

    if new.verified_by = old.submitted_by then
      raise exception 'A payment submitter cannot verify their own payment.';
    end if;

    if new.amount_ngn <> 100000
       or new.currency <> 'NGN'
       or new.gateway <> 'manual_bank_transfer' then
      raise exception 'Licence payment configuration cannot be changed.';
    end if;

    return new;
  end if;

  return new;
end;
$$;


drop trigger if exists validate_license_payment_trigger
on public.hotel_license_payments;

create trigger validate_license_payment_trigger
before insert or update
on public.hotel_license_payments
for each row
execute function public.validate_license_payment();


-- 5. AUTOMATIC HOTEL LICENCE ACTIVATION
--
-- A hotel becomes active only after the trusted
-- verification service marks its payment successful.

create or replace function public.activate_hotel_after_license_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin

  if new.status = 'successful'
     and old.status is distinct from 'successful' then

    update public.hotels
    set
      license_status = 'active',
      license_paid_at = new.verified_at,
      license_payment_reference = new.payment_reference,
      updated_at = now()
    where id = new.hotel_id;

    if not found then
      raise exception 'Hotel workspace not found for licence activation.';
    end if;

  end if;

  return new;
end;
$$;


drop trigger if exists activate_hotel_after_license_payment_trigger
on public.hotel_license_payments;

create trigger activate_hotel_after_license_payment_trigger
after update of status
on public.hotel_license_payments
for each row
execute function public.activate_hotel_after_license_payment();


-- 6. ENABLE ROW LEVEL SECURITY

alter table public.hotel_license_payments
enable row level security;


-- 7. LICENCE PAYMENT READ POLICIES

drop policy if exists license_payments_management_read
on public.hotel_license_payments;

create policy license_payments_management_read
on public.hotel_license_payments
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);


-- 8. RESTRICT DIRECT WRITES

revoke all on public.hotel_license_payments
from anon, authenticated;

grant select on public.hotel_license_payments
to authenticated;


-- 9. HOTEL OPERATIONAL ACCESS CHECK
--
-- Uses the authenticated user's active membership.
-- The trial is valid only until trial_ends_at.
-- Active paid licences remain operational.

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
    join public.hotel_memberships hm
      on hm.hotel_id = h.id
    where h.id = p_hotel_id
      and hm.user_id = (select auth.uid())
      and hm.status = 'active'
      and (
        h.license_status = 'active'
        or (
          h.license_status = 'trialing'
          and h.trial_ends_at > now()
        )
      )
  );
$$;


-- 10. LICENCE STATE LOOKUP

create or replace function public.get_hotel_license_state(
  p_hotel_id uuid
)
returns table (
  license_status text,
  trial_started_at timestamptz,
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
    case
      when h.license_status = 'trialing'
       and h.trial_ends_at <= now()
        then 'expired'
      else h.license_status
    end as license_status,

    h.trial_started_at,
    h.trial_ends_at,
    h.license_amount_ngn,

    public.can_operate_hotel(h.id) as operational_access

  from public.hotels h
  where h.id = p_hotel_id
    and exists (
      select 1
      from public.hotel_memberships hm
      where hm.hotel_id = h.id
        and hm.user_id = (select auth.uid())
        and hm.status = 'active'
    );
$$;


-- 11. FUNCTION EXECUTION PERMISSIONS

revoke all on function public.validate_license_payment()
from public, anon, authenticated;

revoke all on function public.activate_hotel_after_license_payment()
from public, anon, authenticated;

revoke all on function public.can_operate_hotel(uuid)
from public, anon;

revoke all on function public.get_hotel_license_state(uuid)
from public, anon;

grant execute on function public.can_operate_hotel(uuid)
to authenticated;

grant execute on function public.get_hotel_license_state(uuid)
to authenticated;


-- =====================================================
-- 12. HOSPIQ MANUAL BANK TRANSFER DETAILS
-- =====================================================
--
-- Display these details in the frontend payment screen.
-- Do not treat a submitted receipt or reference as
-- confirmation of actual bank credit.
--
-- Bank: OPay
-- Account Number: 6100337072
-- Account Name: JOMAS MEDIA
-- Licence Fee: NGN 100,000
--
-- Verification: JOMA'S MEDIA Super Admin only.
--
-- Support: +2349112825112
--
-- =====================================================
-- END OF MIGRATION 007
-- =====================================================
