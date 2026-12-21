-- Avelonn Recover v5 Migration
-- Multi-mailbox company connections, Playbook/Rule mailbox routing, and explicit external manual sending tracking

-- 1. Allow multiple mailboxes per workspace in email_connections
ALTER TABLE public.email_connections
  DROP CONSTRAINT IF EXISTS email_connections_workspace_id_key;

ALTER TABLE public.email_connections
  ADD COLUMN IF NOT EXISTS label text,
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'PLATFORM',
  ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'UNCONFIGURED'
    CHECK (status IN ('CONNECTED', 'TEST_REQUIRED', 'UNCONFIGURED', 'ERROR')),
  ADD COLUMN IF NOT EXISTS encrypted_credentials jsonb,
  ADD COLUMN IF NOT EXISTS imap_sync_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS imap_host text,
  ADD COLUMN IF NOT EXISTS imap_port integer CHECK (imap_port IS NULL OR (imap_port BETWEEN 1 AND 65535)),
  ADD COLUMN IF NOT EXISTS imap_secure boolean NOT NULL DEFAULT true;

UPDATE public.email_connections
SET
  is_default = true,
  label = COALESCE(NULLIF(label, ''), NULLIF(sender_email, ''), 'Boîte principale'),
  provider = CASE
    WHEN channel_type = 'GOOGLE_OAUTH' THEN 'GMAIL_OAUTH'
    WHEN channel_type = 'MICROSOFT_OAUTH' THEN 'MICROSOFT_OAUTH'
    WHEN channel_type = 'CUSTOM_DOMAIN' THEN 'CUSTOM_DOMAIN'
    WHEN channel_type = 'SMTP' THEN 'CUSTOM_SMTP'
    ELSE 'PLATFORM'
  END,
  status = CASE
    WHEN last_error IS NOT NULL AND last_error <> '' THEN 'ERROR'
    WHEN last_tested_at IS NOT NULL OR domain_status = 'VERIFIED' OR channel_type IN ('GOOGLE_OAUTH', 'MICROSOFT_OAUTH') THEN 'CONNECTED'
    WHEN channel_type = 'PLATFORM' THEN 'UNCONFIGURED'
    ELSE 'TEST_REQUIRED'
  END;

CREATE UNIQUE INDEX IF NOT EXISTS idx_email_connections_default
  ON public.email_connections (workspace_id)
  WHERE is_default = true;

CREATE INDEX IF NOT EXISTS idx_email_connections_ws
  ON public.email_connections (workspace_id, is_default DESC, created_at ASC);

-- 2. Optional per-playbook & per-rule sender mailbox routing
ALTER TABLE public.playbooks
  ADD COLUMN IF NOT EXISTS email_connection_id uuid REFERENCES public.email_connections(id) ON DELETE SET NULL;

ALTER TABLE public.reminder_rules
  ADD COLUMN IF NOT EXISTS email_connection_id uuid REFERENCES public.email_connections(id) ON DELETE SET NULL;

-- 3. Reminder logs mailbox & explicit external manual delivery tracking
ALTER TABLE public.reminder_logs
  ADD COLUMN IF NOT EXISTS email_connection_id uuid REFERENCES public.email_connections(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'PLATFORM';

DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'public.reminder_logs'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%trigger_type%';
  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.reminder_logs DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.reminder_logs
  ADD CONSTRAINT chk_reminder_logs_trigger_type
  CHECK (trigger_type IN ('AUTO', 'MANUAL', 'TEST', 'EXTERNAL_MANUAL'));
