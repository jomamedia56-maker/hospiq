
-- =====================================================
-- HOSPIQ LICENSE AND ACCESS CONTROL
-- Migration: 007
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. HOTEL LICENSE PAYMENT HISTORY

create table public.hotel_license_payments (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  payment_reference text not null unique,
  flutterwave_transaction_id text unique,

  amount_ngn integer not null default 100000
    check (amount_ngn = 100000),

  currency text not null default 'NGN'
    check (currency = 'NGN'),

  payment_status text not null default 'pending'
    check (payment_status in (
      'pending',
      'successful',
      'failed'
    )),

  payment_gateway text not null default 'flutterwave'
    check (payment_gateway = 'flutterwave'),

  verified_at timestamptz,
  gateway_response jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. PAYMENT INDEXES

create index license_payments_hotel_idx
on public.hotel_license_payments(hotel_id, created_at desc);

create index license_payments_status_idx
on public.hotel_license_payments(payment_status);

-- 3. UPDATED_AT TRIGGER

create trigger license_payments_updated_at
before update on public.hotel_license_payments
for each row
execute function public.set_updated_at();

-- 4. PAYMENT VALIDATION

create or replace function public.validate_license_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.amount_ngn <> 100000 then
    raise exception 'HOSPIQ license fee must be NGN 100,000.';
  end if;

  if new.currency <> 'NGN' then
    raise exception 'HOSPIQ license payments must use NGN.';
  end if;

  if new.payment_gateway <> 'flutterwave' then
    raise exception 'Unsupported payment gateway.';
  end if;

  if new.payment_status = 'successful'
     and (
       new.flutterwave_transaction_id is null
       or new.verified_at is null
     ) then
    raise exception 'Successful payment requires verified transaction details.';
  end if;

  return new;
end;
$$;

create trigger validate_license_payment_trigger
before insert or update on public.hotel_license_payments
for each row
execute function public.validate_license_payment();

-- 5. LICENSE PAYMENT VISIBILITY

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

-- 6. CHECK HOTEL OPERATIONAL ACCESS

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

-- 7. LICENSE ACCESS INFORMATION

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
