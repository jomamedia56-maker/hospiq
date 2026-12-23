
-- =====================================================
-- HOSPIQ FINANCIAL CONTROLS AND TRANSACTION INTEGRITY
-- Migration: 005
-- Developed by JOMA'S MEDIA
-- =====================================================


-- 1. FINANCIAL ACTION REQUESTS

create table public.financial_action_requests (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  booking_id uuid not null,
  payment_id uuid,

  request_type text not null
    check (
      request_type in (
        'refund',
        'reversal',
        'payment_correction',
        'discount',
        'unpaid_checkout'
      )
    ),

  requested_amount numeric(14,2) not null
    check (requested_amount > 0),

  reason text not null
    check (char_length(trim(reason)) between 5 and 1000),

  status text not null default 'pending'
    check (
      status in (
        'pending',
        'approved',
        'rejected',
        'completed'
      )
    ),

  requested_by uuid not null
    references auth.users(id) on delete restrict,

  reviewed_by uuid
    references auth.users(id) on delete restrict,

  reviewed_at timestamptz,
  review_notes text,

  completed_at timestamptz,
  completion_reference text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Required for tenant-safe composite foreign keys.
  constraint financial_requests_hotel_id_id_unique
    unique (hotel_id, id),

  constraint financial_request_booking_same_hotel_fk
    foreign key (hotel_id, booking_id)
    references public.bookings(hotel_id, id)
    on delete restrict,

  constraint financial_request_payment_same_hotel_fk
    foreign key (hotel_id, payment_id)
    references public.payments(hotel_id, id)
    on delete restrict,

  constraint financial_request_review_consistency
    check (
      (
        status = 'pending'
        and reviewed_by is null
        and reviewed_at is null
      )
      or
      (
        status in ('approved', 'rejected', 'completed')
        and reviewed_by is not null
        and reviewed_at is not null
      )
    ),

  constraint financial_request_completion_consistency
    check (
      (
        status = 'completed'
        and completed_at is not null
        and completion_reference is not null
        and char_length(trim(completion_reference)) > 0
      )
      or
      (
        status <> 'completed'
        and completed_at is null
        and completion_reference is null
      )
    )
);


-- 2. FINANCIAL REQUEST INDEXES

create index financial_requests_hotel_status_idx
on public.financial_action_requests (
  hotel_id,
  status,
  created_at desc
);

create index financial_requests_booking_idx
on public.financial_action_requests (
  hotel_id,
  booking_id
);

create index financial_requests_requester_idx
on public.financial_action_requests (
  requested_by,
  created_at desc
);

create unique index one_pending_financial_request_per_type_idx
on public.financial_action_requests (
  hotel_id,
  booking_id,
  request_type
)
where status = 'pending';


-- 3. PAYMENT EVENTS
--
-- Financial history is append-only.
-- Corrections, refunds and reversals must be recorded
-- as new events instead of editing old events.

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  booking_id uuid not null,
  payment_id uuid,

  financial_action_request_id uuid,

  event_type text not null
    check (
      event_type in (
        'payment_recorded',
        'payment_verified',
        'refund',
        'reversal',
        'correction',
        'adjustment'
      )
    ),

  amount numeric(14,2) not null
    check (amount > 0),

  reference text,

  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),

  created_by uuid not null
    references auth.users(id) on delete restrict,

  created_at timestamptz not null default now(),

  constraint payment_event_booking_same_hotel_fk
    foreign key (hotel_id, booking_id)
    references public.bookings(hotel_id, id)
    on delete restrict,

  constraint payment_event_payment_same_hotel_fk
    foreign key (hotel_id, payment_id)
    references public.payments(hotel_id, id)
    on delete restrict,

  constraint payment_event_request_same_hotel_fk
    foreign key (hotel_id, financial_action_request_id)
    references public.financial_action_requests(hotel_id, id)
    on delete restrict
);


-- 4. PAYMENT EVENT INDEXES

create index payment_events_hotel_booking_idx
on public.payment_events (
  hotel_id,
  booking_id,
  created_at desc
);

create index payment_events_payment_idx
on public.payment_events (hotel_id, payment_id)
where payment_id is not null;

create index payment_events_request_idx
on public.payment_events (financial_action_request_id)
where financial_action_request_id is not null;


-- 5. CASH RECONCILIATIONS

create table public.cash_reconciliations (
  id uuid primary key default gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  staff_id uuid not null
    references auth.users(id) on delete restrict,

  shift_started_at timestamptz not null default now(),
  shift_ended_at timestamptz,

  opening_float numeric(14,2) not null default 0
    check (opening_float >= 0),

  expected_cash numeric(14,2)
    check (expected_cash >= 0),

  declared_cash numeric(14,2)
    check (declared_cash >= 0),

  variance numeric(14,2),

  status text not null default 'open'
    check (
      status in (
        'open',
        'submitted',
        'reconciled',
        'discrepancy'
      )
    ),

  staff_notes text,

  reviewer_id uuid
    references auth.users(id) on delete restrict,

  reviewed_at timestamptz,
  review_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint cash_reconciliation_shift_dates
    check (
      shift_ended_at is null
      or shift_ended_at > shift_started_at
    ),

  constraint cash_reconciliation_status_consistency
    check (
      (
        status = 'open'
        and shift_ended_at is null
        and declared_cash is null
        and expected_cash is null
        and variance is null
      )
      or
      (
        status in ('submitted', 'reconciled', 'discrepancy')
        and shift_ended_at is not null
        and declared_cash is not null
        and expected_cash is not null
        and variance is not null
      )
    ),

  constraint cash_reconciliation_variance_consistency
    check (
      variance is null
      or variance = declared_cash - expected_cash
    ),

  constraint cash_reconciliation_review_consistency
    check (
      (
        status in ('open', 'submitted')
        and reviewer_id is null
        and reviewed_at is null
      )
      or
      (
        status in ('reconciled', 'discrepancy')
        and reviewer_id is not null
        and reviewed_at is not null
      )
    )
);


-- 6. CASH RECONCILIATION INDEXES

create index cash_reconciliations_hotel_status_idx
on public.cash_reconciliations (
  hotel_id,
  status,
  created_at desc
);

create index cash_reconciliations_staff_idx
on public.cash_reconciliations (
  hotel_id,
  staff_id,
  created_at desc
);

create unique index one_open_cash_shift_per_staff_idx
on public.cash_reconciliations (hotel_id, staff_id)
where status = 'open';


-- 7. UPDATED_AT TRIGGERS

drop trigger if exists financial_requests_updated_at
on public.financial_action_requests;

create trigger financial_requests_updated_at
before update on public.financial_action_requests
for each row
execute function public.set_updated_at();


drop trigger if exists cash_reconciliations_updated_at
on public.cash_reconciliations;

create trigger cash_reconciliations_updated_at
before update on public.cash_reconciliations
for each row
execute function public.set_updated_at();


-- 8. PROTECT FINANCIAL EVENT HISTORY

create or replace function public.prevent_financial_event_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception
    'Financial event records are immutable. Create a new correcting event instead.';
end;
$$;

drop trigger if exists prevent_payment_event_modification
on public.payment_events;

create trigger prevent_payment_event_modification
before update or delete on public.payment_events
for each row
execute function public.prevent_financial_event_modification();


-- 9. PROTECT PAYMENT RECORDS FROM DIRECT EDITS

create or replace function public.prevent_payment_record_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception
    'Payment records cannot be directly modified or deleted. Use an authorized financial operation.';
end;
$$;

drop trigger if exists prevent_payment_modification
on public.payments;

create trigger prevent_payment_modification
before update or delete on public.payments
for each row
execute function public.prevent_payment_record_modification();


-- 10. FINANCIAL ACTION REQUEST STATE PROTECTION
--
-- Allowed transitions:
-- pending -> approved
-- pending -> rejected
-- approved -> completed
--
-- Rejected and completed requests are terminal.

create or replace function public.validate_financial_request_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin

  -- Original request details are immutable.
  if new.hotel_id is distinct from old.hotel_id
     or new.booking_id is distinct from old.booking_id
     or new.payment_id is distinct from old.payment_id
     or new.request_type is distinct from old.request_type
     or new.requested_amount is distinct from old.requested_amount
     or new.reason is distinct from old.reason
     or new.requested_by is distinct from old.requested_by
     or new.created_at is distinct from old.created_at then

    raise exception
      'Original financial request details cannot be changed.';
  end if;


  -- Pending request review.
  if old.status = 'pending' then

    if new.status = 'pending' then

      if new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at
         or new.review_notes is distinct from old.review_notes
         or new.completed_at is distinct from old.completed_at
         or new.completion_reference is distinct from old.completion_reference then

        raise exception
          'Pending financial requests cannot have review or completion metadata.';
      end if;

    elsif new.status in ('approved', 'rejected') then

      if new.reviewed_by is null
         or new.reviewed_at is null then

        raise exception
          'A reviewer and review timestamp are required.';
      end if;

      if new.reviewed_by = old.requested_by then
        raise exception
          'A financial request cannot be reviewed by its requester.';
      end if;

      if new.completed_at is not null
         or new.completion_reference is not null then

        raise exception
          'A request cannot be completed during the review step.';
      end if;

    else

      raise exception
        'Invalid financial request status transition.';

    end if;


  -- Approved requests can only become completed.
  elsif old.status = 'approved' then

    if new.status <> 'completed' then
      raise exception
        'Approved requests can only transition to completed.';
    end if;

    if new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_notes is distinct from old.review_notes then

      raise exception
        'Review information cannot be changed during completion.';
    end if;

    if new.completed_at is null
       or new.completion_reference is null
       or char_length(trim(new.completion_reference)) = 0 then

      raise exception
        'Completion timestamp and reference are required.';
    end if;


  -- Rejected and completed requests are terminal.
  elsif old.status in ('rejected', 'completed') then

    raise exception
      'Rejected or completed financial requests cannot be modified.';

  else

    raise exception
      'Unknown financial request state.';

  end if;

  return new;
end;
$$;


drop trigger if exists financial_request_transition_guard
on public.financial_action_requests;

create trigger financial_request_transition_guard
before update on public.financial_action_requests
for each row
execute function public.validate_financial_request_transition();


-- 11. ENABLE ROW LEVEL SECURITY

alter table public.financial_action_requests
enable row level security;

alter table public.payment_events
enable row level security;

alter table public.cash_reconciliations
enable row level security;


-- 12. FINANCIAL REQUEST READ POLICIES

drop policy if exists financial_requests_management_read
on public.financial_action_requests;

create policy financial_requests_management_read
on public.financial_action_requests
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

drop policy if exists financial_requests_staff_read
on public.financial_action_requests;

create policy financial_requests_staff_read
on public.financial_action_requests
for select
to authenticated
using (
  requested_by = (select auth.uid())
  and public.is_hotel_member(hotel_id)
);


-- 13. PAYMENT EVENT READ POLICIES

drop policy if exists payment_events_management_read
on public.payment_events;

create policy payment_events_management_read
on public.payment_events
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

drop policy if exists payment_events_staff_read
on public.payment_events;

create policy payment_events_staff_read
on public.payment_events
for select
to authenticated
using (
  created_by = (select auth.uid())
  and public.is_hotel_member(hotel_id)
);


-- 14. CASH RECONCILIATION READ POLICIES

drop policy if exists cash_reconciliation_management_read
on public.cash_reconciliations;

create policy cash_reconciliation_management_read
on public.cash_reconciliations
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

drop policy if exists cash_reconciliation_staff_read
on public.cash_reconciliations;

create policy cash_reconciliation_staff_read
on public.cash_reconciliations
for select
to authenticated
using (
  staff_id = (select auth.uid())
  and public.is_hotel_member(hotel_id)
);


-- 15. RESTRICT DIRECT FINANCIAL WRITES

revoke all on public.financial_action_requests
from anon, authenticated;

revoke all on public.payment_events
from anon, authenticated;

revoke all on public.cash_reconciliations
from anon, authenticated;

grant select on public.financial_action_requests
to authenticated;

grant select on public.payment_events
to authenticated;

grant select on public.cash_reconciliations
to authenticated;


-- =====================================================
-- END OF MIGRATION 005
-- DEVELOPED BY JOMA'S MEDIA
-- =====================================================
