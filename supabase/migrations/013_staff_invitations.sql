
-- =====================================================
-- HOSPIQ STAFF INVITATIONS AND EMPLOYEE DETAILS
-- Migration: 013
-- Developed by JOMA'S MEDIA
-- =====================================================

CREATE TABLE public.hotel_staff_details (
  membership_id uuid PRIMARY KEY
    REFERENCES public.hotel_memberships(id) ON DELETE CASCADE,

  hotel_id uuid NOT NULL
    REFERENCES public.hotels(id) ON DELETE CASCADE,

  phone text,
  department text NOT NULL,
  job_title text NOT NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT staff_phone_length
    CHECK (phone IS NULL OR length(phone) <= 30),

  CONSTRAINT staff_department_length
    CHECK (length(trim(department)) BETWEEN 2 AND 80),

  CONSTRAINT staff_job_title_length
    CHECK (length(trim(job_title)) BETWEEN 2 AND 100)
);

CREATE INDEX hotel_staff_details_hotel_idx
ON public.hotel_staff_details(hotel_id);

ALTER TABLE public.hotel_staff_details
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hotel_staff_details
FROM public, anon, authenticated;

-- Replace the existing staff directory function
DROP FUNCTION IF EXISTS public.get_hotel_staff(uuid);

CREATE FUNCTION public.get_hotel_staff(
  p_hotel_id uuid
)
RETURNS TABLE (
  membership_id uuid,
  staff_user_id uuid,
  staff_name text,
  staff_email text,
  staff_role text,
  staff_status text,
  joined_at timestamptz,
  staff_phone text,
  staff_department text,
  staff_job_title text,
  invitation_accepted boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.has_hotel_role(
    p_hotel_id,
    ARRAY['owner', 'manager']::text[]
  ) THEN
    RAISE EXCEPTION 'Only owners and managers can view the staff directory.';
  END IF;

  RETURN QUERY
  SELECT
    hm.id,
    hm.user_id,
    pr.full_name,
    au.email::text,
    hm.role,
    hm.status,
    hm.created_at,
    sd.phone,
    sd.department,
    sd.job_title,
    (au.email_confirmed_at IS NOT NULL)
  FROM public.hotel_memberships hm
  JOIN public.profiles pr
    ON pr.id = hm.user_id
  JOIN auth.users au
    ON au.id = hm.user_id
  LEFT JOIN public.hotel_staff_details sd
    ON sd.membership_id = hm.id
  WHERE hm.hotel_id = p_hotel_id
  ORDER BY
    CASE hm.role
      WHEN 'owner' THEN 1
      WHEN 'manager' THEN 2
      ELSE 3
    END,
    pr.full_name;
END;
$$;

REVOKE ALL ON FUNCTION public.get_hotel_staff(uuid)
FROM public, anon;

GRANT EXECUTE ON FUNCTION public.get_hotel_staff(uuid)
TO authenticated;

-- =====================================================
-- END OF MIGRATION 013
-- =====================================================
