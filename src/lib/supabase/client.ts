import { createBrowserClient } from '@supabase/ssr';

function normalizeEnv(value: string | undefined): string {
  return (value ?? '').trim().replace(/^["']|["']$/g, '');
}

export function isSupabaseClientConfigured(): boolean {
  const url = normalizeEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = normalizeEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return Boolean(
    url &&
      key &&
      (url.startsWith('https://') || url.startsWith('http://')) &&
      !url.includes('xxxx.supabase.co')
  );
}

export function createClient() {
  const url = normalizeEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = normalizeEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !key) {
    throw new Error('Supabase public environment variables are not configured.');
  }
  return createBrowserClient(url, key);
}
