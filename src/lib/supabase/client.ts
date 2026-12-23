import { createBrowserClient } from '@supabase/ssr';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';

export function isSupabaseClientConfigured(overrideUrl?: string, overrideKey?: string): boolean {
  return Boolean(resolveSupabasePublicUrl(overrideUrl) && resolveSupabasePublicKey(overrideKey));
}

export function createClient(overrideUrl?: string, overrideKey?: string) {
  const url = resolveSupabasePublicUrl(overrideUrl);
  const key = resolveSupabasePublicKey(overrideKey);
  if (!url || !key) {
    throw new Error('Supabase public environment variables are not configured.');
  }
  return createBrowserClient(url, key);
}
