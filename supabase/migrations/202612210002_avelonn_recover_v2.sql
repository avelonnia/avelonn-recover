-- Avelonn Recover v2 Migration:
-- 1. Legal identity, SEPA bank details, response email, holiday/vacation calendar, inbound secret, Stripe subscription metadata on workspaces
-- 2. Editable cadence_days on playbooks
-- 3. Subscriptions audit table
-- 4. Atomic gap-free document_sequences + next_document_number RPC
-- 5. Full Devis / Facture / Avoir columns & lock protection on quick_documents

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS response_notification_email text,
  ADD COLUMN IF NOT EXISTS bank_account_holder text,
  ADD COLUMN IF NOT EXISTS bank_iban text,
  ADD COLUMN IF NOT EXISTS bank_bic text,
  ADD COLUMN IF NOT EXISTS show_sepa_qr_on_pdf boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS legal_form text,
  ADD COLUMN IF NOT EXISTS address_line1 text,
  ADD COLUMN IF NOT EXISTS address_line2 text,
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS siren_siret text,
  ADD COLUMN IF NOT EXISTS rcs_city text,
  ADD COLUMN IF NOT EXISTS vat_number text,
  ADD COLUMN IF NOT EXISTS vat_exempt_293b boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_capital text,
  ADD COLUMN IF NOT EXISTS late_penalty_rate_text text DEFAULT '3 fois le taux d''intérêt légal',
  ADD COLUMN IF NOT EXISTS exclude_french_holidays boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS holiday_pause_start date,
  ADD COLUMN IF NOT EXISTS holiday_pause_end date,
  ADD COLUMN IF NOT EXISTS inbound_webhook_secret text DEFAULT encode(gen_random_bytes(24), 'hex'),
  ADD COLUMN IF NOT EXISTS stripe_subscription_id text,
  ADD COLUMN IF NOT EXISTS stripe_price_id text,
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz DEFAULT (now() + interval '14 days'),
  ADD COLUMN IF NOT EXISTS current_period_end timestamptz;

UPDATE public.workspaces
SET
  inbound_webhook_secret = COALESCE(inbound_webhook_secret, encode(gen_random_bytes(24), 'hex')),
  response_notification_email = COALESCE(response_notification_email, reply_to_email),
  trial_ends_at = COALESCE(trial_ends_at, created_at + interval '14 days'),
  legal_late_notice_fr = 'En cas de retard de paiement professionnel, des pénalités de retard ainsi qu''une indemnité forfaitaire de 40 € pour frais de recouvrement s''appliquent de plein droit selon les conditions convenues.'
WHERE inbound_webhook_secret IS NULL OR response_notification_email IS NULL OR trial_ends_at IS NULL;

-- Playbooks cadence_days
ALTER TABLE public.playbooks
  ADD COLUMN IF NOT EXISTS cadence_days integer[];

UPDATE public.playbooks
SET cadence_days = CASE playbook_type
  WHEN 'INVOICE_RECOVERY' THEN ARRAY[-3, 0, 7, 15, 30]
  WHEN 'QUOTE_FOLLOWUP' THEN ARRAY[3, 7, 14]
  WHEN 'OUTBOUND_LEAD' THEN ARRAY[3, 7, 14]
  WHEN 'CALL_FOLLOWUP' THEN ARRAY[1, 5, 12]
  WHEN 'CLIENT_REACTIVATION' THEN ARRAY[90, 180]
  ELSE ARRAY[3, 7, 14]
END
WHERE cadence_days IS NULL;

-- Subscriptions table synced from Stripe webhooks
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL,
  stripe_subscription_id text NOT NULL UNIQUE,
  stripe_price_id text,
  plan_tier text NOT NULL CHECK (plan_tier IN ('TRIAL', 'SOLO', 'PRO')),
  status text NOT NULL,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_ws ON public.subscriptions(workspace_id);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscriptions_select ON public.subscriptions;
CREATE POLICY subscriptions_select ON public.subscriptions
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));

DROP TRIGGER IF EXISTS trg_subscriptions_updated ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Atomic sequential gap-free numbering for Devis (DV), Factures (FA), Avoirs (AV)
CREATE TABLE IF NOT EXISTS public.document_sequences (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  doc_kind text NOT NULL CHECK (doc_kind IN ('QUOTE', 'INVOICE', 'CREDIT_NOTE')),
  doc_year integer NOT NULL CHECK (doc_year BETWEEN 2020 AND 2100),
  last_seq integer NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  PRIMARY KEY (workspace_id, doc_kind, doc_year)
);

ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS document_sequences_select ON public.document_sequences;
DROP POLICY IF EXISTS document_sequences_insert ON public.document_sequences;
DROP POLICY IF EXISTS document_sequences_update ON public.document_sequences;
CREATE POLICY document_sequences_select ON public.document_sequences
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY document_sequences_insert ON public.document_sequences
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY document_sequences_update ON public.document_sequences
  FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_workspace_id uuid,
  p_doc_kind text,
  p_year integer DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::integer
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_seq integer;
  v_prefix text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT public.is_workspace_owner(p_workspace_id) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_doc_kind NOT IN ('QUOTE', 'INVOICE', 'CREDIT_NOTE') THEN
    RAISE EXCEPTION 'INVALID_DOC_KIND';
  END IF;

  INSERT INTO public.document_sequences (workspace_id, doc_kind, doc_year, last_seq)
  VALUES (p_workspace_id, p_doc_kind, p_year, 1)
  ON CONFLICT (workspace_id, doc_kind, doc_year)
  DO UPDATE SET last_seq = public.document_sequences.last_seq + 1
  RETURNING last_seq INTO v_seq;

  v_prefix := CASE p_doc_kind
    WHEN 'QUOTE' THEN 'DV'
    WHEN 'INVOICE' THEN 'FA'
    WHEN 'CREDIT_NOTE' THEN 'AV'
  END;

  RETURN format('%s-%s-%s', v_prefix, p_year, lpad(v_seq::text, 3, '0'));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.next_document_number(uuid, text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.next_document_number(uuid, text, integer) TO authenticated;

-- Upgrade quick_documents into full Devis + Factures + Avoirs module
ALTER TABLE public.quick_documents DROP CONSTRAINT IF EXISTS quick_documents_doc_kind_check;
ALTER TABLE public.quick_documents DROP CONSTRAINT IF EXISTS quick_documents_status_check;

UPDATE public.quick_documents SET doc_kind = 'INVOICE' WHERE doc_kind = 'QUICK_INVOICE';

ALTER TABLE public.quick_documents
  ADD COLUMN IF NOT EXISTS doc_number text,
  ADD COLUMN IF NOT EXISTS subtotal_ht_cents bigint NOT NULL DEFAULT 0 CHECK (subtotal_ht_cents >= 0),
  ADD COLUMN IF NOT EXISTS vat_total_cents bigint NOT NULL DEFAULT 0 CHECK (vat_total_cents >= 0),
  ADD COLUMN IF NOT EXISTS vat_breakdown_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS amount_paid_cents bigint NOT NULL DEFAULT 0 CHECK (amount_paid_cents >= 0),
  ADD COLUMN IF NOT EXISTS payments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS client_name text,
  ADD COLUMN IF NOT EXISTS client_first_name text,
  ADD COLUMN IF NOT EXISTS client_email text,
  ADD COLUMN IF NOT EXISTS client_address text,
  ADD COLUMN IF NOT EXISTS client_siren text,
  ADD COLUMN IF NOT EXISTS client_vat text,
  ADD COLUMN IF NOT EXISTS purchase_order_ref text,
  ADD COLUMN IF NOT EXISTS payment_terms_text text,
  ADD COLUMN IF NOT EXISTS is_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS source_quote_id uuid REFERENCES public.quick_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS credited_invoice_id uuid REFERENCES public.quick_documents(id) ON DELETE SET NULL;

ALTER TABLE public.quick_documents
  ADD CONSTRAINT quick_documents_doc_kind_check
  CHECK (doc_kind IN ('QUOTE', 'INVOICE', 'CREDIT_NOTE', 'QUICK_INVOICE'));

ALTER TABLE public.quick_documents
  ADD CONSTRAINT quick_documents_status_check
  CHECK (status IN (
    'DRAFT', 'SENT', 'TRANSFERRED_TO_RECOVER', 'ISSUED', 'ACCEPTED',
    'DECLINED', 'EXPIRED', 'CONVERTED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CREDITED'
  ));

CREATE UNIQUE INDEX IF NOT EXISTS uq_quick_docs_ws_number
  ON public.quick_documents(workspace_id, doc_number)
  WHERE doc_number IS NOT NULL;

-- Immutability guard: once an invoice or credit note is locked (is_locked = true), block DELETE and block modifying financial/number fields
CREATE OR REPLACE FUNCTION public.guard_locked_quick_document()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_locked THEN
      RAISE EXCEPTION 'LOCKED_DOCUMENT_CANNOT_BE_DELETED';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_locked THEN
    IF NEW.doc_number IS DISTINCT FROM OLD.doc_number
       OR NEW.doc_kind IS DISTINCT FROM OLD.doc_kind
       OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
       OR NEW.lines_json IS DISTINCT FROM OLD.lines_json
       OR NEW.subtotal_ht_cents IS DISTINCT FROM OLD.subtotal_ht_cents
       OR NEW.vat_total_cents IS DISTINCT FROM OLD.vat_total_cents
       OR NEW.total_cents IS DISTINCT FROM OLD.total_cents
       OR NEW.client_name IS DISTINCT FROM OLD.client_name
       OR NEW.client_email IS DISTINCT FROM OLD.client_email
    THEN
      RAISE EXCEPTION 'LOCKED_DOCUMENT_IMMUTABLE';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quick_documents_lock ON public.quick_documents;
CREATE TRIGGER trg_quick_documents_lock
  BEFORE UPDATE OR DELETE ON public.quick_documents
  FOR EACH ROW EXECUTE FUNCTION public.guard_locked_quick_document();

-- Update bootstrap_workspace to populate new v2 defaults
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
    reporting_currency, reply_to_email, response_notification_email,
    reminder_timezone, trial_ends_at, inbound_webhook_secret
  )
  VALUES (
    auth.uid(), trim(p_company_name), trim(p_company_name), p_country_code, p_default_locale,
    p_currency, trim(p_reply_to_email), trim(p_reply_to_email),
    p_timezone, now() + interval '14 days', encode(extensions.gen_random_bytes(24), 'hex')
  )
  RETURNING id INTO v_ws_id;

  INSERT INTO public.playbooks (workspace_id, name, playbook_type, automation_mode, is_enabled, daily_send_cap, max_attempts, cadence_days, require_unsubscribe_footer)
  VALUES
    (v_ws_id, 'Impayés & échéances', 'INVOICE_RECOVERY', 'COPILOT', true, 5, 5, ARRAY[-3, 0, 7, 15, 30], false),
    (v_ws_id, 'Devis dormants', 'QUOTE_FOLLOWUP', 'COPILOT', true, 4, 3, ARRAY[3, 7, 14], false),
    (v_ws_id, 'Prospection / Leads', 'OUTBOUND_LEAD', 'MANUAL', false, 3, 3, ARRAY[3, 7, 14], true),
    (v_ws_id, 'Suivi post-appel', 'CALL_FOLLOWUP', 'COPILOT', false, 3, 3, ARRAY[1, 5, 12], true),
    (v_ws_id, 'Réactivation clients', 'CLIENT_REACTIVATION', 'MANUAL', false, 5, 2, ARRAY[90, 180], true)
  ON CONFLICT (workspace_id, playbook_type) DO NOTHING;

  v_alias := 'suivi-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) || '@in.avelonn.com';

  INSERT INTO public.integrations (workspace_id, provider, display_name, status, inbound_alias_email)
  VALUES
    (v_ws_id, 'INBOUND_EMAIL', 'Transfert email / BCC', 'ACTIVE', v_alias),
    (v_ws_id, 'WEBHOOK', 'Make / Zapier', 'INACTIVE', NULL),
    (v_ws_id, 'TIIME', 'Tiime', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'PENNYLANE', 'Pennylane', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'QUICKBOOKS', 'QuickBooks', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'STRIPE', 'Stripe', 'INACTIVE', NULL)
  ON CONFLICT (workspace_id, provider) DO NOTHING;

  RETURN v_ws_id;
END;
$$;
