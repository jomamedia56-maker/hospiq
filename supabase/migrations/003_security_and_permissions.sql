
-- =====================================================
-- HOSPIQ SECURITY AND STAFF PERMISSIONS
-- Migration: 003
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. SECURE HOTEL MEMBERSHIP CHECK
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

-- 2. SECURE HOTEL ROLE CHECK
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

revoke all on function public.is_hotel_member(uuid) from public;
revoke all on function public.has_hotel_role(uuid, text[]) from public;

grant execute on function public.is_hotel_member(uuid)
to authenticated;

grant execute on function public.has_hotel_role(uuid, text[])
to authenticated;

-- 3. PROFILES
drop policy if exists "Users can view their own profile"
on public.profiles;

create policy "Users can view own profile"
on public.profiles
for select
to authenticated
using (id = (select auth.uid()));

-- 4. HOTEL WORKSPACES
drop policy if exists "Hotel members can view their workspace"
on public.hotels;

create policy "Active hotel members can view workspace"
on public.hotels
for select
to authenticated
using (public.is_hotel_member(id));

-- 5. HOTEL MEMBERSHIPS
drop policy if exists "Users can view their own memberships"
on public.hotel_memberships;

create policy "Users and authorized managers can view memberships"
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

-- 6. ROOM CATEGORIES
create policy "Hotel members can view room categories"
on public.room_categories
for select
to authenticated
using (public.is_hotel_member(hotel_id));

-- 7. ROOMS
create policy "Hotel members can view rooms"
on public.rooms
for select
to authenticated
using (public.is_hotel_member(hotel_id));

-- 8. GUESTS
create policy "Hotel members can view guests"
on public.guests
for select
to authenticated
using (public.is_hotel_member(hotel_id));

-- 9. BOOKINGS
create policy "Hotel members can view bookings"
on public.bookings
for select
to authenticated
using (public.is_hotel_member(hotel_id));

-- 10. PAYMENTS
create policy "Owners and managers can view all payments"
on public.payments
for select
to authenticated
using (
  public.has_hotel_role(
    hotel_id,
    array['owner', 'manager']::text[]
  )
);

create policy "Receptionists can view payments they recorded"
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

-- 11. AUDIT LOGS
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

-- 12. PROTECT AUDIT HISTORY
create or replace function public.prevent_audit_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'HOSPIQ audit records cannot be modified or deleted.';
end;
$$;

create trigger protect_audit_history
before update or delete on public.audit_logs
for each row
execute function public.prevent_audit_modification();

-- 13. CLIENT DATABASE PRIVILEGES
-- All operational writes will go through
-- authorized backend operations.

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

grant select, update
on public.profiles
to authenticated;

-- =====================================================
-- END OF MIGRATION 003
-- =====================================================
