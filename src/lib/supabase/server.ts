import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';

export function isSupabaseConfigured(): boolean {
  return Boolean(resolveSupabasePublicUrl() && resolveSupabasePublicKey());
}

export async function createClient() {
  const url = resolveSupabasePublicUrl();
  const key = resolveSupabasePublicKey();
  if (!url || !key) {
    throw new Error('Supabase environment variables are not configured.');
  }

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, {
              ...options,
              sameSite: options?.sameSite ?? 'lax',
              secure: options?.secure ?? (process.env.NODE_ENV === 'production'),
            });
          });
        } catch {
          // Called from Server Component where cookie mutation is ignored
        }
      },
    },
  });
}
