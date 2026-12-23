
-- =====================================================
-- HOSPIQ OWNERSHIP DISPUTES AND ACCOUNT RECOVERY
-- Migration: 012
-- Developed by JOMA'S MEDIA
-- =====================================================


-- =====================================================
-- 1. OWNERSHIP SUPPORT CASES
-- =====================================================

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
      and
      (
        status not in ('resolved', 'rejected')
        or resolution_summary is not null
      )
    )
);


-- =====================================================
-- 2. INDEXES
-- =====================================================

create index ownership_support_hotel_idx
on public.hotel_ownership_support_cases(hotel_id);

create index ownership_support_submitter_idx
on public.hotel_ownership_support_cases(submitted_by);

create index ownership_support_status_idx
on public.hotel_ownership_support_cases(status);

create index ownership_support_created_idx
on public.hotel_ownership_support_cases(created_at desc);

create index ownership_support_assignee_idx
on public.hotel_ownership_support_cases(assigned_to);


-- =====================================================
-- 3. PREVENT DUPLICATE OPEN CASES
-- =====================================================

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


-- =====================================================
-- 4. UPDATED AT TRIGGER
-- =====================================================

create trigger set_ownership_support_updated_at
before update on public.hotel_ownership_support_cases
for each row
execute function public.set_updated_at();


-- =====================================================
-- 5. ROW LEVEL SECURITY
-- =====================================================

alter table public.hotel_ownership_support_cases
enable row level security;

create policy "Users can view their own support cases"
on public.hotel_ownership_support_cases
for select
to authenticated
using (
  submitted_by = (select auth.uid())
);


-- =====================================================
-- 6. RESTRICT DIRECT WRITES AND PRIVATE COLUMNS
-- =====================================================

revoke all on public.hotel_ownership_support_cases
from public, anon, authenticated;

grant select (
  id,
  hotel_id,
  submitted_by,
  case_type,
  subject,
  description,
  status,
  support_reference,
  resolution_summary,
  reviewed_at,
  resolved_at,
  created_at,
  updated_at
)
on public.hotel_ownership_support_cases
to authenticated;


-- =====================================================
-- 7. SUBMIT OWNERSHIP SUPPORT CASE
-- =====================================================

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
  v_authorized boolean := false;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  if p_hotel_id is null then
    raise exception 'A hotel workspace is required.';
  end if;

  if p_case_type is null or p_case_type not in (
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

  -- Lock workspace while authorization is checked.
  perform 1
  from public.hotels
  where id = p_hotel_id
  for update;

  if not found then
    raise exception 'Unable to submit a case for this workspace.';
  end if;

  -- Active hotel membership.
  select exists (
    select 1
    from public.hotel_memberships
    where hotel_id = p_hotel_id
      and user_id = v_actor
      and status = 'active'
  )
  into v_authorized;

  -- Original workspace creator.
  if not v_authorized then
    select exists (
      select 1
      from public.hotels
      where id = p_hotel_id
        and created_by = v_actor
    )
    into v_authorized;
  end if;

  -- Historical ownership-transfer participant.
  if not v_authorized then
    select exists (
      select 1
      from public.hotel_ownership_transfer_requests
      where hotel_id = p_hotel_id
        and (
          current_owner_id = v_actor
          or proposed_owner_id = v_actor
        )
    )
    into v_authorized;
  end if;

  if not v_authorized then
    raise exception 'You are not authorized to submit a support case for this workspace.';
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
  returning id, support_reference
  into v_case_id, v_reference;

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


-- =====================================================
-- 8. WITHDRAW OWN SUPPORT CASE
-- =====================================================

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
  v_hotel_id uuid;
  v_case public.hotel_ownership_support_cases%rowtype;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required.';
  end if;

  select hotel_id
  into v_hotel_id
  from public.hotel_ownership_support_cases
  where id = p_case_id;

  if not found then
    raise exception 'Support case not found.';
  end if;

  -- Lock hotel before case.
  perform 1
  from public.hotels
  where id = v_hotel_id
  for update;

  select *
  into v_case
  from public.hotel_ownership_support_cases
  where id = p_case_id
    and hotel_id = v_hotel_id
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


-- =====================================================
-- 9. SUPER ADMIN ASSIGN CASE
-- =====================================================
-- SERVICE ROLE ONLY.
--
-- Cloudflare Worker requirements:
-- 1. Authenticate the incoming user.
-- 2. Verify their UUID against
--    HOSPIQ_SUPER_ADMIN_USER_IDS.
-- 3. Verify the assignee is also an authorized
--    HOSPIQ support administrator.
-- 4. Call this function using the service-role key.
--
-- Never expose the service-role key to the browser.

create or replace function public.admin_assign_ownership_support_case(
  p_actor_id uuid,
  p_case_id uuid,
  p_assigned_to uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_case public.hotel_ownership_support_cases%rowtype;
begin
  if p_actor_id is null or p_assigned_to is null then
    raise exception 'Administrator and assignee are required.';
  end if;

  select *
  into v_case
  from public.hotel_ownership_support_cases
  where id = p_case_id
  for update;

  if not found then
    raise exception 'Support case not found.';
  end if;

  if v_case.status not in (
    'submitted',
    'under_review',
    'more_information_required'
  ) then
    raise exception 'This case cannot be assigned.';
  end if;

  if not exists (
    select 1
    from auth.users
    where id = p_assigned_to
  ) then
    raise exception 'The selected assignee does not exist.';
  end if;

  update public.hotel_ownership_support_cases
  set
    assigned_to = p_assigned_to,
    status = case
      when status = 'submitted' then 'under_review'
      else status
    end,
    reviewed_at = coalesce(reviewed_at, now())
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
    p_actor_id,
    'ownership_support_case_assigned',
    'ownership_support_case',
    p_case_id,
    jsonb_build_object(
      'previous_assignee', v_case.assigned_to,
      'new_assignee', p_assigned_to
    )
  );
end;
$$;


-- =====================================================
-- 10. SUPER ADMIN REVIEW CASE
-- =====================================================
-- SERVICE ROLE ONLY.
-- The Worker must authenticate and authorize p_actor_id.

create or replace function public.admin_review_ownership_support_case(
  p_actor_id uuid,
  p_case_id uuid,
  p_new_status text,
  p_resolution_summary text default null,
  p_internal_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_case public.hotel_ownership_support_cases%rowtype;
begin
  if p_actor_id is null then
    raise exception 'Administrator identity is required.';
  end if;

  if p_new_status is null or p_new_status not in (
    'under_review',
    'more_information_required',
    'resolved',
    'rejected'
  ) then
    raise exception 'Invalid support case review status.';
  end if;

  if p_resolution_summary is not null
     and char_length(trim(p_resolution_summary)) > 3000 then
    raise exception 'Resolution summary cannot exceed 3000 characters.';
  end if;

  if p_internal_notes is not null
     and char_length(trim(p_internal_notes)) > 5000 then
    raise exception 'Internal notes cannot exceed 5000 characters.';
  end if;

  if p_new_status in ('resolved', 'rejected')
     and (
       p_resolution_summary is null
       or char_length(trim(p_resolution_summary)) < 10
     ) then
    raise exception 'A resolution summary of at least 10 characters is required.';
  end if;

  select *
  into v_case
  from public.hotel_ownership_support_cases
  where id = p_case_id
  for update;

  if not found then
    raise exception 'Support case not found.';
  end if;

  if v_case.status not in (
    'submitted',
    'under_review',
    'more_information_required'
  ) then
    raise exception 'This case is already closed and cannot be reviewed.';
  end if;

  update public.hotel_ownership_support_cases
  set
    status = p_new_status,
    reviewed_at = now(),

    resolution_summary = case
      when p_new_status in ('resolved', 'rejected')
        then trim(p_resolution_summary)
      else resolution_summary
    end,

    resolved_at = case
      when p_new_status = 'resolved' then now()
      else null
    end,

    internal_notes = coalesce(
      p_internal_notes,
      internal_notes
    )

  where id = p_case_id;

  insert into public.audit_logs (
    hotel_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values,
    details
  )
  values (
    v_case.hotel_id,
    p_actor_id,
    'ownership_support_case_reviewed',
    'ownership_support_case',
    p_case_id,

    jsonb_build_object(
      'status', v_case.status,
      'assigned_to', v_case.assigned_to
    ),

    jsonb_build_object(
      'status', p_new_status
    ),

    jsonb_build_object(
      'resolution_summary', p_resolution_summary
    )
  );
end;
$$;


-- =====================================================
-- 11. FUNCTION PERMISSIONS
-- =====================================================

revoke all on function
public.submit_hotel_ownership_support_case(
  uuid, text, text, text
)
from public, anon;

revoke all on function
public.withdraw_hotel_ownership_support_case(uuid)
from public, anon;

revoke all on function
public.admin_assign_ownership_support_case(
  uuid, uuid, uuid
)
from public, anon, authenticated;

revoke all on function
public.admin_review_ownership_support_case(
  uuid, uuid, text, text, text
)
from public, anon, authenticated;


grant execute on function
public.submit_hotel_ownership_support_case(
  uuid, text, text, text
)
to authenticated;

grant execute on function
public.withdraw_hotel_ownership_support_case(uuid)
to authenticated;

grant execute on function
public.admin_assign_ownership_support_case(
  uuid, uuid, uuid
)
to service_role;

grant execute on function
public.admin_review_ownership_support_case(
  uuid, uuid, text, text, text
)
to service_role;


-- =====================================================
-- END OF MIGRATION 012
-- DEVELOPED BY JOMA'S MEDIA
-- =====================================================
