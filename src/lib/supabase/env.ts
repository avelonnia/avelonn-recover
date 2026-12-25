function normalizeEnv(value: string | undefined): string {
  return (value ?? '').trim().replace(/^["']|["']$/g, '');
}

interface RuntimePublicSupabaseConfig {
  url?: string;
  key?: string;
}

function getRuntimeWindowConfig(): RuntimePublicSupabaseConfig | null {
  try {
    const win = (
      globalThis as { window?: { __AVELONN_SUPABASE__?: RuntimePublicSupabaseConfig } }
    ).window;
    return win?.__AVELONN_SUPABASE__ ?? null;
  } catch {
    return null;
  }
}

function isPlaceholder(value: string): boolean {
  if (!value || value.length < 20) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes('colle_ici') ||
    lower.includes('votre-cle') ||
    lower.includes('your_') ||
    lower.includes('example') ||
    lower.includes('xxxx.supabase.co') ||
    lower.includes('chaine-aleatoire') ||
    value.includes('...')
  );
}

function isValidUrl(value: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    (lower.startsWith('https://') || lower.startsWith('http://')) &&
    !lower.includes('xxxx.supabase.co') &&
    !lower.includes('colle_ici') &&
    !lower.includes('your_') &&
    !lower.includes('example.com')
  );
}

export function extractSupabaseProjectRef(url: string): string | null {
  const clean = normalizeEnv(url);
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    const match = parsed.hostname.match(/^([a-z0-9-]+)\.supabase\.(?:co|in|net)$/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    if (typeof atob === 'function') {
      return atob(padded);
    }
    return null;
  } catch {
    return null;
  }
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  if (!token || token.includes('...')) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) return null;
  const decoded = decodeBase64Url(parts[1]);
  if (!decoded) return null;
  try {
    const parsed: unknown = JSON.parse(decoded);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidPublicKey(key: string, expectedRef?: string | null): boolean {
  const clean = normalizeEnv(key);
  if (isPlaceholder(clean)) return false;
  if (clean.startsWith('sb_secret_')) return false;
  if (clean.startsWith('sb_publishable_')) {
    return clean.length >= 24;
  }
  const payload = decodeJwtPayload(clean);
  if (!payload || payload.role !== 'anon') return false;
  if (expectedRef && typeof payload.ref === 'string') {
    return payload.ref.toLowerCase() === expectedRef.toLowerCase();
  }
  return true;
}

export function isValidServiceRoleKey(key: string, expectedRef?: string | null): boolean {
  const clean = normalizeEnv(key);
  if (isPlaceholder(clean)) return false;
  if (clean.startsWith('sb_publishable_')) return false;
  if (clean.startsWith('sb_secret_')) {
    return clean.length >= 24;
  }
  const payload = decodeJwtPayload(clean);
  if (!payload || payload.role !== 'service_role') return false;
  if (expectedRef && typeof payload.ref === 'string') {
    return payload.ref.toLowerCase() === expectedRef.toLowerCase();
  }
  return true;
}

function getCandidatePublicKeys(overrideKey?: string): string[] {
  const winCfg = getRuntimeWindowConfig();
  const rawList = [
    overrideKey,
    winCfg?.key,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    process.env.SUPABASE_ANON_KEY,
    process.env.SUPABASE_PUBLISHABLE_KEY,
  ];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const raw of rawList) {
    const clean = normalizeEnv(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      keys.push(clean);
    }
  }
  return keys;
}

function getCandidateUrls(overrideUrl?: string, candidateKeys?: string[]): string[] {
  const winCfg = getRuntimeWindowConfig();
  const projectRef = normalizeEnv(process.env.SUPABASE_PROJECT_REF);
  const projectRefUrl =
    projectRef && /^[a-z0-9-]+$/i.test(projectRef) ? `https://${projectRef}.supabase.co` : '';

  const derivedFromKeys: string[] = [];
  for (const key of candidateKeys ?? []) {
    const payload = decodeJwtPayload(key);
    if (payload?.role === 'anon' && typeof payload.ref === 'string' && /^[a-z0-9-]+$/i.test(payload.ref)) {
      derivedFromKeys.push(`https://${payload.ref.toLowerCase()}.supabase.co`);
    }
  }

  const rawList = [
    overrideUrl,
    winCfg?.url,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_URL,
    projectRefUrl,
    ...derivedFromKeys,
  ];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const raw of rawList) {
    const clean = normalizeEnv(raw);
    if (isValidUrl(clean) && !seen.has(clean)) {
      seen.add(clean);
      urls.push(clean);
    }
  }
  return urls;
}

export function resolveSupabasePublicConfig(
  overrideUrl?: string,
  overrideKey?: string
): { url: string; key: string } {
  const keys = getCandidatePublicKeys(overrideKey);
  const urls = getCandidateUrls(overrideUrl, keys);

  if (urls.length === 0) {
    const fallbackKey = keys.find((k) => isValidPublicKey(k, null)) ?? '';
    return { url: '', key: fallbackKey };
  }

  // Prefer an exact ref match between URL and anon JWT payload first
  for (const url of urls) {
    const ref = extractSupabaseProjectRef(url);
    if (!ref) continue;
    for (const key of keys) {
      const payload = decodeJwtPayload(key);
      if (
        payload?.role === 'anon' &&
        typeof payload.ref === 'string' &&
        payload.ref.toLowerCase() === ref &&
        isValidPublicKey(key, ref)
      ) {
        return { url, key };
      }
    }
  }

  // Next accept any valid public key (e.g. sb_publishable_* or matching JWT without ref)
  for (const url of urls) {
    const ref = extractSupabaseProjectRef(url);
    for (const key of keys) {
      if (isValidPublicKey(key, ref)) {
        return { url, key };
      }
    }
  }

  return { url: urls[0], key: '' };
}

export function resolveSupabasePublicUrl(overrideUrl?: string, overrideKey?: string): string {
  return resolveSupabasePublicConfig(overrideUrl, overrideKey).url;
}

export function resolveSupabasePublicKey(overrideKey?: string, overrideUrl?: string): string {
  return resolveSupabasePublicConfig(overrideUrl, overrideKey).key;
}

export function resolveSupabaseServiceRoleKeys(overrideUrl?: string): string[] {
  const url = resolveSupabasePublicUrl(overrideUrl);
  const expectedRef = extractSupabaseProjectRef(url);
  const rawList = [
    process.env.SUPABASE_SECRET_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ];
  const seen = new Set<string>();
  const validKeys: string[] = [];
  for (const raw of rawList) {
    const clean = normalizeEnv(raw);
    if (clean && !seen.has(clean) && isValidServiceRoleKey(clean, expectedRef)) {
      seen.add(clean);
      validKeys.push(clean);
    }
  }
  return validKeys;
}

export function resolveSupabaseServiceRoleKey(overrideUrl?: string): string {
  return resolveSupabaseServiceRoleKeys(overrideUrl)[0] ?? '';
}
