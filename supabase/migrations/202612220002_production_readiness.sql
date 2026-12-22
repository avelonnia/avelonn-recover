-- Avelonn Recover — Migration mise en production complète
-- Idempotente : complète workspaces, meeting_notes, ajoute stripe_events,
-- scheduled_calls, booking_settings, bookings, notifications, calendar_connections,
-- usage_counters, audit_logs et le bucket Storage workspace-assets avec RLS.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Extensions workspaces & tables existantes
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_step int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS theme_mode text NOT NULL DEFAULT 'light',
  ADD COLUMN IF NOT EXISTS document_branding jsonb NOT NULL DEFAULT '{
    "template": "moderne",
    "accent_color": "#635BFF",
    "corner_style": "rounded",
    "box_style": "bordered",
    "logo_path": null,
    "logo_size": "md",
    "logo_align": "left",
    "signature_path": null,
    "footer_text": null
  }'::jsonb;

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;

ALTER TABLE public.receivables
  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;

ALTER TABLE public.quick_documents
  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;

ALTER TABLE public.meeting_notes
  ADD COLUMN IF NOT EXISTS note_type text NOT NULL DEFAULT 'meeting',
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS remind_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;

-- 2. Idempotence webhooks Stripe
CREATE TABLE IF NOT EXISTS public.stripe_events (
  event_id text PRIMARY KEY,
  type text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Connexions Calendrier (Google / Microsoft)
CREATE TABLE IF NOT EXISTS public.calendar_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google', 'microsoft')),
  account_email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('connected', 'pending', 'error')),
  encrypted_credentials text,
  sync_busy boolean NOT NULL DEFAULT true,
  create_events boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "calendar_connections_owner_all" ON public.calendar_connections
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    )
    WITH CHECK (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4. Appels téléphoniques planifiés
CREATE TABLE IF NOT EXISTS public.scheduled_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  receivable_id uuid REFERENCES public.receivables(id) ON DELETE SET NULL,
  note_id uuid REFERENCES public.meeting_notes(id) ON DELETE SET NULL,
  phone text,
  subject text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  duration_min int NOT NULL DEFAULT 30,
  reminder_offset_min int NOT NULL DEFAULT 15,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'no_answer', 'cancelled')),
  outcome text,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_calls_ws_starts ON public.scheduled_calls (workspace_id, starts_at);

ALTER TABLE public.scheduled_calls ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "scheduled_calls_owner_all" ON public.scheduled_calls
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    )
    WITH CHECK (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5. Agenda public /rdv/[slug]
CREATE TABLE IF NOT EXISTS public.booking_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES public.workspaces(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'native' CHECK (mode IN ('native', 'external')),
  slug text UNIQUE,
  external_url text,
  timezone text NOT NULL DEFAULT 'Europe/Paris',
  weekly_hours jsonb NOT NULL DEFAULT '{
    "1": [{"start":"09:00","end":"12:30"},{"start":"14:00","end":"18:00"}],
    "2": [{"start":"09:00","end":"12:30"},{"start":"14:00","end":"18:00"}],
    "3": [{"start":"09:00","end":"12:30"},{"start":"14:00","end":"18:00"}],
    "4": [{"start":"09:00","end":"12:30"},{"start":"14:00","end":"18:00"}],
    "5": [{"start":"09:00","end":"12:30"},{"start":"14:00","end":"17:00"}]
  }'::jsonb,
  slot_durations int[] NOT NULL DEFAULT '{15,30,45}',
  default_duration_min int NOT NULL DEFAULT 30,
  min_notice_hours int NOT NULL DEFAULT 24,
  buffer_min int NOT NULL DEFAULT 10,
  max_per_day int NOT NULL DEFAULT 6,
  blocked_dates date[] NOT NULL DEFAULT '{}',
  confirmation_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.booking_settings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "booking_settings_owner_all" ON public.booking_settings
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    )
    WITH CHECK (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  booking_settings_id uuid REFERENCES public.booking_settings(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  guest_name text NOT NULL,
  guest_email text NOT NULL,
  guest_phone text,
  reason text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  cancel_token_hash text UNIQUE NOT NULL,
  ics_uid text NOT NULL,
  calendar_event_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_ws_starts ON public.bookings (workspace_id, starts_at);

DO $$ BEGIN
  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_no_overlap
    EXCLUDE USING gist (
      workspace_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status = 'confirmed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "bookings_owner_all" ON public.bookings
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    )
    WITH CHECK (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 6. Notifications & préférences
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('client_reply', 'email_bounce', 'followup_due', 'call_reminder', 'booking_created', 'note_reminder', 'trial_status')),
  title text NOT NULL,
  body text,
  href text,
  dedupe_key text UNIQUE,
  read_at timestamptz,
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_ws_created ON public.notifications (workspace_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "notifications_owner_all" ON public.notifications
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    )
    WITH CHECK (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  in_app_enabled boolean NOT NULL DEFAULT true,
  morning_digest_enabled boolean NOT NULL DEFAULT true,
  morning_digest_hour int NOT NULL DEFAULT 8,
  morning_digest_weekdays_only boolean NOT NULL DEFAULT true,
  instant_email_alerts boolean NOT NULL DEFAULT true,
  web_push_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "notification_prefs_owner_all" ON public.notification_preferences
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    )
    WITH CHECK (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 7. Compteurs d'usage & journal d'audit
CREATE TABLE IF NOT EXISTS public.usage_counters (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  period_key text NOT NULL,
  ai_extractions int NOT NULL DEFAULT 0,
  ai_chat_messages int NOT NULL DEFAULT 0,
  emails_sent int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, period_key)
);

ALTER TABLE public.usage_counters ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "usage_counters_owner_all" ON public.usage_counters
    FOR ALL USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  actor_user_id uuid,
  action text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ws_created ON public.audit_logs (workspace_id, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "audit_logs_owner_select" ON public.audit_logs
    FOR SELECT USING (
      workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 8. Storage bucket workspace-assets (logos & signatures, <= 2 Mo)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'workspace-assets',
  'workspace-assets',
  false,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DO $$ BEGIN
  CREATE POLICY "workspace_assets_owner_access" ON storage.objects
    FOR ALL USING (
      bucket_id = 'workspace-assets'
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.workspaces WHERE owner_id = auth.uid()
      )
    )
    WITH CHECK (
      bucket_id = 'workspace-assets'
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.workspaces WHERE owner_id = auth.uid()
      )
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
