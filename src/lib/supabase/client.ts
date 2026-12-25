import { createBrowserClient } from '@supabase/ssr';
import { resolveSupabasePublicConfig } from '@/lib/supabase/env';

export function isSupabaseClientConfigured(overrideUrl?: string, overrideKey?: string): boolean {
  const { url, key } = resolveSupabasePublicConfig(overrideUrl, overrideKey);
  return Boolean(url && key);
}

export function createClient(overrideUrl?: string, overrideKey?: string) {
  const { url, key } = resolveSupabasePublicConfig(overrideUrl, overrideKey);
  if (!url || !key) {
    throw new Error('Supabase public environment variables are not configured.');
  }
  return createBrowserClient(url, key);
}
