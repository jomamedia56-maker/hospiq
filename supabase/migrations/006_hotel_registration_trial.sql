
-- =====================================================
-- HOSPIQ HOTEL REGISTRATION AND FREE TRIAL
-- Migration: 006
-- Developed by JOMA'S MEDIA
-- =====================================================

-- 1. AUTOMATIC HOTEL CREATION AFTER EMAIL VERIFICATION

create or replace function public.handle_verified_hotel_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hotel_name text;
  v_hotel_id uuid;
begin
  -- Do nothing until the user's email is verified.
  if new.email_confirmed_at is null then
    return new;
  end if;

  -- Do not create another initial workspace
  -- for an account that already owns one.
  if exists (
    select 1
    from public.hotel_memberships m
    where m.user_id = new.id
      and m.role = 'owner'
  ) then
    return new;
  end if;

  v_hotel_name := nullif(
    trim(new.raw_user_meta_data ->> 'hotel_name'),
    ''
  );

  -- Registration must include a hotel name.
  if v_hotel_name is null then
    return new;
  end if;

  -- Create the hotel's isolated workspace.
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
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    nullif(new.raw_user_meta_data ->> 'address', ''),
    nullif(new.raw_user_meta_data ->> 'city', ''),
    nullif(new.raw_user_meta_data ->> 'state', ''),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'country', ''),
      'Nigeria'
    ),
    new.id,
    'trialing',
    now(),
    now() + interval '7 days',
    100000
  )
  returning id into v_hotel_id;

  -- Make the verified registrant the initial owner.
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

-- 2. RUN AFTER AUTH USER INSERT OR UPDATE
-- Supports both email-confirmation settings:
-- confirmation required and confirmation disabled.

create trigger on_verified_hotel_registration
after insert or update on auth.users
for each row
execute function public.handle_verified_hotel_registration();

-- 3. RESTRICT DIRECT FUNCTION EXECUTION

revoke all on function
  public.handle_verified_hotel_registration()
from public, anon, authenticated;

-- 4. TRIAL EXPIRY INDEX

create index hotels_trial_expiry_idx
on public.hotels(trial_ends_at)
where license_status = 'trialing';

-- =====================================================
-- END OF MIGRATION 006
-- =====================================================
