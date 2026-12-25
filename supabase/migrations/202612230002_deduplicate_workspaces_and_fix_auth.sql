-- Avelonn Recover — Nettoyage idempotent des doublons workspaces & normalisation auth.users
-- Ne supprime aucune donnée client : seuls les workspaces strictement vides et en doublon sont retirés.

-- 1. Normaliser les colonnes token éventuellement NULL dans auth.users
UPDATE auth.users
SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, '')
WHERE confirmation_token IS NULL
   OR recovery_token IS NULL
   OR email_change_token_new IS NULL
   OR email_change IS NULL;

-- 2. S'assurer que les colonnes de suivi onboarding/Stripe existent bien
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;

-- 3. Fusionner les métadonnées actives et supprimer uniquement les doublons strictement vides
DO $$
DECLARE
  r_owner record;
  v_keep_id uuid;
  v_dup record;
  v_data_count integer;
  v_has_distinct_sub boolean;
BEGIN
  FOR r_owner IN
    SELECT owner_id
    FROM public.workspaces
    GROUP BY owner_id
    HAVING count(*) > 1
  LOOP
    SELECT w.id INTO v_keep_id
    FROM public.workspaces w
    ORDER BY
      (w.owner_id = r_owner.owner_id) DESC,
      (
        (SELECT count(*) FROM public.receivables r WHERE r.workspace_id = w.id) +
        (SELECT count(*) FROM public.contacts c WHERE c.workspace_id = w.id) +
        (SELECT count(*) FROM public.quick_documents q WHERE q.workspace_id = w.id)
      ) DESC,
      CASE WHEN w.stripe_subscription_status IN ('active', 'trialing') THEN 100 ELSE 0 END DESC,
      CASE WHEN w.plan_tier = 'PRO' THEN 60 WHEN w.plan_tier = 'SOLO' THEN 50 ELSE 0 END DESC,
      CASE WHEN w.onboarding_completed THEN 15 ELSE 0 END DESC,
      w.created_at ASC
    LIMIT 1;

    FOR v_dup IN
      SELECT *
      FROM public.workspaces
      WHERE owner_id = r_owner.owner_id
        AND id <> v_keep_id
    LOOP
      -- Copier les infos Stripe actives d'un doublon vers le workspace principal si absentes
      UPDATE public.workspaces target
      SET
        plan_tier = CASE
          WHEN target.plan_tier = 'TRIAL' AND v_dup.plan_tier IN ('SOLO', 'PRO') THEN v_dup.plan_tier
          ELSE target.plan_tier
        END,
        stripe_subscription_status = COALESCE(
          NULLIF(target.stripe_subscription_status, ''),
          v_dup.stripe_subscription_status
        ),
        stripe_customer_id = COALESCE(target.stripe_customer_id, v_dup.stripe_customer_id),
        stripe_subscription_id = COALESCE(target.stripe_subscription_id, v_dup.stripe_subscription_id)
      WHERE target.id = v_keep_id
        AND (
          v_dup.stripe_subscription_status IN ('active', 'trialing')
          OR (v_dup.stripe_customer_id IS NOT NULL AND target.stripe_customer_id IS NULL)
        );

      SELECT (
        (SELECT count(*) FROM public.receivables r WHERE r.workspace_id = v_dup.id) +
        (SELECT count(*) FROM public.contacts c WHERE c.workspace_id = v_dup.id) +
        (SELECT count(*) FROM public.quick_documents q WHERE q.workspace_id = v_dup.id)
      ) INTO v_data_count;

      v_has_distinct_sub := v_dup.stripe_subscription_id IS NOT NULL
        AND v_dup.stripe_subscription_id IS DISTINCT FROM (
          SELECT stripe_subscription_id FROM public.workspaces WHERE id = v_keep_id
        );

      IF v_data_count = 0 AND NOT v_has_distinct_sub THEN
        DELETE FROM public.workspaces WHERE id = v_dup.id;
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- 4. Garantir l'accès PRO / active / onboarded pour le compte fondateur avelonnia.bf@gmail.com
UPDATE public.workspaces w
SET
  plan_tier = 'PRO',
  stripe_subscription_status = 'active',
  onboarding_completed = true,
  onboarding_completed_at = COALESCE(w.onboarding_completed_at, now()),
  trial_ends_at = NULL,
  updated_at = now()
FROM auth.users u
WHERE w.owner_id = u.id
  AND lower(u.email) = lower('avelonnia.bf@gmail.com');
