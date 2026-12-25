import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  resolveSupabasePublicUrl,
  resolveSupabaseServiceRoleKey,
  resolveSupabaseServiceRoleKeys,
} from '@/lib/supabase/env';

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(resolveSupabasePublicUrl() && resolveSupabaseServiceRoleKey());
}

export function getSupabaseAdminClients(): SupabaseClient[] {
  const url = resolveSupabasePublicUrl();
  if (!url) return [];
  const keys = resolveSupabaseServiceRoleKeys();
  return keys.map((key) =>
    createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  );
}

export function createSupabaseAdmin(): SupabaseClient {
  const url = resolveSupabasePublicUrl();
  const key = resolveSupabaseServiceRoleKey();
  if (!url || !key) {
    throw new Error('Supabase admin environment variables are not configured.');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Returns the verified admin client when configured, otherwise the caller's SSR client.
 * Callers MUST authenticate with supabase.auth.getUser() first and ALWAYS scope queries
 * by .eq('owner_id', user.id) or .eq('workspace_id', workspace.id).
 */
export function getBestDbClient(fallback: SupabaseClient): SupabaseClient {
  if (!isSupabaseAdminConfigured()) return fallback;
  try {
    return createSupabaseAdmin();
  } catch {
    return fallback;
  }
}
