import 'server-only';
import { getAppUrl } from '@/lib/app-url';
import {
  resolveSupabasePublicKey,
  resolveSupabasePublicUrl,
  resolveSupabaseServiceRoleKey,
} from '@/lib/supabase/env';

function cleanEnv(val: string | undefined, fallback = ''): string {
  const s = (val ?? '').trim().replace(/^["']|["']$/g, '');
  if (!s || s.includes('COLLE_ICI')) return fallback;
  return s;
}

export interface ServerEnv {
  NEXT_PUBLIC_APP_URL: string;
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
  RESEND_WEBHOOK_SECRET: string;
  INBOUND_WEBHOOK_SECRET: string;
  CRON_SECRET: string;
  UNSUBSCRIBE_SECRET: string;
  VISION_PROVIDER: 'gemini' | 'openai';
  VISION_MODEL: string;
  VISION_API_KEY: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_SOLO_MONTHLY?: string;
  STRIPE_PRICE_PRO_MONTHLY?: string;
  STRIPE_PRICE_SOLO_YEARLY?: string;
  STRIPE_PRICE_PRO_YEARLY?: string;
  CREDENTIALS_ENCRYPTION_KEY?: string;
}

export function getServerEnv(): ServerEnv {
  const providerRaw = cleanEnv(process.env.VISION_PROVIDER, 'gemini').toLowerCase();
  const visionProvider: 'gemini' | 'openai' = providerRaw === 'openai' ? 'openai' : 'gemini';

  return {
    NEXT_PUBLIC_APP_URL: getAppUrl(),
    NEXT_PUBLIC_SUPABASE_URL: resolveSupabasePublicUrl(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: resolveSupabasePublicKey(),
    SUPABASE_SERVICE_ROLE_KEY: resolveSupabaseServiceRoleKey(),
    RESEND_API_KEY: cleanEnv(process.env.RESEND_API_KEY),
    RESEND_FROM_EMAIL: cleanEnv(process.env.RESEND_FROM_EMAIL, 'Avelonn Recover <relances@avelonn.com>'),
    RESEND_WEBHOOK_SECRET: cleanEnv(process.env.RESEND_WEBHOOK_SECRET),
    INBOUND_WEBHOOK_SECRET: cleanEnv(process.env.INBOUND_WEBHOOK_SECRET),
    CRON_SECRET: cleanEnv(process.env.CRON_SECRET),
    UNSUBSCRIBE_SECRET: cleanEnv(process.env.UNSUBSCRIBE_SECRET),
    VISION_PROVIDER: visionProvider,
    VISION_MODEL: cleanEnv(process.env.VISION_MODEL, visionProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'),
    VISION_API_KEY: cleanEnv(process.env.VISION_API_KEY),
    UPSTASH_REDIS_REST_URL: cleanEnv(process.env.UPSTASH_REDIS_REST_URL) || undefined,
    UPSTASH_REDIS_REST_TOKEN: cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN) || undefined,
    STRIPE_SECRET_KEY: cleanEnv(process.env.STRIPE_SECRET_KEY) || undefined,
    STRIPE_WEBHOOK_SECRET: cleanEnv(process.env.STRIPE_WEBHOOK_SECRET) || undefined,
    STRIPE_PRICE_SOLO_MONTHLY: cleanEnv(process.env.STRIPE_PRICE_STANDARD_MONTHLY || process.env.STRIPE_PRICE_SOLO_MONTHLY) || undefined,
    STRIPE_PRICE_PRO_MONTHLY: cleanEnv(process.env.STRIPE_PRICE_PRO_MONTHLY) || undefined,
    STRIPE_PRICE_SOLO_YEARLY: cleanEnv(process.env.STRIPE_PRICE_STANDARD_YEARLY || process.env.STRIPE_PRICE_SOLO_YEARLY) || undefined,
    STRIPE_PRICE_PRO_YEARLY: cleanEnv(process.env.STRIPE_PRICE_PRO_YEARLY) || undefined,
    CREDENTIALS_ENCRYPTION_KEY: cleanEnv(process.env.CREDENTIALS_ENCRYPTION_KEY) || undefined,
  };
}
