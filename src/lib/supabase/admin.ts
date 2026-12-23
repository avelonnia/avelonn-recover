import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { resolveSupabasePublicUrl, resolveSupabaseServiceRoleKey } from '@/lib/supabase/env';

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(resolveSupabasePublicUrl() && resolveSupabaseServiceRoleKey());
}

export function createSupabaseAdmin() {
  const url = resolveSupabasePublicUrl();
  const key = resolveSupabaseServiceRoleKey();
  if (!url || !key) {
    throw new Error('Supabase admin environment variables are not configured.');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
