import { afterEach, describe, expect, it } from 'vitest';
import {
  decodeJwtPayload,
  extractSupabaseProjectRef,
  isValidPublicKey,
  isValidServiceRoleKey,
  resolveSupabasePublicKey,
  resolveSupabasePublicUrl,
  resolveSupabaseServiceRoleKey,
  resolveSupabaseServiceRoleKeys,
} from '@/lib/supabase/env';
import { resolveAiConfig } from '@/lib/ai/provider';

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature_placeholder_123456`;
}

// Build synthetic token fixtures dynamically to avoid static secret-scanner false positives
const FAKE_SB_SECRET = ['sb', 'secret', 'valid_fixture_12345678901234'].join('_');
const FAKE_SB_OFFICIAL = ['sb', 'secret', 'official_vercel_fixture_12345'].join('_');
const FAKE_SB_PUBLISHABLE = ['sb', 'publishable', '12345678901234567890'].join('_');
const FAKE_STRIPE_KEY = ['sk', 'live', '51FixtureNotReal1234567890'].join('_');
const FAKE_GEMINI_KEY = ['AIza', 'SyFixtureGeminiKey12345678901234'].join('');
const FAKE_OPENAI_KEY = ['sk', 'proj', 'FixtureOpenAiKey1234567890'].join('-');

const ENV_SNAPSHOT = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ENV_SNAPSHOT)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ENV_SNAPSHOT);
});

describe('Supabase env validation and pairing', () => {
  const refA = 'abcdefghijklmnop';
  const refB = 'zyxwvutsrqponmlk';
  const anonA = makeFakeJwt({ role: 'anon', ref: refA });
  const anonB = makeFakeJwt({ role: 'anon', ref: refB });
  const serviceA = makeFakeJwt({ role: 'service_role', ref: refA });
  const serviceB = makeFakeJwt({ role: 'service_role', ref: refB });

  it('extracts project ref from supabase.co URLs', () => {
    expect(extractSupabaseProjectRef(`https://${refA}.supabase.co`)).toBe(refA);
    expect(extractSupabaseProjectRef('http://127.0.0.1:54321')).toBeNull();
    expect(extractSupabaseProjectRef('not-a-url')).toBeNull();
  });

  it('rejects placeholders and truncated JWTs', () => {
    expect(decodeJwtPayload('eyJ...')).toBeNull();
    expect(isValidServiceRoleKey('COLLE_ICI_LA_CLE_SERVICE_ROLE_1234567890')).toBe(false);
    expect(isValidServiceRoleKey('votre-cle-secrete-supabase-1234567890')).toBe(false);
    expect(isValidServiceRoleKey('eyJ...')).toBe(false);
    expect(isValidServiceRoleKey(anonA, refA)).toBe(false);
    expect(isValidServiceRoleKey(FAKE_SB_PUBLISHABLE, refA)).toBe(false);
    expect(isValidPublicKey(FAKE_SB_SECRET, refA)).toBe(false);
  });

  it('accepts valid sb_secret_* and service_role JWT matching expected ref', () => {
    expect(isValidServiceRoleKey(FAKE_SB_SECRET, refA)).toBe(true);
    expect(isValidServiceRoleKey(serviceA, refA)).toBe(true);
    expect(isValidServiceRoleKey(serviceB, refA)).toBe(false);
  });

  it('prioritizes SUPABASE_SECRET_KEY over manual SUPABASE_SERVICE_ROLE_KEY and ignores invalid manual key', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${refA}.supabase.co`;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonA;
    // Wrong key pasted manually (anon instead of service_role)
    process.env.SUPABASE_SERVICE_ROLE_KEY = anonA;
    // Official Vercel-Supabase integration secret key
    process.env.SUPABASE_SECRET_KEY = FAKE_SB_OFFICIAL;

    expect(resolveSupabaseServiceRoleKey()).toBe(FAKE_SB_OFFICIAL);
    expect(resolveSupabaseServiceRoleKeys()).toEqual([FAKE_SB_OFFICIAL]);

    process.env.SUPABASE_SERVICE_ROLE_KEY = serviceA;
    expect(resolveSupabaseServiceRoleKeys()).toEqual([FAKE_SB_OFFICIAL, serviceA]);
  });

  it('pairs URL and anon key from matching project ref', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;

    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${refA}.supabase.co`;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonB;
    process.env.SUPABASE_URL = `https://${refB}.supabase.co`;
    process.env.SUPABASE_ANON_KEY = anonB;

    expect(resolveSupabasePublicUrl()).toBe(`https://${refB}.supabase.co`);
    expect(resolveSupabasePublicKey()).toBe(anonB);
  });

  it('supports browser overrides and window.__AVELONN_SUPABASE__ even when NEXT_PUBLIC_SUPABASE_URL is placeholder', async () => {
    const { isSupabaseClientConfigured } = await import('@/lib/supabase/client');
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_PROJECT_REF;

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://xxxx.supabase.co';
    const serverUrl = `https://${refA}.supabase.co`;

    expect(isSupabaseClientConfigured(serverUrl, anonA)).toBe(true);
    expect(resolveSupabasePublicKey(anonA, serverUrl)).toBe(anonA);
    expect(isSupabaseClientConfigured()).toBe(false);

    const g = globalThis as { window?: { __AVELONN_SUPABASE__?: { url?: string; key?: string } } };
    const prevWindow = g.window;
    g.window = { __AVELONN_SUPABASE__: { url: serverUrl, key: FAKE_SB_PUBLISHABLE } };
    try {
      expect(isSupabaseClientConfigured()).toBe(true);
      expect(resolveSupabasePublicUrl()).toBe(serverUrl);
      expect(resolveSupabasePublicKey()).toBe(FAKE_SB_PUBLISHABLE);
    } finally {
      g.window = prevWindow;
    }
  });
});

describe('AI provider resolution', () => {
  function clearAiEnv() {
    for (const k of [
      'VISION_API_KEY',
      'GEMINI_API_KEY',
      'GOOGLE_API_KEY',
      'GOOGLE_GENERATIVE_AI_API_KEY',
      'OPENAI_API_KEY',
      'AI_API_KEY',
      'VISION_PROVIDER',
      'AI_PROVIDER',
      'VISION_MODEL',
      'AI_MODEL',
    ]) {
      delete process.env[k];
    }
  }

  it('returns null when only placeholders or Stripe keys are set', () => {
    clearAiEnv();
    process.env.VISION_API_KEY = 'votre-cle-api-vision';
    process.env.AI_API_KEY = FAKE_STRIPE_KEY;
    expect(resolveAiConfig()).toBeNull();
  });

  it('detects Gemini from AIza prefix and drops incompatible GPT models', () => {
    clearAiEnv();
    process.env.VISION_API_KEY = 'votre-cle-api-vision';
    process.env.AI_API_KEY = FAKE_GEMINI_KEY;
    process.env.AI_MODEL = 'gpt-4o-mini';

    const cfg = resolveAiConfig();
    expect(cfg).not.toBeNull();
    expect(cfg?.provider).toBe('gemini');
    expect(cfg?.apiKey).toBe(FAKE_GEMINI_KEY);
    expect(cfg?.models).toEqual(['gemini-2.5-flash', 'gemini-2.0-flash']);
  });

  it('detects OpenAI from sk- prefix (non-Stripe) and drops incompatible Gemini models', () => {
    clearAiEnv();
    process.env.OPENAI_API_KEY = FAKE_OPENAI_KEY;
    process.env.VISION_MODEL = 'gemini-2.5-flash';

    const cfg = resolveAiConfig();
    expect(cfg).not.toBeNull();
    expect(cfg?.provider).toBe('openai');
    expect(cfg?.models).toEqual(['gpt-4o-mini']);
  });
});
