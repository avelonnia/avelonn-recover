function normalizeEnv(value: string | undefined): string {
  return (value ?? '').trim().replace(/^["']|["']$/g, '');
}

function isValidUrl(value: string): boolean {
  return (
    Boolean(value) &&
    (value.startsWith('https://') || value.startsWith('http://')) &&
    !value.includes('xxxx.supabase.co') &&
    !value.includes('COLLE_ICI')
  );
}

function isValidKey(value: string): boolean {
  return (
    Boolean(value) &&
    !value.includes('COLLE_ICI') &&
    !value.includes('votre-cle') &&
    value.length > 16
  );
}

export function resolveSupabasePublicUrl(overrideUrl?: string): string {
  const candidates = [
    overrideUrl,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_URL,
  ];
  for (const raw of candidates) {
    const clean = normalizeEnv(raw);
    if (isValidUrl(clean)) return clean;
  }
  return '';
}

export function resolveSupabasePublicKey(overrideKey?: string): string {
  const candidates = [
    overrideKey,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    process.env.SUPABASE_ANON_KEY,
    process.env.SUPABASE_PUBLISHABLE_KEY,
  ];
  for (const raw of candidates) {
    const clean = normalizeEnv(raw);
    if (isValidKey(clean)) return clean;
  }
  return '';
}

export function resolveSupabaseServiceRoleKey(): string {
  const candidates = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SECRET_KEY,
  ];
  for (const raw of candidates) {
    const clean = normalizeEnv(raw);
    if (isValidKey(clean)) return clean;
  }
  return '';
}
