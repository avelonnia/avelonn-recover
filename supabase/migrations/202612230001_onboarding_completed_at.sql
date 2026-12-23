-- Idempotent migration: add onboarding_completed & onboarding_completed_at to public.workspaces
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;

-- Backfill onboarding_completed_at for workspaces that already completed onboarding
UPDATE public.workspaces
SET onboarding_completed_at = COALESCE(onboarding_completed_at, updated_at, created_at, now())
WHERE onboarding_completed = true
  AND onboarding_completed_at IS NULL;
