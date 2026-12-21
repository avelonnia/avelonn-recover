-- Avelonn Recover v3 Migration
-- 7-day trial anti-abuse, demo_leads capture, email_connections (SMTP/Custom Domain/OAuth), onboarding email logs

-- 1. Workspaces trial columns (single source of truth = 7 calendar days)
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_used_at timestamptz;

UPDATE public.workspaces
SET
  trial_started_at = COALESCE(trial_started_at, created_at),
  trial_used_at = COALESCE(trial_used_at, created_at),
  trial_ends_at = COALESCE(
    CASE
      WHEN plan_tier = 'TRIAL' AND trial_ends_at > created_at + interval '7 days'
        THEN created_at + interval '7 days'
      ELSE trial_ends_at
    END,
    created_at + interval '7 days'
  );

-- 2. Anti-abuse registry on normalized email / company
CREATE TABLE IF NOT EXISTS public.trial_claims (
  email_normalized text PRIMARY KEY,
  company_fingerprint text,
  first_workspace_id uuid REFERENCES public.workspaces(id) ON DELETE SET NULL,
  trial_started_at timestamptz NOT NULL DEFAULT now(),
  trial_used_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.trial_claims ENABLE ROW LEVEL SECURITY;

-- 3. Idempotent log for J+1 / J+5 / J+7 trial onboarding emails
CREATE TABLE IF NOT EXISTS public.trial_onboarding_logs (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  step_key text NOT NULL CHECK (step_key IN ('DAY_1', 'DAY_5', 'DAY_7')),
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, step_key)
);

ALTER TABLE public.trial_onboarding_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS trial_onboarding_logs_select ON public.trial_onboarding_logs;
CREATE POLICY trial_onboarding_logs_select ON public.trial_onboarding_logs
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));

-- 4. Interactive demo lead capture
CREATE TABLE IF NOT EXISTS public.demo_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  company text,
  created_at timestamptz NOT NULL DEFAULT now(),
  converted_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'web',
  ip_hash text
);

CREATE INDEX IF NOT EXISTS idx_demo_leads_email ON public.demo_leads (lower(email), created_at DESC);
ALTER TABLE public.demo_leads ENABLE ROW LEVEL SECURITY;

-- 5. Multi-channel email sending connections (Platform / SMTP / Custom Domain / OAuth)
CREATE TABLE IF NOT EXISTS public.email_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES public.workspaces(id) ON DELETE CASCADE,
  channel_type text NOT NULL DEFAULT 'PLATFORM'
    CHECK (channel_type IN ('PLATFORM', 'SMTP', 'CUSTOM_DOMAIN', 'GOOGLE_OAUTH', 'MICROSOFT_OAUTH')),
  sender_email text,
  sender_name text,
  reply_to_email text,
  smtp_host text,
  smtp_port integer CHECK (smtp_port IS NULL OR (smtp_port BETWEEN 1 AND 65535)),
  smtp_secure boolean NOT NULL DEFAULT true,
  smtp_user text,
  smtp_password_encrypted text,
  oauth_access_token_encrypted text,
  oauth_refresh_token_encrypted text,
  oauth_expires_at timestamptz,
  custom_domain text,
  domain_status text NOT NULL DEFAULT 'PENDING' CHECK (domain_status IN ('PENDING', 'VERIFIED', 'ERROR')),
  dns_records_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_email_connections_updated ON public.email_connections;
CREATE TRIGGER trg_email_connections_updated
  BEFORE UPDATE ON public.email_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.email_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_connections_select ON public.email_connections;
DROP POLICY IF EXISTS email_connections_insert ON public.email_connections;
DROP POLICY IF EXISTS email_connections_update ON public.email_connections;
DROP POLICY IF EXISTS email_connections_delete ON public.email_connections;

CREATE POLICY email_connections_select ON public.email_connections
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY email_connections_insert ON public.email_connections
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY email_connections_update ON public.email_connections
  FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY email_connections_delete ON public.email_connections
  FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));

-- 6. Update bootstrap_workspace to apply 7-day trial + anti-abuse check + default PLATFORM channel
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
  v_user_email text;
  v_norm_email text;
  v_company_fp text;
  v_existing_claim public.trial_claims;
  v_already_claimed boolean := false;
  v_trial_start timestamptz;
  v_trial_end timestamptz;
  v_trial_used timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  SELECT id INTO v_ws_id FROM public.workspaces WHERE owner_id = auth.uid() LIMIT 1;
  IF v_ws_id IS NOT NULL THEN RETURN v_ws_id; END IF;

  SELECT lower(trim(email)) INTO v_user_email FROM auth.users WHERE id = auth.uid();
  v_norm_email := COALESCE(v_user_email, lower(trim(p_reply_to_email)));
  v_company_fp := regexp_replace(lower(trim(p_company_name)), '[^a-z0-9]', '', 'g');

  SELECT * INTO v_existing_claim
  FROM public.trial_claims
  WHERE email_normalized = v_norm_email
     OR (v_company_fp <> '' AND company_fingerprint = v_company_fp)
  LIMIT 1;

  v_already_claimed := FOUND;

  IF v_already_claimed THEN
    v_trial_start := v_existing_claim.trial_started_at;
    v_trial_used := v_existing_claim.trial_used_at;
    v_trial_end := v_existing_claim.trial_used_at;
  ELSE
    v_trial_start := now();
    v_trial_used := now();
    v_trial_end := now() + interval '7 days';
  END IF;

  INSERT INTO public.workspaces (
    owner_id, company_name, sender_name, country_code, default_locale,
    reporting_currency, reply_to_email, response_notification_email,
    reminder_timezone, trial_started_at, trial_ends_at, trial_used_at, inbound_webhook_secret
  )
  VALUES (
    auth.uid(), trim(p_company_name), trim(p_company_name), p_country_code, p_default_locale,
    p_currency, trim(p_reply_to_email), trim(p_reply_to_email),
    p_timezone, v_trial_start, v_trial_end, v_trial_used, encode(extensions.gen_random_bytes(24), 'hex')
  )
  RETURNING id INTO v_ws_id;

  IF NOT v_already_claimed THEN
    INSERT INTO public.trial_claims (email_normalized, company_fingerprint, first_workspace_id, trial_started_at, trial_used_at)
    VALUES (v_norm_email, NULLIF(v_company_fp, ''), v_ws_id, v_trial_start, v_trial_used)
    ON CONFLICT (email_normalized) DO NOTHING;
  END IF;

  INSERT INTO public.playbooks (workspace_id, name, playbook_type, automation_mode, is_enabled, daily_send_cap, max_attempts, cadence_days, require_unsubscribe_footer)
  VALUES
    (v_ws_id, 'Impayés & échéances', 'INVOICE_RECOVERY', 'COPILOT', true, 5, 5, ARRAY[-3, 0, 7, 15, 30], false),
    (v_ws_id, 'Devis dormants', 'QUOTE_FOLLOWUP', 'COPILOT', true, 4, 3, ARRAY[3, 7, 14], false),
    (v_ws_id, 'Prospection / Leads', 'OUTBOUND_LEAD', 'MANUAL', false, 3, 3, ARRAY[3, 7, 14], true),
    (v_ws_id, 'Suivi post-appel', 'CALL_FOLLOWUP', 'COPILOT', false, 2, 3, ARRAY[2, 7, 15], true),
    (v_ws_id, 'Réactivation clients', 'CLIENT_REACTIVATION', 'MANUAL', false, 1, 2, ARRAY[30, 90], true)
  ON CONFLICT (workspace_id, playbook_type) DO NOTHING;

  v_alias := 'suivi-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) || '@in.avelonn.com';

  INSERT INTO public.integrations (workspace_id, provider, display_name, status, inbound_alias_email)
  VALUES
    (v_ws_id, 'INBOUND_EMAIL', 'Transfert email / BCC', 'ACTIVE', v_alias),
    (v_ws_id, 'WEBHOOK', 'Webhooks Make / Zapier', 'INACTIVE', NULL),
    (v_ws_id, 'TIIME', 'Tiime', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'PENNYLANE', 'Pennylane', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'QUICKBOOKS', 'QuickBooks', 'PENDING_PARTNERSHIP', NULL),
    (v_ws_id, 'STRIPE', 'Stripe', 'INACTIVE', NULL)
  ON CONFLICT (workspace_id, provider) DO NOTHING;

  INSERT INTO public.email_connections (workspace_id, channel_type, sender_name, reply_to_email, is_active)
  VALUES (v_ws_id, 'PLATFORM', trim(p_company_name), trim(p_reply_to_email), true)
  ON CONFLICT (workspace_id) DO NOTHING;

  RETURN v_ws_id;
END;
$$;
