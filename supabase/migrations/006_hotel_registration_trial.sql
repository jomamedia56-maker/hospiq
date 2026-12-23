
-- =====================================================
-- HOSPIQ VERIFIED HOTEL REGISTRATION
-- Migration: 006
-- Developed by JOMA'S MEDIA
-- =====================================================


-- 1. AUTOMATIC HOTEL WORKSPACE CREATION

create or replace function public.handle_verified_hotel_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hotel_name text;
  v_hotel_id uuid;
  v_email text;
  v_phone text;
  v_address text;
  v_city text;
  v_state text;
  v_country text;
begin

  -- Email verification is mandatory.
  if new.email_confirmed_at is null then
    return new;
  end if;

  -- Read and normalize registration metadata.
  v_hotel_name :=
    nullif(trim(new.raw_user_meta_data ->> 'hotel_name'), '');

  v_email :=
    nullif(trim(new.email), '');

  v_phone :=
    nullif(trim(new.raw_user_meta_data ->> 'phone'), '');

  v_address :=
    nullif(trim(new.raw_user_meta_data ->> 'address'), '');

  v_city :=
    nullif(trim(new.raw_user_meta_data ->> 'city'), '');

  v_state :=
    nullif(trim(new.raw_user_meta_data ->> 'state'), '');

  v_country :=
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'country'), ''),
      'Nigeria'
    );

  -- Required registration details must be valid.
  -- Invalid or incomplete metadata must not create
  -- a partially configured hotel workspace.
  if v_hotel_name is null
     or char_length(v_hotel_name) not between 2 and 150
     or v_email is null then
    return new;
  end if;

  -- Serialize provisioning for this user to prevent
  -- concurrent registration events creating duplicates.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.id::text, 0)
  );

  -- Do not automatically create another hotel if
  -- this user already owns a provisioned workspace.
  if exists (
    select 1
    from public.hotels h
    where h.created_by = new.id
  ) then
    return new;
  end if;

  -- Create the hotel workspace and start its free trial.
  insert into public.hotels (
    hotel_name,
    email,
    phone,
    address,
    city,
    state,
    country,
    created_by,
    license_status,
    trial_started_at,
    trial_ends_at,
    license_amount_ngn
  )
  values (
    v_hotel_name,
    v_email,
    v_phone,
    v_address,
    v_city,
    v_state,
    v_country,
    new.id,
    'trialing',
    now(),
    now() + interval '7 days',
    100000
  )
  returning id into v_hotel_id;

  -- Assign the registering user as the active owner.
  insert into public.hotel_memberships (
    hotel_id,
    user_id,
    role,
    status
  )
  values (
    v_hotel_id,
    new.id,
    'owner',
    'active'
  );

  return new;
end;
$$;


-- 2. REGISTRATION TRIGGER
--
-- Runs after user creation or updates to auth.users.
-- The function is idempotent: existing workspaces
-- are not duplicated.

drop trigger if exists on_verified_hotel_registration
on auth.users;

create trigger on_verified_hotel_registration
after insert or update
on auth.users
for each row
execute function public.handle_verified_hotel_registration();


-- 3. RESTRICT DIRECT FUNCTION EXECUTION

revoke all on function public.handle_verified_hotel_registration()
from public, anon, authenticated;


-- 4. TRIAL EXPIRY LOOKUP INDEX

create index if not exists hotels_trial_expiry_idx
on public.hotels (trial_ends_at)
where license_status = 'trialing';


-- =====================================================
-- END OF MIGRATION 006
-- =====================================================
