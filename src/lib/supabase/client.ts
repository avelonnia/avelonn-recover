import { createBrowserClient } from '@supabase/ssr';

function normalizeEnv(value: string | undefined): string {
  return (value ?? '').trim().replace(/^["']|["']$/g, '');
}

export function isSupabaseClientConfigured(overrideUrl?: string, overrideKey?: string): boolean {
  const url = normalizeEnv(overrideUrl || process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = normalizeEnv(
    overrideKey ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
  return Boolean(
    url &&
      key &&
      (url.startsWith('https://') || url.startsWith('http://')) &&
      !url.includes('xxxx.supabase.co') &&
      !url.includes('COLLE_ICI') &&
      !key.includes('COLLE_ICI')
  );
}

export function createClient(overrideUrl?: string, overrideKey?: string) {
  const url = normalizeEnv(overrideUrl || process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = normalizeEnv(
    overrideKey ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
  if (!url || !key) {
    throw new Error('Supabase public environment variables are not configured.');
  }
  return createBrowserClient(url, key);
}
