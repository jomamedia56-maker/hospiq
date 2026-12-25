
-- =====================================================
-- HOSPIQ MIGRATION 018: EMAIL AUTOMATION DELIVERY LOG
-- Developed by JOMA'S MEDIA
-- =====================================================

CREATE TABLE IF NOT EXISTS public.hotel_email_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  hotel_id uuid NOT NULL
    REFERENCES public.hotels(id) ON DELETE RESTRICT,

  event_key text NOT NULL,

  delivery_status text NOT NULL DEFAULT 'sending'
    CHECK (delivery_status IN ('sending', 'sent')),

  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT hotel_email_events_hotel_event_unique
    UNIQUE (hotel_id, event_key),

  CONSTRAINT hotel_email_events_key_length
    CHECK (char_length(event_key) BETWEEN 2 AND 80)
);

CREATE INDEX IF NOT EXISTS hotel_email_events_hotel_created_idx
ON public.hotel_email_events (hotel_id, created_at DESC);

ALTER TABLE public.hotel_email_events
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hotel_email_events
FROM anon, authenticated;

-- Worker-only delivery logging.
-- Browser clients receive no access to this table.

-- =====================================================
-- END OF MIGRATION 018
-- =====================================================
