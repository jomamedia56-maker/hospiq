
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

  -- Internal HOSPIQ payment reference
  payment_reference text not null unique
    default (
      'HOSPIQ-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
    ),

  -- Customer's actual bank transfer reference
  bank_transfer_reference text not null unique,

  sender_name text not null,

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

-- 3. UPDATED_AT TRIGGER

create trigger license_payments_updated_at
before update on public.hotel_license_payments
for each row
execute function public.set_updated_at();

-- 4. PAYMENT VALIDATION

create or replace function public.validate_license_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.amount_ngn <> 100000 then
    raise exception 'HOSPIQ license fee must be NGN 100,000.';
  end if;

  if new.currency <> 'NGN' then
    raise exception 'HOSPIQ license payments must use NGN.';
  end if;

  if new.payment_gateway <> 'manual_bank_transfer' then
    raise exception 'Unsupported payment method.';
  end if;

  if new.payment_status = 'successful' then

    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the authorized server can verify payments.';
    end if;

    if new.bank_transfer_reference is null
       or new.verified_by is null
       or new.verified_at is null then
      raise exception 'Verified payments require bank reference and verification details.';
    end if;
  end if;

  if new.payment_status = 'rejected'
     and (
       new.verification_notes is null
       or length(trim(new.verification_notes)) = 0
     ) then
    raise exception 'A rejection reason is required.';
  end if;

  if tg_op = 'UPDATE'
     and old.payment_status = 'successful' then
    raise exception 'Verified license payments cannot be modified.';
  end if;

  return new;
end;
$$;

create trigger validate_license_payment_trigger
before insert or update on public.hotel_license_payments
for each row
execute function public.validate_license_payment();

-- 5. AUTOMATIC LICENSE ACTIVATION AFTER VERIFICATION

create or replace function public.activate_hotel_after_license_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payment_status = 'successful'
     and (
       tg_op = 'INSERT'
       or old.payment_status is distinct from 'successful'
     ) then

    update public.hotels
    set license_status = 'active'
    where id = new.hotel_id;

    if not found then
      raise exception 'Hotel workspace not found.';
    end if;

  end if;

  return new;
end;
$$;

create trigger activate_hotel_after_license_payment_trigger
after insert or update on public.hotel_license_payments
for each row
execute function public.activate_hotel_after_license_payment();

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
from public;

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
from public;

grant execute on function
  public.get_hotel_license_state(uuid)
to authenticated;

-- =====================================================
-- END OF MIGRATION 007
-- =====================================================
