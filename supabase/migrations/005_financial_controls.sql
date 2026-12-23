
-- =====================================================
-- HOSPIQ FINANCIAL CONTROLS
-- Migration: 005
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. FINANCIAL ACTION REQUESTS
create table public.financial_action_requests (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null references public.hotels(id) on delete restrict,
  booking_id uuid not null,
  payment_id uuid,

  request_type text not null
    check (request_type in (
      'refund',
      'reversal',
      'payment_correction',
      'discount',
      'unpaid_checkout'
    )),

  requested_amount numeric(12,2)
    check (requested_amount is null or requested_amount >= 0),

  reason text not null,

  status text not null default 'pending'
    check (status in (
      'pending',
      'approved',
      'rejected',
      'completed'
    )),

  requested_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_notes text,

  completed_at timestamptz,
  completion_reference text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (hotel_id, id),

  foreign key (hotel_id, booking_id)
    references public.bookings(hotel_id, id)
    on delete restrict,

  foreign key (hotel_id, payment_id)
    references public.payments(hotel_id, id)
    on delete restrict
);

-- 2. IMMUTABLE PAYMENT EVENTS
-- Original payments remain unchanged.
-- Refunds, reversals and corrections are recorded
-- as separate financial events.

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null,
  payment_id uuid not null,

  event_type text not null
    check (event_type in (
      'payment_recorded',
      'payment_verified',
      'refund',
      'reversal',
      'correction',
      'adjustment'
    )),

  amount numeric(12,2),
  reference text,
  details jsonb,

  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),

  foreign key (hotel_id, payment_id)
    references public.payments(hotel_id, id)
    on delete restrict
);

-- 3. CASH SHIFT RECONCILIATION
create table public.cash_reconciliations (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null references public.hotels(id) on delete restrict,
  staff_id uuid not null references auth.users(id),

  shift_started_at timestamptz not null,
  shift_ended_at timestamptz,

  opening_float numeric(12,2) not null default 0
    check (opening_float >= 0),

  expected_cash numeric(12,2) not null default 0,
  declared_cash numeric(12,2)
    check (declared_cash is null or declared_cash >= 0),

  variance numeric(12,2),

  status text not null default 'open'
    check (status in (
      'open',
      'submitted',
      'reconciled',
      'discrepancy'
    )),

  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  staff_notes text,
  manager_notes text,

  created_at timestamptz not null default now(),

  unique (hotel_id, id),

  check (
    shift_ended_at is null
    or shift_ended_at >= shift_started_at
  )
);

-- 4. FINANCIAL INDEXES
create index financial_requests_hotel_status_idx
on public.financial_action_requests(hotel_id, status);

create index financial_requests_booking_idx
on public.financial_action_requests(hotel_id, booking_id);

create index payment_events_payment_idx
on public.payment_events(hotel_id, payment_id, created_at desc);

create index cash_reconciliations_staff_idx
on public.cash_reconciliations(hotel_id, staff_id, shift_started_at desc);

create index cash_reconciliations_status_idx
on public.cash_reconciliations(hotel_id, status);

-- 5. UPDATED_AT TRIGGER
create trigger financial_requests_updated_at
before update on public.financial_action_requests
for each row
execute function public.set_updated_at();

-- 6. PROTECT ORIGINAL PAYMENTS
create or replace function public.prevent_payment_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception
    'Original payment records cannot be modified or deleted. Submit a financial action request.';
end;
$$;

create trigger protect_payment_records
before update or delete on public.payments
for each row
execute function public.prevent_payment_modification();

-- 7. PROTECT PAYMENT EVENTS
create trigger protect_payment_event_history
before update or delete on public.payment_events
for each row
execute function public.prevent_audit_modification();

-- 8. ENABLE RLS
alter table public.financial_action_requests enable row level security;
alter table public.payment_events enable row level security;
alter table public.cash_reconciliations enable row level security;

-- 9. FINANCIAL REQUEST VISIBILITY
create policy "Managers and owners view financial requests"
on public.financial_action_requests
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

create policy "Staff view their own financial requests"
on public.financial_action_requests
for select
to authenticated
using (
  requested_by = (select auth.uid())
  and public.is_hotel_member(hotel_id)
);

-- 10. PAYMENT EVENT VISIBILITY
create policy "Managers and owners view payment events"
on public.payment_events
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

create policy "Staff view events they recorded"
on public.payment_events
for select
to authenticated
using (
  created_by = (select auth.uid())
  and public.is_hotel_member(hotel_id)
);

-- 11. CASH RECONCILIATION VISIBILITY
create policy "Managers and owners view all cash reconciliations"
on public.cash_reconciliations
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

create policy "Staff view their own cash reconciliations"
on public.cash_reconciliations
for select
to authenticated
using (
  staff_id = (select auth.uid())
  and public.is_hotel_member(hotel_id)
);

-- 12. CLIENT ACCESS
-- No direct browser-side financial writes.
-- Secure backend operations will handle all
-- payment recording, approvals and reconciliation.

grant select on
  public.financial_action_requests,
  public.payment_events,
  public.cash_reconciliations
to authenticated;

revoke insert, update, delete, truncate on
  public.financial_action_requests,
  public.payment_events,
  public.cash_reconciliations
from anon, authenticated;

-- =====================================================
-- END OF MIGRATION 005
-- =====================================================
