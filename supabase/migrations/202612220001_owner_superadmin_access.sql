-- Avelonn Recover — Accès Fondateur / Super-Admin (avelonnia.bf@gmail.com)
-- Crée ou met à jour le compte propriétaire avec tous les droits et l'abonnement Pro actif.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_user_id uuid;
  v_ws_id uuid;
  v_email text := 'avelonnia.bf@gmail.com';
  v_pass text := 'AvelonnF54)';
BEGIN
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE lower(email) = lower(v_email)
  LIMIT 1;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      v_email,
      crypt(v_pass, gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"],"role":"owner"}'::jsonb,
      '{"full_name":"Avelonn Fondateur","is_owner":true}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      ''
    );
  ELSE
    UPDATE auth.users
    SET
      encrypted_password = crypt(v_pass, gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role":"owner"}'::jsonb,
      raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"is_owner":true}'::jsonb,
      updated_at = now()
    WHERE id = v_user_id;
  END IF;

  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  )
  VALUES (
    gen_random_uuid(),
    v_user_id,
    jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true),
    'email',
    v_user_id::text,
    now(),
    now(),
    now()
  )
  ON CONFLICT DO NOTHING;

  SELECT id INTO v_ws_id
  FROM public.workspaces
  WHERE owner_id = v_user_id
  LIMIT 1;

  IF v_ws_id IS NULL THEN
    INSERT INTO public.workspaces (
      owner_id,
      company_name,
      country_code,
      default_locale,
      reporting_currency,
      reply_to_email,
      sender_name,
      plan_tier,
      stripe_subscription_status,
      trial_started_at,
      trial_ends_at,
      global_auto_send_enabled
    )
    VALUES (
      v_user_id,
      'Avelonn',
      'FR',
      'fr',
      'EUR',
      v_email,
      'Avelonn',
      'PRO',
      'active',
      now(),
      NULL,
      true
    )
    RETURNING id INTO v_ws_id;
  ELSE
    UPDATE public.workspaces
    SET
      plan_tier = 'PRO',
      stripe_subscription_status = 'active',
      trial_ends_at = NULL,
      updated_at = now()
    WHERE id = v_ws_id;
  END IF;

  INSERT INTO public.playbooks (workspace_id, playbook_type, name, description, is_enabled, automation_mode, daily_send_cap, max_followups, include_unsubscribe_link, escalate_to_call)
  VALUES
    (v_ws_id, 'INVOICE_RECOVERY', 'Impayés & échéances', 'Relances courtoises de factures échues', true, 'COPILOT', 500, 5, false, true),
    (v_ws_id, 'QUOTE_FOLLOWUP', 'Devis dormants', 'Suivi des devis envoyés sans réponse', true, 'COPILOT', 500, 3, false, false),
    (v_ws_id, 'OUTBOUND_LEAD', 'Prospection / Leads', 'Relances commerciales ciblées', false, 'MANUAL', 100, 4, true, false),
    (v_ws_id, 'CALL_FOLLOWUP', 'Suivi post-appel', 'Pense-bête après rendez-vous client', true, 'COPILOT', 100, 2, false, false),
    (v_ws_id, 'CLIENT_REACTIVATION', 'Réactivation clients', 'Reprendre contact avec d’anciens clients', false, 'MANUAL', 100, 2, true, false)
  ON CONFLICT DO NOTHING;
END $$;
