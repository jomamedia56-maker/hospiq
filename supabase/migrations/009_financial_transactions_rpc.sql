
-- =====================================================
-- HOSPIQ FINANCIAL TRANSACTIONS RPC
-- Migration: 009
-- Developed by JOMA'S MEDIA
-- =====================================================

-- Run after migrations 001 through 008.
-- All financial operations must use authorized RPCs.
-- Direct financial table writes remain restricted.


-- =====================================================
-- 1. RESTORE STRICT FINANCIAL REQUEST PROTECTION
-- =====================================================

create or replace function public.validate_financial_request_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.hotel_id is distinct from old.hotel_id
     or new.booking_id is distinct from old.booking_id
     or new.payment_id is distinct from old.payment_id
     or new.request_type is distinct from old.request_type
     or new.requested_amount is distinct from old.requested_amount
     or new.reason is distinct from old.reason
     or new.requested_by is distinct from old.requested_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Original financial request details cannot be changed.';
  end if;

  if old.status = 'pending' then
    if new.status = 'pending' then
      if new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at
         or new.review_notes is distinct from old.review_notes
         or new.completed_at is distinct from old.completed_at
         or new.completion_reference is distinct from old.completion_reference then
        raise exception 'Pending requests cannot contain review or completion metadata.';
      end if;

    elsif new.status in ('approved', 'rejected') then
      if new.reviewed_by is null
         or new.reviewed_at is null then
        raise exception 'Reviewer and review timestamp are required.';
      end if;

      if new.reviewed_by = old.requested_by then
        raise exception 'A requester cannot review their own financial request.';
      end if;

      if new.completed_at is not null
         or new.completion_reference is not null then
        raise exception 'A request cannot be completed during review.';
      end if;

    else
      raise exception 'Invalid financial request transition.';
    end if;

  elsif old.status = 'approved' then
    if new.status <> 'completed' then
      raise exception 'Approved requests can only become completed.';
    end if;

    if new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_notes is distinct from old.review_notes then
      raise exception 'Approval details cannot be changed during completion.';
    end if;

    if new.completed_at is null
       or new.completion_reference is null
       or char_length(trim(new.completion_reference)) = 0 then
      raise exception 'Completion timestamp and reference are required.';
    end if;

  elsif old.status in ('rejected', 'completed') then
    raise exception 'Rejected or completed financial requests are immutable.';

  else
    raise exception 'Unknown financial request state.';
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


-- =====================================================
-- 2. CONTROLLED PAYMENT MODIFICATION
-- =====================================================

create or replace function public.prevent_payment_record_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('app.hospiq_payment_rpc', true) is distinct from 'on' then
    raise exception 'Payments can only be modified through an authorized financial RPC.';
  end if;

  if tg_op = 'DELETE' then
    raise exception 'Payment records cannot be deleted.';
  end if;

  if new.id is distinct from old.id
     or new.hotel_id is distinct from old.hotel_id
     or new.booking_id is distinct from old.booking_id
     or new.transaction_reference is distinct from old.transaction_reference
     or new.amount is distinct from old.amount
     or new.payment_method is distinct from old.payment_method
     or new.recorded_by is distinct from old.recorded_by
     or new.payment_notes is distinct from old.payment_notes
     or new.created_at is distinct from old.created_at then
    raise exception 'Original payment details are immutable.';
  end if;

  if new.verification_status is distinct from old.verification_status then
    if old.verification_status not in ('pending', 'unverified')
       or new.verification_status <> 'verified'
       or new.verified_by is null
       or new.verified_at is null
       or new.verified_by = old.recorded_by then
      raise exception 'Invalid payment verification transition.';
    end if;
  elsif new.verified_by is distinct from old.verified_by
     or new.verified_at is distinct from old.verified_at then
    raise exception 'Verification metadata cannot be changed independently.';
  end if;

  if new.payment_status is distinct from old.payment_status then
    if old.payment_status <> 'recorded'
       or new.payment_status <> 'reversed'
       or new.verification_status is distinct from old.verification_status then
      raise exception 'Invalid payment status transition.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_payment_modification
on public.payments;

create trigger prevent_payment_modification
before update or delete on public.payments
for each row
execute function public.prevent_payment_record_modification();


-- =====================================================
-- 3. BOOKING BALANCE CALCULATION
-- =====================================================

create or replace function public.get_hotel_booking_balance(
  p_hotel_id uuid,
  p_booking_id uuid
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total numeric(14,2);
  v_discount numeric(14,2);
  v_paid numeric(14,2);
  v_returns numeric(14,2);
begin
  select b.total_amount, b.discount_amount
  into v_total, v_discount
  from public.bookings b
  where b.hotel_id = p_hotel_id
    and b.id = p_booking_id;

  if not found then
    raise exception 'Booking not found.';
  end if;

  select coalesce(sum(p.amount), 0)
  into v_paid
  from public.payments p
  where p.hotel_id = p_hotel_id
    and p.booking_id = p_booking_id
    and p.verification_status in ('verified', 'not_required');

  select coalesce(sum(e.amount), 0)
  into v_returns
  from public.payment_events e
  where e.hotel_id = p_hotel_id
    and e.booking_id = p_booking_id
    and e.event_type in ('refund', 'reversal');

  return greatest(
    0,
    round(v_total - v_discount - v_paid + v_returns, 2)
  );
end;
$$;


-- =====================================================
-- 4. RECORD PAYMENT
-- =====================================================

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
  v_booking_status text;
  v_verification_status text;
  v_reference text;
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

  v_reference := nullif(trim(p_transaction_reference), '');

  if v_reference is null
     or char_length(v_reference) > 150 then
    raise exception 'A valid transaction reference is required.';
  end if;

  if p_amount is null
     or p_amount <= 0
     or p_amount > 9999999999.99 then
    raise exception 'Invalid payment amount.';
  end if;

  if p_payment_method is null
     or p_payment_method not in ('cash', 'bank_transfer', 'pos', 'online') then
    raise exception 'Invalid payment method.';
  end if;

  if p_payment_notes is not null
     and char_length(p_payment_notes) > 1000 then
    raise exception 'Payment notes are too long.';
  end if;

  select b.status
  into v_booking_status
  from public.bookings b
  where b.id = p_booking_id
    and b.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking_status not in ('reserved', 'checked_in') then
    raise exception 'Payments can only be recorded for active bookings.';
  end if;

  if p_payment_method in ('cash', 'pos') then
    v_verification_status := 'not_required';
  else
    v_verification_status := 'pending';
  end if;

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
    v_reference,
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
    v_reference,
    jsonb_build_object(
      'payment_method', p_payment_method,
      'verification_status', v_verification_status
    ),
    auth.uid()
  );

  return v_payment_id;
end;
$$;


-- =====================================================
-- 5. VERIFY PAYMENT
-- =====================================================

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
  v_payment public.payments%rowtype;
  v_reference text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only owners and managers can verify payments.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  v_reference := nullif(trim(p_verification_reference), '');

  if v_reference is not null and char_length(v_reference) > 150 then
    raise exception 'Verification reference is too long.';
  end if;

  select *
  into v_payment
  from public.payments p
  where p.id = p_payment_id
    and p.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Payment not found.';
  end if;

  if v_payment.verification_status not in ('pending', 'unverified') then
    raise exception 'This payment is not awaiting verification.';
  end if;

  if v_payment.recorded_by = auth.uid() then
    raise exception 'You cannot verify a payment you recorded.';
  end if;

  perform set_config('app.hospiq_payment_rpc', 'on', true);

  update public.payments
  set
    verification_status = 'verified',
    verified_by = auth.uid(),
    verified_at = now()
  where id = p_payment_id
    and hotel_id = p_hotel_id;

  perform set_config('app.hospiq_payment_rpc', 'off', true);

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
    v_payment.booking_id,
    p_payment_id,
    'payment_verified',
    v_payment.amount,
    v_reference,
    jsonb_build_object(
      'verification_method', 'authorized_hotel_user'
    ),
    auth.uid()
  );

  return true;
end;
$$;


-- =====================================================
-- 6. REQUEST FINANCIAL ACTION
-- =====================================================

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
  v_booking_status text;
  v_payment public.payments%rowtype;
  v_balance numeric(14,2);
  v_remaining numeric(14,2);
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

  if p_request_type is null
     or p_request_type not in (
       'refund',
       'reversal',
       'payment_correction',
       'discount',
       'unpaid_checkout'
     ) then
    raise exception 'Invalid financial request type.';
  end if;

  if p_requested_amount is null
     or p_requested_amount <= 0
     or p_requested_amount > 9999999999.99 then
    raise exception 'Invalid requested amount.';
  end if;

  if p_reason is null
     or char_length(trim(p_reason)) not between 5 and 1000 then
    raise exception 'A reason between 5 and 1000 characters is required.';
  end if;

  select b.status
  into v_booking_status
  from public.bookings b
  where b.id = p_booking_id
    and b.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if p_request_type in ('refund', 'reversal', 'payment_correction') then
    if p_payment_id is null then
      raise exception 'A payment must be selected for this request.';
    end if;

    select *
    into v_payment
    from public.payments p
    where p.id = p_payment_id
      and p.hotel_id = p_hotel_id
      and p.booking_id = p_booking_id
    for update;

    if not found then
      raise exception 'Payment not found for this booking.';
    end if;

    if p_request_type in ('refund', 'reversal') then
      if v_payment.payment_status <> 'recorded'
         or v_payment.verification_status not in ('verified', 'not_required') then
        raise exception 'Only verified or not-required recorded payments can be returned.';
      end if;

      select greatest(
        0,
        v_payment.amount - coalesce(sum(e.amount), 0)
      )
      into v_remaining
      from public.payment_events e
      where e.hotel_id = p_hotel_id
        and e.payment_id = p_payment_id
        and e.event_type in ('refund', 'reversal');

      if round(p_requested_amount, 2) > round(v_remaining, 2) then
        raise exception 'Requested amount exceeds the remaining payment balance.';
      end if;
    end if;

  elsif p_payment_id is not null then
    raise exception 'This request type must not reference an individual payment.';
  end if;

  -- DISCOUNT REQUEST VALIDATION
  if p_request_type = 'discount' then
    if v_booking_status not in ('reserved', 'checked_in') then
      raise exception 'Discounts can only be requested for active bookings.';
    end if;

    v_balance := public.get_hotel_booking_balance(
      p_hotel_id,
      p_booking_id
    );

    if v_balance <= 0
       or round(p_requested_amount, 2) > round(v_balance, 2) then
      raise exception 'Requested discount exceeds the outstanding booking balance.';
    end if;
  end if;

  if p_request_type = 'unpaid_checkout' then
    if v_booking_status <> 'checked_in' then
      raise exception 'Unpaid checkout can only be requested for checked-in bookings.';
    end if;

    v_balance := public.get_hotel_booking_balance(
      p_hotel_id,
      p_booking_id
    );

    if v_balance <= 0 then
      raise exception 'This booking has no outstanding balance.';
    end if;

    if round(p_requested_amount, 2) <> round(v_balance, 2) then
      raise exception 'Request amount must equal the current outstanding balance.';
    end if;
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


-- =====================================================
-- 7. REVIEW FINANCIAL ACTION
-- =====================================================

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
  v_request public.financial_action_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only owners and managers can review financial requests.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_decision is null
     or p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  if p_review_notes is not null
     and char_length(p_review_notes) > 1000 then
    raise exception 'Review notes are too long.';
  end if;

  select *
  into v_request
  from public.financial_action_requests r
  where r.id = p_request_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Financial request not found.';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'Only pending requests can be reviewed.';
  end if;

  if v_request.requested_by = auth.uid() then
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


-- =====================================================
-- 8. COMPLETE APPROVED FINANCIAL ACTION
-- =====================================================

create or replace function public.complete_financial_action(
  p_hotel_id uuid,
  p_request_id uuid,
  p_completion_reference text,
  p_settlement_method text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.financial_action_requests%rowtype;
  v_payment public.payments%rowtype;
  v_booking public.bookings%rowtype;
  v_room_status text;
  v_balance numeric(14,2);
  v_remaining numeric(14,2);
  v_event_type text;
  v_reference text;
  v_checkout_time timestamptz;
  v_reversal_total numeric(14,2);
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only owners and managers can complete financial actions.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  v_reference := nullif(trim(p_completion_reference), '');

  if v_reference is null or char_length(v_reference) > 150 then
    raise exception 'A valid completion reference is required.';
  end if;

  select *
  into v_request
  from public.financial_action_requests r
  where r.id = p_request_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Financial request not found.';
  end if;

  if v_request.status <> 'approved' then
    raise exception 'Only approved requests can be completed.';
  end if;

  select *
  into v_booking
  from public.bookings b
  where b.id = v_request.booking_id
    and b.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  -- REFUND OR REVERSAL
  if v_request.request_type in ('refund', 'reversal') then
    select *
    into v_payment
    from public.payments p
    where p.id = v_request.payment_id
      and p.hotel_id = p_hotel_id
      and p.booking_id = v_request.booking_id
    for update;

    if not found then
      raise exception 'Payment not found.';
    end if;

    if v_payment.payment_status <> 'recorded'
       or v_payment.verification_status not in ('verified', 'not_required') then
      raise exception 'Payment is no longer eligible for a refund or reversal.';
    end if;

    select greatest(
      0,
      v_payment.amount - coalesce(sum(e.amount), 0)
    )
    into v_remaining
    from public.payment_events e
    where e.hotel_id = p_hotel_id
      and e.payment_id = v_payment.id
      and e.event_type in ('refund', 'reversal');

    if round(v_request.requested_amount, 2) > round(v_remaining, 2) then
      raise exception 'Remaining payment balance is insufficient.';
    end if;

    if p_settlement_method is null
       or p_settlement_method not in ('cash', 'bank_transfer', 'pos', 'online') then
      raise exception 'Select the actual method used to pay this refund or reversal.';
    end if;

    if v_request.request_type = 'refund' then
      v_event_type := 'refund';
    else
      v_event_type := 'reversal';
    end if;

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
      v_payment.id,
      v_request.id,
      v_event_type,
      v_request.requested_amount,
      v_reference,
      jsonb_build_object(
        'request_type', v_request.request_type,
        'reason', v_request.reason,
        'settlement_method', p_settlement_method
      ),
      auth.uid()
    );

    -- Only a full reversal changes payment_status.
    -- Refund events are not classified as reversals.

    if v_request.request_type = 'reversal' then
      select coalesce(sum(e.amount), 0)
      into v_reversal_total
      from public.payment_events e
      where e.hotel_id = p_hotel_id
        and e.payment_id = v_payment.id
        and e.event_type = 'reversal';

      if round(v_reversal_total, 2) = round(v_payment.amount, 2) then
        perform set_config('app.hospiq_payment_rpc', 'on', true);

        update public.payments
        set payment_status = 'reversed'
        where id = v_payment.id
          and hotel_id = p_hotel_id;

        perform set_config('app.hospiq_payment_rpc', 'off', true);
      end if;
    end if;


  -- PAYMENT CORRECTION
  elsif v_request.request_type = 'payment_correction' then
    select *
    into v_payment
    from public.payments p
    where p.id = v_request.payment_id
      and p.hotel_id = p_hotel_id
      and p.booking_id = v_request.booking_id
    for update;

    if not found then
      raise exception 'Payment not found.';
    end if;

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
      v_payment.id,
      v_request.id,
      'correction',
      v_request.requested_amount,
      v_reference,
      jsonb_build_object(
        'reason', v_request.reason,
        'note', 'Correction record only. Original payment remains unchanged.'
      ),
      auth.uid()
    );


  -- APPROVED DISCOUNT
  elsif v_request.request_type = 'discount' then
    if v_booking.status not in ('reserved', 'checked_in') then
      raise exception 'Discounts can only be applied to active bookings.';
    end if;

    v_balance := public.get_hotel_booking_balance(
      p_hotel_id,
      v_booking.id
    );

    if v_balance <= 0
       or round(v_request.requested_amount, 2) > round(v_balance, 2) then
      raise exception 'Discount exceeds the current outstanding balance.';
    end if;

    if v_booking.discount_amount + v_request.requested_amount > v_booking.total_amount then
      raise exception 'Discount would exceed the booking total.';
    end if;

    update public.bookings
    set discount_amount = round(
      discount_amount + v_request.requested_amount,
      2
    )
    where id = v_booking.id
      and hotel_id = p_hotel_id;

    insert into public.payment_events (
      hotel_id,
      booking_id,
      financial_action_request_id,
      event_type,
      amount,
      reference,
      details,
      created_by
    )
    values (
      p_hotel_id,
      v_booking.id,
      v_request.id,
      'adjustment',
      v_request.requested_amount,
      v_reference,
      jsonb_build_object(
        'adjustment_type', 'approved_discount',
        'reason', v_request.reason
      ),
      auth.uid()
    );


  -- APPROVED UNPAID CHECKOUT
  elsif v_request.request_type = 'unpaid_checkout' then
    if v_booking.status <> 'checked_in' then
      raise exception 'Only checked-in bookings can use unpaid checkout approval.';
    end if;

    v_balance := public.get_hotel_booking_balance(
      p_hotel_id,
      v_booking.id
    );

    if round(v_balance, 2) <> round(v_request.requested_amount, 2) then
      raise exception 'Outstanding balance has changed since approval. A new request is required.';
    end if;

    select r.status
    into v_room_status
    from public.rooms r
    where r.id = v_booking.room_id
      and r.hotel_id = p_hotel_id
    for update;

    if not found then
      raise exception 'Booking room not found.';
    end if;

    if v_room_status <> 'occupied' then
      raise exception 'Booking room is not currently occupied.';
    end if;

    v_checkout_time := now();

    update public.bookings
    set
      status = 'checked_out',
      actual_check_out = v_checkout_time
    where id = v_booking.id
      and hotel_id = p_hotel_id;

    if exists (
      select 1
      from public.bookings b
      where b.hotel_id = p_hotel_id
        and b.room_id = v_booking.room_id
        and b.status = 'reserved'
        and b.expected_check_out > v_checkout_time
    ) then
      update public.rooms
      set status = 'reserved'
      where id = v_booking.room_id
        and hotel_id = p_hotel_id;
    else
      update public.rooms
      set status = 'cleaning'
      where id = v_booking.room_id
        and hotel_id = p_hotel_id;
    end if;

  else
    raise exception 'Unsupported financial request type.';
  end if;

  update public.financial_action_requests
  set
    status = 'completed',
    completed_at = now(),
    completion_reference = v_reference
  where id = v_request.id
    and hotel_id = p_hotel_id;

  return true;
end;
$$;


-- =====================================================
-- 9. PROTECT NORMAL CHECKOUT AGAINST UNPAID BALANCES
-- =====================================================

create or replace function public.check_out_hotel_booking(
  p_hotel_id uuid,
  p_booking_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_room_status text;
  v_balance numeric(14,2);
  v_checkout_time timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to check out guests.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  select *
  into v_booking
  from public.bookings b
  where b.id = p_booking_id
    and b.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking.status <> 'checked_in' then
    raise exception 'Only checked-in bookings can be checked out.';
  end if;

  v_balance := public.get_hotel_booking_balance(
    p_hotel_id,
    p_booking_id
  );

  if v_balance > 0 then
    raise exception 'Outstanding balance must be settled or an unpaid checkout request must be approved.';
  end if;

  select r.status
  into v_room_status
  from public.rooms r
  where r.id = v_booking.room_id
    and r.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Booking room not found.';
  end if;

  if v_room_status <> 'occupied' then
    raise exception 'Booking room is not currently occupied.';
  end if;

  v_checkout_time := now();

  update public.bookings
  set
    status = 'checked_out',
    actual_check_out = v_checkout_time
  where id = p_booking_id
    and hotel_id = p_hotel_id;

  if exists (
    select 1
    from public.bookings b
    where b.hotel_id = p_hotel_id
      and b.room_id = v_booking.room_id
      and b.status = 'reserved'
      and b.expected_check_out > v_checkout_time
  ) then
    update public.rooms
    set status = 'reserved'
    where id = v_booking.room_id
      and hotel_id = p_hotel_id;
  else
    update public.rooms
    set status = 'cleaning'
    where id = v_booking.room_id
      and hotel_id = p_hotel_id;
  end if;

  return true;
end;
$$;


-- =====================================================
-- 10. OPEN CASH RECONCILIATION
-- =====================================================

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
    raise exception 'Opening cash cannot be negative.';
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


-- =====================================================
-- 11. SUBMIT CASH RECONCILIATION
-- =====================================================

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
  v_expected numeric(14,2);
  v_cash_in numeric(14,2);
  v_cash_out numeric(14,2);
  v_ended_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager', 'receptionist']::text[]
  ) then
    raise exception 'You are not authorized to submit cash reconciliation.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_declared_cash is null or p_declared_cash < 0 then
    raise exception 'Declared cash cannot be negative.';
  end if;

  if p_staff_notes is not null
     and char_length(p_staff_notes) > 1000 then
    raise exception 'Staff notes are too long.';
  end if;

  select *
  into v_shift
  from public.cash_reconciliations c
  where c.id = p_shift_id
    and c.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Cash shift not found.';
  end if;

  if v_shift.status <> 'open' then
    raise exception 'Only open cash shifts can be submitted.';
  end if;

  if v_shift.staff_id <> auth.uid()
     and not public.has_hotel_role(
       p_hotel_id,
       array['owner', 'manager']::text[]
     ) then
    raise exception 'You can only submit your own cash shift.';
  end if;

  v_ended_at := now();

  select
    coalesce(sum(e.amount) filter (
      where e.event_type = 'payment_recorded'
        and e.details->>'payment_method' = 'cash'
    ), 0),
    coalesce(sum(e.amount) filter (
      where e.event_type in ('refund', 'reversal')
        and e.details->>'settlement_method' = 'cash'
    ), 0)
  into v_cash_in, v_cash_out
  from public.payment_events e
  where e.hotel_id = p_hotel_id
    and e.created_by = v_shift.staff_id
    and e.created_at >= v_shift.shift_started_at
    and e.created_at <= v_ended_at
    and e.event_type in ('payment_recorded', 'refund', 'reversal');

  v_expected := round(
    v_shift.opening_float + v_cash_in - v_cash_out,
    2
  );

  if v_expected < 0 then
    raise exception 'Calculated cash is negative. Review cash transactions before submitting.';
  end if;

  update public.cash_reconciliations
  set
    shift_ended_at = v_ended_at,
    expected_cash = v_expected,
    declared_cash = round(p_declared_cash, 2),
    variance = round(p_declared_cash - v_expected, 2),
    staff_notes = coalesce(
      nullif(trim(p_staff_notes), ''),
      staff_notes
    ),
    status = 'submitted'
  where id = p_shift_id
    and hotel_id = p_hotel_id;

  return v_expected;
end;
$$;


-- =====================================================
-- 12. REVIEW CASH RECONCILIATION
-- =====================================================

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
  v_shift public.cash_reconciliations%rowtype;
  v_new_status text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.has_hotel_role(
    p_hotel_id,
    array['owner', 'manager']::text[]
  ) then
    raise exception 'Only owners and managers can review cash reconciliation.';
  end if;

  if not public.can_operate_hotel(p_hotel_id) then
    raise exception 'This hotel does not currently have operational access.';
  end if;

  if p_review_notes is not null
     and char_length(p_review_notes) > 1000 then
    raise exception 'Review notes are too long.';
  end if;

  select *
  into v_shift
  from public.cash_reconciliations c
  where c.id = p_shift_id
    and c.hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Cash reconciliation not found.';
  end if;

  if v_shift.status <> 'submitted' then
    raise exception 'Only submitted reconciliations can be reviewed.';
  end if;

  if v_shift.staff_id = auth.uid() then
    raise exception 'You cannot review your own cash reconciliation.';
  end if;

  if v_shift.variance = 0 then
    v_new_status := 'reconciled';
  else
    v_new_status := 'discrepancy';
  end if;

  update public.cash_reconciliations
  set
    status = v_new_status,
    reviewer_id = auth.uid(),
    reviewed_at = now(),
    review_notes = nullif(trim(p_review_notes), '')
  where id = p_shift_id
    and hotel_id = p_hotel_id;

  return v_new_status;
end;
$$;


-- =====================================================
-- 13. FUNCTION EXECUTION PERMISSIONS
-- =====================================================

revoke all on function public.get_hotel_booking_balance(uuid, uuid)
from public, anon, authenticated;

revoke all on function public.record_hotel_payment(uuid, uuid, text, numeric, text, text)
from public, anon;

revoke all on function public.verify_hotel_payment(uuid, uuid, text)
from public, anon;

revoke all on function public.request_financial_action(uuid, uuid, text, numeric, text, uuid)
from public, anon;

revoke all on function public.review_financial_action(uuid, uuid, text, text)
from public, anon;

revoke all on function public.complete_financial_action(uuid, uuid, text, text)
from public, anon;

revoke all on function public.check_out_hotel_booking(uuid, uuid)
from public, anon;

revoke all on function public.open_cash_reconciliation(uuid, numeric, text)
from public, anon;

revoke all on function public.submit_cash_reconciliation(uuid, uuid, numeric, text)
from public, anon;

revoke all on function public.review_cash_reconciliation(uuid, uuid, text)
from public, anon;


grant execute on function public.record_hotel_payment(uuid, uuid, text, numeric, text, text)
to authenticated;

grant execute on function public.verify_hotel_payment(uuid, uuid, text)
to authenticated;

grant execute on function public.request_financial_action(uuid, uuid, text, numeric, text, uuid)
to authenticated;

grant execute on function public.review_financial_action(uuid, uuid, text, text)
to authenticated;

grant execute on function public.complete_financial_action(uuid, uuid, text, text)
to authenticated;

grant execute on function public.check_out_hotel_booking(uuid, uuid)
to authenticated;

grant execute on function public.open_cash_reconciliation(uuid, numeric, text)
to authenticated;

grant execute on function public.submit_cash_reconciliation(uuid, uuid, numeric, text)
to authenticated;

grant execute on function public.review_cash_reconciliation(uuid, uuid, text)
to authenticated;


-- =====================================================
-- END OF MIGRATION 009
-- DEVELOPED BY JOMA'S MEDIA
-- =====================================================
