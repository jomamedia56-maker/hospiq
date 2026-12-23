
-- ============================================================
-- HOSPIQ SECURITY AND STAFF PERMISSIONS
-- Migration: 003
-- Developed by JOMA'S MEDIA
-- ============================================================

-- ============================================================
-- 1. ACTIVE HOTEL MEMBERSHIP CHECK
-- ============================================================

create or replace function public.is_hotel_member(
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
    from public.hotel_memberships m
    where m.hotel_id = p_hotel_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

-- ============================================================
-- 2. HOTEL ROLE CHECK
-- ============================================================

create or replace function public.has_hotel_role(
  p_hotel_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hotel_memberships m
    where m.hotel_id = p_hotel_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

-- ============================================================
-- 3. HOTEL OPERATIONAL ACCESS CHECK
-- ============================================================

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
    from public.hotel_memberships m
    join public.hotels h
      on h.id = m.hotel_id
    where m.hotel_id = p_hotel_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        h.license_status = 'active'
        or (
          h.license_status = 'trialing'
          and h.trial_ends_at > now()
        )
      )
  );
$$;

-- ============================================================
-- 4. FUNCTION PERMISSIONS
-- ============================================================

revoke all on function
  public.is_hotel_member(uuid)
from public, anon;

revoke all on function
  public.has_hotel_role(uuid, text[])
from public, anon;

revoke all on function
  public.can_operate_hotel(uuid)
from public, anon;

grant execute on function
  public.is_hotel_member(uuid)
to authenticated;

grant execute on function
  public.has_hotel_role(uuid, text[])
to authenticated;

grant execute on function
  public.can_operate_hotel(uuid)
to authenticated;

-- ============================================================
-- 5. PROFILE POLICIES
-- ============================================================

drop policy if exists
  "Users can view their own profile"
on public.profiles;

drop policy if exists
  "Users can update their own profile"
on public.profiles;

drop policy if exists
  "Users can view own profile"
on public.profiles;

create policy "Users can view own profile"
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
);

create policy "Users can update own full name"
on public.profiles
for update
to authenticated
using (
  id = (select auth.uid())
)
with check (
  id = (select auth.uid())
);

-- Column-level privileges established in Migration 001
-- restrict users to updating full_name only.

-- ============================================================
-- 6. HOTEL WORKSPACE VISIBILITY
-- ============================================================

drop policy if exists
  "Hotel members can view their workspace"
on public.hotels;

drop policy if exists
  "Active hotel members can view workspace"
on public.hotels;

create policy "Active members can view hotel workspace"
on public.hotels
for select
to authenticated
using (
  public.is_hotel_member(id)
);

-- ============================================================
-- 7. MEMBERSHIP VISIBILITY
-- ============================================================

drop policy if exists
  "Users can view their own memberships"
on public.hotel_memberships;

drop policy if exists
  "Users and authorized managers can view memberships"
on public.hotel_memberships;

create policy "Users and managers can view memberships"
on public.hotel_memberships
for select
to authenticated
using (
  user_id = (select auth.uid())
  or public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

-- ============================================================
-- 8. ROOM CATEGORY VISIBILITY
-- ============================================================

create policy "Active members can view room categories"
on public.room_categories
for select
to authenticated
using (
  public.is_hotel_member(hotel_id)
);

-- ============================================================
-- 9. ROOM VISIBILITY
-- ============================================================

create policy "Active members can view rooms"
on public.rooms
for select
to authenticated
using (
  public.is_hotel_member(hotel_id)
);

-- ============================================================
-- 10. GUEST VISIBILITY
-- ============================================================

create policy "Active members can view guests"
on public.guests
for select
to authenticated
using (
  public.is_hotel_member(hotel_id)
);

-- ============================================================
-- 11. BOOKING VISIBILITY
-- ============================================================

create policy "Active members can view bookings"
on public.bookings
for select
to authenticated
using (
  public.is_hotel_member(hotel_id)
);

-- ============================================================
-- 12. PAYMENT VISIBILITY
-- ============================================================

create policy "Owners and managers can view payments"
on public.payments
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

create policy "Receptionists can view recorded payments"
on public.payments
for select
to authenticated
using (
  recorded_by = (select auth.uid())
  and public.has_hotel_role(
    hotel_id,
    array['receptionist']::text[]
  )
);

-- ============================================================
-- 13. AUDIT LOG VISIBILITY
-- ============================================================

create policy "Owners and managers can view hotel audit logs"
on public.audit_logs
for select
to authenticated
using (
  hotel_id is not null
  and public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

-- ============================================================
-- 14. PROTECT AUDIT HISTORY
-- ============================================================

create or replace function public.prevent_audit_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception
    'HOSPIQ audit records cannot be modified or deleted.';
end;
$$;

create trigger protect_audit_history
before update or delete on public.audit_logs
for each row
execute function public.prevent_audit_modification();

revoke all on function
  public.prevent_audit_modification()
from public, anon, authenticated;

-- ============================================================
-- 15. CLIENT DATABASE PRIVILEGES
-- ============================================================

-- Operational writes must go through trusted RPC
-- functions called by the authenticated Worker.

revoke insert, update, delete, truncate
on public.hotels,
   public.hotel_memberships,
   public.room_categories,
   public.rooms,
   public.guests,
   public.bookings,
   public.payments,
   public.audit_logs
from anon, authenticated;

grant select
on public.hotels,
   public.hotel_memberships,
   public.room_categories,
   public.rooms,
   public.guests,
   public.bookings,
   public.payments,
   public.audit_logs
to authenticated;

-- ============================================================
-- 16. PROTECT FINANCIAL AND OPERATIONAL FUNCTIONS
-- ============================================================

-- SECURITY DEFINER functions must use an empty search_path
-- and fully qualified object names.

-- Actual write permissions will be granted individually
-- when the corresponding RPC functions are created.

-- ============================================================
-- END OF MIGRATION 003
-- HOSPIQ | DEVELOPED BY JOMA'S MEDIA
-- ============================================================
