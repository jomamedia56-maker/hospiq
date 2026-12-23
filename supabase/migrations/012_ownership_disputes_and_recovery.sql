
-- =====================================================
-- HOSPIQ OWNERSHIP DISPUTES AND ACCOUNT RECOVERY
-- Migration: 012
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. OWNERSHIP SUPPORT CASES

create table public.hotel_ownership_support_cases (
  id uuid primary key default public.gen_random_uuid(),

  hotel_id uuid not null
    references public.hotels(id) on delete restrict,

  submitted_by uuid not null
    references auth.users(id) on delete restrict,

  case_type text not null
    check (
      case_type in (
        'account_recovery',
        'ownership_dispute',
        'ownership_review'
      )
    ),

  subject text not null
    check (char_length(trim(subject)) between 5 and 150),

  description text not null
    check (char_length(trim(description)) between 30 and 3000),

  status text not null default 'submitted'
    check (
      status in (
        'submitted',
        'under_review',
        'more_information_required',
        'resolved',
        'rejected',
        'withdrawn'
      )
    ),

  support_reference text not null unique
    default (
      'HOSPIQ-CASE-' ||
      upper(substr(replace(public.gen_random_uuid()::text, '-', ''), 1, 12))
    ),

  assigned_to uuid
    references auth.users(id) on delete restrict,

  resolution_summary text,
  internal_notes text,

  reviewed_at timestamptz,
  resolved_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint valid_case_resolution
    check (
      (status <> 'resolved' or resolved_at is not null)
      and
      (status <> 'rejected' or reviewed_at is not null)
    )
);

create index ownership_support_hotel_idx
on public.hotel_ownership_support_cases(hotel_id);

create index ownership_support_submitter_idx
on public.hotel_ownership_support_cases(submitted_by);

create index ownership_support_status_idx
on public.hotel_ownership_support_cases(status);

create index ownership_support_created_idx
on public.hotel_ownership_support_cases(created_at desc);


-- 2. PREVENT DUPLICATE OPEN CASES

create unique index one_open_recovery_case_per_user_hotel
on public.hotel_ownership_support_cases(
  hotel_id,
  submitted_by,
  case_type
)
where status in (
  'submitted',
  'under_review',
  'more_information_required'
);


-- 3. UPDATED AT TRIGGER

create trigger set_ownership_support_updated_at
before update on public.hotel_ownership_support_cases
for each row
execute function public.set_updated_at();


-- 4. ROW LEVEL SECURITY

alter table public.hotel_ownership_support_cases
enable row level security;

create policy "Users can view their own support cases"
on public.hotel_ownership_support_cases
for select
to authenticated
using (
  submitted_by = auth.uid()
);


-- 5. RESTRICT DIRECT WRITES

revoke all on public.hotel_ownership_support_cases
from anon, authenticated;

grant select on public.hotel_ownership_support_cases
to authenticated;


-- 6. SUBMIT OWNERSHIP SUPPORT CASE

create or replace function public.submit_hotel_ownership_support_case(
  p_hotel_id uuid,
  p_case_type text,
  p_subject text,
  p_description text
)
returns table (
  case_id uuid,
  case_reference text,
  case_status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_case_id uuid;
  v_reference text;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if p_hotel_id is null then
    raise exception 'A hotel workspace is required.';
  end if;

  if p_case_type not in (
    'account_recovery',
    'ownership_dispute',
    'ownership_review'
  ) then
    raise exception 'Invalid support case type.';
  end if;

  if p_subject is null
     or char_length(trim(p_subject)) < 5
     or char_length(trim(p_subject)) > 150 then
    raise exception 'Subject must contain between 5 and 150 characters.';
  end if;

  if p_description is null
     or char_length(trim(p_description)) < 30
     or char_length(trim(p_description)) > 3000 then
    raise exception 'Description must contain between 30 and 3000 characters.';
  end if;

  -- Confirm that the workspace exists.
  -- This does not grant the submitter access to it.
  perform 1
  from public.hotels
  where id = p_hotel_id;

  if not found then
    raise exception 'Unable to submit a case for this workspace.';
  end if;

  insert into public.hotel_ownership_support_cases (
    hotel_id,
    submitted_by,
    case_type,
    subject,
    description
  )
  values (
    p_hotel_id,
    v_actor,
    p_case_type,
    trim(p_subject),
    trim(p_description)
  )
  returning
    id,
    support_reference
  into
    v_case_id,
    v_reference;

  -- Record the submission without exposing private
  -- evidence or internal review information.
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
    'ownership_support_case_submitted',
    'ownership_support_case',
    v_case_id,
    jsonb_build_object(
      'case_reference', v_reference,
      'case_type', p_case_type
    )
  );

  return query
  select
    v_case_id,
    v_reference,
    'submitted'::text;
end;
$$;


-- 7. WITHDRAW OWN SUPPORT CASE

create or replace function public.withdraw_hotel_ownership_support_case(
  p_case_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_case public.hotel_ownership_support_cases%rowtype;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  select *
  into v_case
  from public.hotel_ownership_support_cases
  where id = p_case_id
  for update;

  if not found then
    raise exception 'Support case not found.';
  end if;

  if v_case.submitted_by <> v_actor then
    raise exception 'You cannot withdraw another user's case.';
  end if;

  if v_case.status not in (
    'submitted',
    'under_review',
    'more_information_required'
  ) then
    raise exception 'This case can no longer be withdrawn.';
  end if;

  update public.hotel_ownership_support_cases
  set status = 'withdrawn'
  where id = p_case_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    v_case.hotel_id,
    v_actor,
    'ownership_support_case_withdrawn',
    'ownership_support_case',
    p_case_id,
    '{}'::jsonb
  );
end;
$$;


-- 8. FUNCTION PERMISSIONS

revoke all on function public.submit_hotel_ownership_support_case(
  uuid,
  text,
  text,
  text
)
from public, anon;

revoke all on function public.withdraw_hotel_ownership_support_case(uuid)
from public, anon;

grant execute on function public.submit_hotel_ownership_support_case(
  uuid,
  text,
  text,
  text
)
to authenticated;

grant execute on function public.withdraw_hotel_ownership_support_case(uuid)
to authenticated;


-- =====================================================
-- END OF MIGRATION 012
-- =====================================================
