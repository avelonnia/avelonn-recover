-- Avelonn Recover v6 Migration
-- Custom workspace brand colors & surface style

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS brand_primary_color text DEFAULT '#6E52F5',
  ADD COLUMN IF NOT EXISTS brand_secondary_color text DEFAULT '#111018',
  ADD COLUMN IF NOT EXISTS brand_surface_style text DEFAULT 'ARCHITECTURAL';
