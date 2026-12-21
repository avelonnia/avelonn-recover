CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Espaces de travail
CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name text NOT NULL,
  sender_name text,
  country_code text NOT NULL DEFAULT 'FR' CHECK (country_code IN ('FR', 'EU', 'US')),
  default_locale text NOT NULL DEFAULT 'fr' CHECK (default_locale IN ('fr', 'en')),
  reporting_currency text NOT NULL DEFAULT 'EUR' CHECK (char_length(reporting_currency) = 3),
  reply_to_email text NOT NULL,
  bcc_owner_email text,
  signature_text text,
  payment_instructions text,
  legal_late_notice_fr text DEFAULT 'En cas de retard de paiement professionnel, des pénalités de retard ainsi que l''indemnité forfaitaire pour frais de recouvrement de 40 € peuvent s''appliquer selon les conditions convenues.',
  legal_late_notice_en text DEFAULT 'Late payment fees may apply in accordance with our agreed payment terms.',
  reminder_timezone text NOT NULL DEFAULT 'Europe/Paris',
  reminder_send_hour smallint NOT NULL DEFAULT 9 CHECK (reminder_send_hour BETWEEN 0 AND 23),
  reminder_weekdays_only boolean NOT NULL DEFAULT true,
  reminders_global_enabled boolean NOT NULL DEFAULT true,
  plan_tier text NOT NULL DEFAULT 'TRIAL' CHECK (plan_tier IN ('TRIAL', 'SOLO', 'PRO')),
  stripe_customer_id text,
  stripe_subscription_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workspaces_owner ON public.workspaces(owner_id);

-- 2. Playbooks (types de suivi / prospection)
CREATE TABLE IF NOT EXISTS public.playbooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  playbook_type text NOT NULL CHECK (playbook_type IN (
    'INVOICE_RECOVERY', 'QUOTE_FOLLOWUP', 'OUTBOUND_LEAD', 'CALL_FOLLOWUP', 'CLIENT_REACTIVATION'
  )),
  automation_mode text NOT NULL DEFAULT 'COPILOT' CHECK (automation_mode IN ('MANUAL', 'COPILOT', 'AUTO')),
  is_enabled boolean NOT NULL DEFAULT true,
  daily_send_cap integer NOT NULL DEFAULT 30 CHECK (daily_send_cap BETWEEN 1 AND 500),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 12),
  escalate_to_manual_task boolean NOT NULL DEFAULT true,
  require_unsubscribe_footer boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ws_playbook_type UNIQUE (workspace_id, playbook_type)
);

-- 3. Contacts
CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  first_name text,
  email_primary text NOT NULL,
  email_cc text[] NOT NULL DEFAULT '{}',
  email_bounced boolean NOT NULL DEFAULT false,
  locale text NOT NULL DEFAULT 'fr' CHECK (locale IN ('fr', 'en')),
  country_code text NOT NULL DEFAULT 'FR' CHECK (country_code IN ('FR', 'EU', 'US')),
  reminders_enabled boolean NOT NULL DEFAULT true,
  unsubscribed_marketing boolean NOT NULL DEFAULT false,
  unsubscribed_at timestamptz,
  is_vip_manual_only boolean NOT NULL DEFAULT false,
  external_provider text,
  external_id text,
  internal_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contacts_ws ON public.contacts(workspace_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_contacts_external
  ON public.contacts(workspace_id, external_provider, external_id)
  WHERE external_provider IS NOT NULL AND external_id IS NOT NULL;

-- 4. Dossiers suivis (Factures, Devis, Leads, Post-appel, Réactivation)
CREATE TABLE IF NOT EXISTS public.receivables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  playbook_id uuid REFERENCES public.playbooks(id) ON DELETE SET NULL,
  doc_type text NOT NULL CHECK (doc_type IN (
    'INVOICE', 'QUOTE', 'LEAD', 'CALL_FOLLOWUP', 'REACTIVATION'
  )),
  doc_number text NOT NULL,
  issue_date date,
  due_date date NOT NULL,
  currency text NOT NULL DEFAULT 'EUR' CHECK (char_length(currency) = 3),
  total_cents bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  amount_paid_cents bigint NOT NULL DEFAULT 0 CHECK (amount_paid_cents >= 0),
  balance_due_cents bigint GENERATED ALWAYS AS (GREATEST(0, total_cents - amount_paid_cents)) STORED,
  fx_rate_micro bigint NOT NULL DEFAULT 1000000 CHECK (fx_rate_micro > 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN (
    'PENDING', 'OVERDUE', 'DISPUTED', 'REPLIED', 'WON', 'PAID',
    'CONVERTED', 'LOST', 'SNOOZED', 'STOPPED_MAX_ATTEMPTS', 'ARCHIVED'
  )),
  automation_mode_override text CHECK (automation_mode_override IN ('MANUAL', 'COPILOT', 'AUTO')),
  reminders_paused boolean NOT NULL DEFAULT false,
  recovered_by_avelonn boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  last_contacted_at timestamptz,
  next_action_at date,
  next_action_type text CHECK (next_action_type IN ('EMAIL', 'CALL', 'DM', 'MANUAL')),
  snoozed_until date,
  context_note text,
  pdf_storage_path text,
  public_token_hash text UNIQUE,
  external_payment_url text,
  external_provider text,
  external_id text,
  source_software_hint text,
  internal_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_paid_lte_total CHECK (amount_paid_cents <= total_cents)
);

CREATE INDEX IF NOT EXISTS idx_receivables_ws_status ON public.receivables(workspace_id, status, due_date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_receivables_external
  ON public.receivables(workspace_id, external_provider, external_id)
  WHERE external_provider IS NOT NULL AND external_id IS NOT NULL;

-- 5. Règles & templates de relance
CREATE TABLE IF NOT EXISTS public.reminder_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  playbook_id uuid REFERENCES public.playbooks(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN (
    'INVOICE', 'QUOTE', 'LEAD', 'CALL_FOLLOWUP', 'REACTIVATION'
  )),
  name text NOT NULL,
  cycle_key text NOT NULL,
  offset_days integer NOT NULL CHECK (offset_days BETWEEN -60 AND 365),
  tone text NOT NULL CHECK (tone IN ('FRIENDLY', 'NEUTRAL', 'FIRM', 'FINAL')),
  format_mode text NOT NULL DEFAULT 'PLAIN' CHECK (format_mode IN ('PLAIN', 'STYLED')),
  sender_name_override text,
  reply_to_override text,
  cc_emails text[] NOT NULL DEFAULT '{}',
  bcc_emails text[] NOT NULL DEFAULT '{}',
  include_payment_instructions boolean NOT NULL DEFAULT false,
  include_late_notice boolean NOT NULL DEFAULT false,
  include_unsubscribe_link boolean NOT NULL DEFAULT false,
  fallback_greeting_fr text NOT NULL DEFAULT 'Bonjour,',
  fallback_greeting_en text NOT NULL DEFAULT 'Hello,',
  subject_fr text NOT NULL,
  body_fr text NOT NULL,
  subject_en text NOT NULL,
  body_en text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  CONSTRAINT uq_ws_cycle UNIQUE (workspace_id, cycle_key)
);

-- 6. Journaux d'envoi, file d'approbation Co-pilote & idempotence
CREATE TABLE IF NOT EXISTS public.reminder_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  receivable_id uuid REFERENCES public.receivables(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.reminder_rules(id) ON DELETE SET NULL,
  cycle_key text NOT NULL,
  trigger_type text NOT NULL CHECK (trigger_type IN ('AUTO', 'MANUAL', 'TEST')),
  recipient_email text NOT NULL,
  cc_emails text[] NOT NULL DEFAULT '{}',
  bcc_emails text[] NOT NULL DEFAULT '{}',
  subject_rendered text NOT NULL,
  body_rendered text,
  scheduled_for date,
  resend_message_id text UNIQUE,
  status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN (
    'DRAFT_REVIEW', 'QUEUED', 'SENT', 'DELIVERED', 'OPENED',
    'BOUNCED', 'COMPLAINED', 'FAILED', 'SKIPPED', 'CANCELLED'
  )),
  skip_reason text,
  error_message text,
  approved_at timestamptz,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_at timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  bounced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_non_test_has_receivable CHECK (trigger_type = 'TEST' OR receivable_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_receivable_cycle
  ON public.reminder_logs(receivable_id, cycle_key)
  WHERE receivable_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_logs_ws_status ON public.reminder_logs(workspace_id, status, created_at DESC);

-- 7. Intégrations (Email entrant BCC, CSV, Webhook, futurs partenaires Tiime/Pennylane)
CREATE TABLE IF NOT EXISTS public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN (
    'INBOUND_EMAIL', 'WEBHOOK', 'CSV_PROFILE', 'TIIME', 'PENNYLANE', 'STRIPE', 'QUICKBOOKS'
  )),
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'INACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_PARTNERSHIP', 'ERROR', 'INACTIVE')),
  inbound_alias_email text UNIQUE,
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ws_provider UNIQUE (workspace_id, provider)
);

-- 8. Documents rapides (onglet secondaire optionnel)
CREATE TABLE IF NOT EXISTS public.quick_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  doc_kind text NOT NULL CHECK (doc_kind IN ('QUOTE', 'QUICK_INVOICE')),
  temp_reference text,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  currency text NOT NULL DEFAULT 'EUR' CHECK (char_length(currency) = 3),
  lines_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_cents bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  notes text,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SENT', 'TRANSFERRED_TO_RECOVER')),
  linked_receivable_id uuid REFERENCES public.receivables(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['workspaces', 'playbooks', 'contacts', 'receivables', 'integrations', 'quick_documents']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated ON public.%I;', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();', t, t);
  END LOOP;
END $$;

-- Helper RLS sécurisé
CREATE OR REPLACE FUNCTION public.is_workspace_owner(p_ws_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.workspaces w WHERE w.id = p_ws_id AND w.owner_id = auth.uid()
  );
$$;

-- RPC 1 : Marquer un dossier payé / gagné et annuler les brouillons en attente
CREATE OR REPLACE FUNCTION public.resolve_receivable(
  p_receivable_id uuid,
  p_new_status text
)
RETURNS public.receivables
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.receivables;
  v_touched boolean;
BEGIN
  IF p_new_status NOT IN ('PAID', 'WON', 'REPLIED', 'CONVERTED', 'LOST', 'ARCHIVED', 'DISPUTED') THEN
    RAISE EXCEPTION 'INVALID_STATUS';
  END IF;

  SELECT * INTO v_row FROM public.receivables WHERE id = p_receivable_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.is_workspace_owner(v_row.workspace_id) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.reminder_logs
    WHERE receivable_id = v_row.id
      AND trigger_type IN ('AUTO', 'MANUAL')
      AND status IN ('SENT', 'DELIVERED', 'OPENED')
  ) INTO v_touched;

  UPDATE public.receivables
  SET
    status = p_new_status,
    amount_paid_cents = CASE WHEN p_new_status = 'PAID' THEN total_cents ELSE amount_paid_cents END,
    paid_at = CASE WHEN p_new_status = 'PAID' THEN now() ELSE paid_at END,
    recovered_by_avelonn = CASE WHEN p_new_status IN ('PAID', 'WON', 'CONVERTED') THEN v_touched ELSE recovered_by_avelonn END,
    reminders_paused = CASE WHEN p_new_status IN ('PAID', 'WON', 'REPLIED', 'CONVERTED', 'LOST', 'ARCHIVED', 'DISPUTED') THEN true ELSE reminders_paused END
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  UPDATE public.reminder_logs
  SET status = 'CANCELLED'
  WHERE receivable_id = v_row.id AND status IN ('DRAFT_REVIEW', 'QUEUED');

  RETURN v_row;
END;
$$;

-- RPC 2 : Initialisation idempotente d'un workspace
CREATE OR REPLACE FUNCTION public.bootstrap_workspace(
  p_company_name text,
  p_country_code text,
  p_default_locale text,
  p_currency text,
  p_reply_to_email text,
  p_timezone text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ws_id uuid;
  v_alias text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  SELECT id INTO v_ws_id FROM public.workspaces WHERE owner_id = auth.uid() LIMIT 1;
  IF v_ws_id IS NOT NULL THEN RETURN v_ws_id; END IF;

  INSERT INTO public.workspaces (
    owner_id, company_name, sender_name, country_code, default_locale,
    reporting_currency, reply_to_email, reminder_timezone
  )
  VALUES (
    auth.uid(), trim(p_company_name), trim(p_company_name), p_country_code, p_default_locale,
    p_currency, trim(p_reply_to_email), p_timezone
  )
  RETURNING id INTO v_ws_id;

  INSERT INTO public.playbooks (workspace_id, name, playbook_type, automation_mode, is_enabled, daily_send_cap, max_attempts, require_unsubscribe_footer)
  VALUES
    (v_ws_id, 'Impayés & échéances', 'INVOICE_RECOVERY', 'COPILOT', true, 50, 5, false),
    (v_ws_id, 'Devis dormants', 'QUOTE_FOLLOWUP', 'COPILOT', true, 30, 3, false),
    (v_ws_id, 'Prospection / Leads', 'OUTBOUND_LEAD', 'MANUAL', false, 20, 3, true),
    (v_ws_id, 'Suivi post-appel', 'CALL_FOLLOWUP', 'COPILOT', false, 20, 3, true),
    (v_ws_id, 'Réactivation clients', 'CLIENT_REACTIVATION', 'MANUAL', false, 15, 2, true)
  ON CONFLICT (workspace_id, playbook_type) DO NOTHING;

  v_alias := 'suivi-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) || '@in.avelonn.com';

  INSERT INTO public.integrations (workspace_id, provider, display_name, status, inbound_alias_email)
  VALUES
    (v_ws_id, 'INBOUND_EMAIL', 'Transfert email / BCC', 'ACTIVE', v_alias),
    (v_ws_id, 'WEBHOOK', 'Webhook entrant (Make / Zapier)', 'INACTIVE', NULL),
    (v_ws_id, 'TIIME', 'Tiime', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'PENNYLANE', 'Pennylane', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'QUICKBOOKS', 'QuickBooks', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'STRIPE', 'Stripe', 'INACTIVE', NULL)
  ON CONFLICT (workspace_id, provider) DO NOTHING;

  RETURN v_ws_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_workspace_owner(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.resolve_receivable(uuid, text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.bootstrap_workspace(text, text, text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_receivable(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_workspace(text, text, text, text, text, text) TO authenticated;

-- RLS sur les 8 tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'workspaces', 'playbooks', 'contacts', 'receivables',
    'reminder_rules', 'reminder_logs', 'integrations', 'quick_documents'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
  END LOOP;
END $$;

CREATE POLICY ws_select ON public.workspaces FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY ws_insert ON public.workspaces FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY ws_update ON public.workspaces FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY ws_delete ON public.workspaces FOR DELETE TO authenticated USING (owner_id = auth.uid());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'playbooks', 'contacts', 'receivables', 'reminder_rules',
    'reminder_logs', 'integrations', 'quick_documents'
  ]
  LOOP
    EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));', t, t);
    EXECUTE format('CREATE POLICY %I_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));', t, t);
    EXECUTE format('CREATE POLICY %I_update ON public.%I FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));', t, t);
    EXECUTE format('CREATE POLICY %I_delete ON public.%I FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));', t, t);
  END LOOP;
END $$;

-- Bucket privé + RLS Storage
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('recover-pdfs', 'recover-pdfs', false, 10485760, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY recover_storage_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'recover-pdfs'
    AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    AND public.is_workspace_owner(((storage.foldername(name))[1])::uuid)
  );
CREATE POLICY recover_storage_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'recover-pdfs'
    AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    AND public.is_workspace_owner(((storage.foldername(name))[1])::uuid)
  );
CREATE POLICY recover_storage_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'recover-pdfs'
    AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    AND public.is_workspace_owner(((storage.foldername(name))[1])::uuid)
  );
