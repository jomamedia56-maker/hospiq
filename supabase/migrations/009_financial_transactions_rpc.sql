
-- =====================================================
-- HOSPIQ FINANCIAL TRANSACTIONS AND APPROVAL RPC
-- Migration: 009
-- Developed by JOMA'S MEDIA
-- =====================================================


-- 1. CONTROLLED PAYMENT RECORD MODIFICATION
--
-- Payments remain immutable to ordinary database users.
-- The authorized verification RPC may update verification
-- metadata through a transaction-local permission flag.

create or replace function public.prevent_payment_record_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin

  if tg_op = 'UPDATE'
     and current_setting(
       'app.hospiq_payment_rpc',
       true
     ) = 'on' then

    if new.id is distinct from old.id
       or new.hotel_id is distinct from old.hotel_id
       or new.booking_id is distinct from old.booking_id
       or new.transaction_reference is distinct from old.transaction_reference
       or new.amount is distinct from old.amount
       or new.payment_method is distinct from old.payment_method
       or new.payment_status is distinct from old.payment_status
       or new.recorded_by is distinct from old.recorded_by
       or new.payment_notes is distinct from old.payment_notes
       or new.created_at is distinct from old.created_at then
      raise exception 'Payment transaction details cannot be changed.';
    end if;

    if old.verification_status not in ('pending', 'unverified')
       or new.verification_status <> 'verified'
       or new.verified_by is null
       or new.verified_at is null then
      raise exception 'Invalid payment verification update.';
    end if;

    return new;
  end if;

  raise exception
    'Payment records cannot be directly modified or deleted. Use an authorized financial operation.';
end;
$$;


-- 2. RECORD A HOTEL PAYMENT

create or replace function public.record_hotel_payment(
  p_hotel_id uuid,
  p_booking_id uuid,
  p_transaction_reference text,
  p_amount numeric,
  p_payment_method text,
  p_payment_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
  v_verification_status text;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to record payments.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_transaction_reference is null
     or char_length(trim(p_transaction_reference)) not between 1 and 100 then
    raise exception 'A valid transaction reference is required.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  if p_payment_method not in (
    'cash',
    'bank_transfer',
    'pos',
    'online'
  ) then
    raise exception 'Invalid payment method.';
  end if;

  if p_payment_notes is not null
     and char_length(p_payment_notes) > 1000 then
    raise exception 'Payment notes are too long.';
  end if;

  if not exists (
    select 1
    from public.bookings b
    where b.id = p_booking_id
      and b.hotel_id = p_hotel_id
      and b.status in ('reserved', 'checked_in')
  ) then
    raise exception 'An active booking in this hotel is required.';
  end if;

  -- Cash and POS payments do not require external
  -- transfer verification in this workflow.
  -- Bank transfers and online payments remain pending.

  v_verification_status :=
    case
      when p_payment_method in ('cash', 'pos')
        then 'not_required'
      else 'pending'
    end;

  insert into public.payments (
    hotel_id,
    booking_id,
    transaction_reference,
    amount,
    payment_method,
    verification_status,
    payment_status,
    recorded_by,
    payment_notes
  )
  values (
    p_hotel_id,
    p_booking_id,
    trim(p_transaction_reference),
    round(p_amount, 2),
    p_payment_method,
    v_verification_status,
    'recorded',
    auth.uid(),
    nullif(trim(p_payment_notes), '')
  )
  returning id into v_payment_id;

  insert into public.payment_events (
    hotel_id,
    booking_id,
    payment_id,
    event_type,
    amount,
    reference,
    details,
    created_by
  )
  values (
    p_hotel_id,
    p_booking_id,
    v_payment_id,
    'payment_recorded',
    round(p_amount, 2),
    trim(p_transaction_reference),
    jsonb_build_object(
      'payment_method', p_payment_method,
      'verification_status', v_verification_status
    ),
    auth.uid()
  );

  return v_payment_id;
end;
$$;


-- 3. VERIFY A RECORDED PAYMENT
--
-- Only hotel owners and managers can verify payments.
-- This does not replace external payment-provider
-- verification or proof of actual bank credit.

create or replace function public.verify_hotel_payment(
  p_hotel_id uuid,
  p_payment_id uuid,
  p_verification_reference text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id uuid;
  v_amount numeric(12,2);
  v_reference text;
  v_status text;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only hotel owners and managers can verify payments.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  select
    p.booking_id,
    p.amount,
    p.transaction_reference,
    p.verification_status
  into
    v_booking_id,
    v_amount,
    v_reference,
    v_status
  from public.payments p
  where p.id = p_payment_id
    and p.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Payment not found.';
  end if;

  if v_status not in ('pending', 'unverified') then
    raise exception 'This payment cannot be verified.';
  end if;

  if p_verification_reference is not null
     and char_length(trim(p_verification_reference)) > 150 then
    raise exception 'Verification reference is too long.';
  end if;

  perform pg_catalog.set_config(
    'app.hospiq_payment_rpc',
    'on',
    true
  );

  update public.payments
  set
    verification_status = 'verified',
    verified_by = auth.uid(),
    verified_at = now()
  where id = p_payment_id
    and hotel_id = p_hotel_id;

  perform pg_catalog.set_config(
    'app.hospiq_payment_rpc',
    'off',
    true
  );

  insert into public.payment_events (
    hotel_id,
    booking_id,
    payment_id,
    event_type,
    amount,
    reference,
    details,
    created_by
  )
  values (
    p_hotel_id,
    v_booking_id,
    p_payment_id,
    'payment_verified',
    v_amount,
    coalesce(
      nullif(trim(p_verification_reference), ''),
      v_reference
    ),
    jsonb_build_object(
      'verified_by', auth.uid()
    ),
    auth.uid()
  );

  return true;
end;
$$;


-- 4. REQUEST A FINANCIAL ACTION

create or replace function public.request_financial_action(
  p_hotel_id uuid,
  p_booking_id uuid,
  p_request_type text,
  p_requested_amount numeric,
  p_reason text,
  p_payment_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to request financial actions.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_request_type not in (
    'refund',
    'reversal',
    'payment_correction',
    'discount',
    'unpaid_checkout'
  ) then
    raise exception 'Invalid financial request type.';
  end if;

  if p_requested_amount is null
     or p_requested_amount <= 0 then
    raise exception 'Requested amount must be greater than zero.';
  end if;

  if p_reason is null
     or char_length(trim(p_reason)) not between 5 and 1000 then
    raise exception 'A valid reason is required.';
  end if;

  if not exists (
    select 1
    from public.bookings b
    where b.id = p_booking_id
      and b.hotel_id = p_hotel_id
  ) then
    raise exception 'Booking not found.';
  end if;

  if p_request_type in ('refund', 'reversal')
     and p_payment_id is null then
    raise exception 'A payment must be specified for refunds and reversals.';
  end if;

  if p_payment_id is not null
     and not exists (
       select 1
       from public.payments p
       where p.id = p_payment_id
         and p.hotel_id = p_hotel_id
         and p.booking_id = p_booking_id
     ) then
    raise exception 'Payment does not belong to this booking.';
  end if;

  insert into public.financial_action_requests (
    hotel_id,
    booking_id,
    payment_id,
    request_type,
    requested_amount,
    reason,
    requested_by
  )
  values (
    p_hotel_id,
    p_booking_id,
    p_payment_id,
    p_request_type,
    round(p_requested_amount, 2),
    trim(p_reason),
    auth.uid()
  )
  returning id into v_request_id;

  return v_request_id;
end;
$$;


-- 5. APPROVE OR REJECT A FINANCIAL REQUEST
--
-- Only owners and managers can review requests.
-- The requester cannot approve their own request.

create or replace function public.review_financial_action(
  p_hotel_id uuid,
  p_request_id uuid,
  p_decision text,
  p_review_notes text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requester uuid;
  v_status text;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only hotel owners and managers can review financial requests.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  if p_review_notes is not null
     and char_length(p_review_notes) > 1000 then
    raise exception 'Review notes are too long.';
  end if;

  select requested_by, status
  into v_requester, v_status
  from public.financial_action_requests
  where id = p_request_id
    and hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Financial request not found.';
  end if;

  if v_status <> 'pending' then
    raise exception 'Only pending requests can be reviewed.';
  end if;

  if v_requester = auth.uid() then
    raise exception 'You cannot review your own financial request.';
  end if;

  update public.financial_action_requests
  set
    status = p_decision,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_notes = nullif(trim(p_review_notes), '')
  where id = p_request_id
    and hotel_id = p_hotel_id;

  return true;
end;
$$;


-- 6. COMPLETE AN APPROVED FINANCIAL ACTION
--
-- Refunds and reversals are recorded as immutable
-- financial events. No payment record is deleted.
--
-- The supplied completion reference must identify
-- the real-world execution evidence.

create or replace function public.complete_financial_action(
  p_hotel_id uuid,
  p_request_id uuid,
  p_completion_reference text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.financial_action_requests%rowtype;
  v_payment_amount numeric(12,2);
  v_payment_status text;
  v_verification_status text;
  v_already_refunded numeric(14,2);
  v_event_type text;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only hotel owners and managers can complete financial actions.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_completion_reference is null
     or char_length(trim(p_completion_reference)) not between 1 and 150 then
    raise exception 'A valid completion reference is required.';
  end if;

  select *
  into v_request
  from public.financial_action_requests
  where id = p_request_id
    and hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Financial request not found.';
  end if;

  if v_request.status <> 'approved' then
    raise exception 'Only approved financial requests can be completed.';
  end if;

  if v_request.request_type in ('refund', 'reversal') then

    select
      amount,
      payment_status,
      verification_status
    into
      v_payment_amount,
      v_payment_status,
      v_verification_status
    from public.payments
    where id = v_request.payment_id
      and hotel_id = p_hotel_id
      and booking_id = v_request.booking_id
    for update;

    if not found then
      raise exception 'Original payment not found.';
    end if;

    if v_payment_status <> 'recorded'
       or v_verification_status not in ('verified', 'not_required') then
      raise exception 'Only valid, recorded payments can be refunded or reversed.';
    end if;

    select coalesce(sum(amount), 0)
    into v_already_refunded
    from public.payment_events
    where payment_id = v_request.payment_id
      and event_type in ('refund', 'reversal');

    if v_request.requested_amount >
       v_payment_amount - v_already_refunded then
      raise exception 'Requested amount exceeds the remaining refundable balance.';
    end if;

  end if;

  v_event_type :=
    case v_request.request_type
      when 'refund' then 'refund'
      when 'reversal' then 'reversal'
      when 'payment_correction' then 'correction'
      else 'adjustment'
    end;

  insert into public.payment_events (
    hotel_id,
    booking_id,
    payment_id,
    financial_action_request_id,
    event_type,
    amount,
    reference,
    details,
    created_by
  )
  values (
    p_hotel_id,
    v_request.booking_id,
    v_request.payment_id,
    v_request.id,
    v_event_type,
    v_request.requested_amount,
    trim(p_completion_reference),
    jsonb_build_object(
      'request_type', v_request.request_type,
      'reason', v_request.reason,
      'completed_by', auth.uid()
    ),
    auth.uid()
  );

  update public.financial_action_requests
  set
    status = 'completed',
    completed_at = now(),
    completion_reference = trim(p_completion_reference)
  where id = v_request.id
    and hotel_id = p_hotel_id;

  return true;
end;
$$;


-- 7. OPEN A CASH SHIFT

create or replace function public.open_cash_reconciliation(
  p_hotel_id uuid,
  p_opening_float numeric default 0,
  p_staff_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift_id uuid;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to open a cash shift.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_opening_float is null or p_opening_float < 0 then
    raise exception 'Opening float cannot be negative.';
  end if;

  if p_staff_notes is not null
     and char_length(p_staff_notes) > 1000 then
    raise exception 'Staff notes are too long.';
  end if;

  insert into public.cash_reconciliations (
    hotel_id,
    staff_id,
    opening_float,
    staff_notes
  )
  values (
    p_hotel_id,
    auth.uid(),
    round(p_opening_float, 2),
    nullif(trim(p_staff_notes), '')
  )
  returning id into v_shift_id;

  return v_shift_id;
end;
$$;


-- 8. SUBMIT CASH RECONCILIATION
--
-- Expected cash is calculated from recorded cash
-- payment events, refunds and reversals.
-- It is never accepted from the frontend.

create or replace function public.submit_cash_reconciliation(
  p_hotel_id uuid,
  p_shift_id uuid,
  p_declared_cash numeric,
  p_staff_notes text default null
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.cash_reconciliations%rowtype;
  v_expected_cash numeric(14,2);
  v_variance numeric(14,2);
  v_end_time timestamptz;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if p_declared_cash is null or p_declared_cash < 0 then
    raise exception 'Declared cash cannot be negative.';
  end if;

  select *
  into v_shift
  from public.cash_reconciliations
  where id = p_shift_id
    and hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Cash shift not found.';
  end if;

  if v_shift.staff_id <> auth.uid()
     and not public.has_hotel_role(
       p_hotel_id,
       array['owner', 'manager']::text[]
     ) then
    raise exception 'You are not authorized to submit this cash shift.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if v_shift.status <> 'open' then
    raise exception 'Only open cash shifts can be submitted.';
  end if;

  if p_staff_notes is not null
     and char_length(p_staff_notes) > 1000 then
    raise exception 'Staff notes are too long.';
  end if;

  v_end_time := now();

  select round(
    v_shift.opening_float
    + coalesce(
      sum(
        case
          when pe.event_type = 'payment_recorded'
            then pe.amount
          when pe.event_type in ('refund', 'reversal')
            then -pe.amount
          else 0
        end
      ),
      0
    ),
    2
  )
  into v_expected_cash
  from public.payment_events pe
  join public.payments p
    on p.id = pe.payment_id
   and p.hotel_id = pe.hotel_id
  where pe.hotel_id = p_hotel_id
    and p.payment_method = 'cash'
    and pe.created_by = v_shift.staff_id
    and pe.created_at >= v_shift.shift_started_at
    and pe.created_at <= v_end_time;

  v_variance := round(
    p_declared_cash - v_expected_cash,
    2
  );

  update public.cash_reconciliations
  set
    shift_ended_at = v_end_time,
    expected_cash = v_expected_cash,
    declared_cash = round(p_declared_cash, 2),
    variance = v_variance,
    status = 'submitted',
    staff_notes = coalesce(
      nullif(trim(p_staff_notes), ''),
      staff_notes
    )
  where id = p_shift_id
    and hotel_id = p_hotel_id;

  return v_variance;
end;
$$;


-- 9. REVIEW A SUBMITTED CASH RECONCILIATION

create or replace function public.review_cash_reconciliation(
  p_hotel_id uuid,
  p_shift_id uuid,
  p_review_notes text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_variance numeric(14,2);
  v_result text;
begin

  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only hotel owners and managers can review cash reconciliations.';
  end if;

  select status, variance
  into v_status, v_variance
  from public.cash_reconciliations
  where id = p_shift_id
    and hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Cash reconciliation not found.';
  end if;

  if v_status <> 'submitted' then
    raise exception 'Only submitted cash reconciliations can be reviewed.';
  end if;

  if p_review_notes is not null
     and char_length(p_review_notes) > 1000 then
    raise exception 'Review notes are too long.';
  end if;

  v_result :=
    case
      when v_variance = 0 then 'reconciled'
      else 'discrepancy'
    end;

  update public.cash_reconciliations
  set
    status = v_result,
    reviewer_id = auth.uid(),
    reviewed_at = now(),
    review_notes = nullif(trim(p_review_notes), '')
  where id = p_shift_id
    and hotel_id = p_hotel_id;

  return v_result;
end;
$$;


-- 10. RPC EXECUTION PERMISSIONS

revoke all on function public.record_hotel_payment(
  uuid, uuid, text, numeric, text, text
) from public, anon;

revoke all on function public.verify_hotel_payment(
  uuid, uuid, text
) from public, anon;

revoke all on function public.request_financial_action(
  uuid, uuid, text, numeric, text, uuid
) from public, anon;

revoke all on function public.review_financial_action(
  uuid, uuid, text, text
) from public, anon;

revoke all on function public.complete_financial_action(
  uuid, uuid, text
) from public, anon;

revoke all on function public.open_cash_reconciliation(
  uuid, numeric, text
) from public, anon;

revoke all on function public.submit_cash_reconciliation(
  uuid, uuid, numeric, text
) from public, anon;

revoke all on function public.review_cash_reconciliation(
  uuid, uuid, text
) from public, anon;


grant execute on function public.record_hotel_payment(
  uuid, uuid, text, numeric, text, text
) to authenticated;

grant execute on function public.verify_hotel_payment(
  uuid, uuid, text
) to authenticated;

grant execute on function public.request_financial_action(
  uuid, uuid, text, numeric, text, uuid
) to authenticated;

grant execute on function public.review_financial_action(
  uuid, uuid, text, text
) to authenticated;

grant execute on function public.complete_financial_action(
  uuid, uuid, text
) to authenticated;

grant execute on function public.open_cash_reconciliation(
  uuid, numeric, text
) to authenticated;

grant execute on function public.submit_cash_reconciliation(
  uuid, uuid, numeric, text
) to authenticated;

grant execute on function public.review_cash_reconciliation(
  uuid, uuid, text
) to authenticated;


-- =====================================================
-- END OF MIGRATION 009
-- =====================================================
