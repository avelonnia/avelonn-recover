import 'server-only';
import { z } from 'zod';

const serverEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  RESEND_API_KEY: z.string().min(10),
  RESEND_FROM_EMAIL: z.string().min(5),
  RESEND_WEBHOOK_SECRET: z.string().min(10),
  INBOUND_WEBHOOK_SECRET: z.string().min(16),
  CRON_SECRET: z.string().min(24),
  UNSUBSCRIBE_SECRET: z.string().min(24),
  VISION_PROVIDER: z.enum(['gemini', 'openai']).default('gemini'),
  VISION_MODEL: z.string().min(3),
  VISION_API_KEY: z.string().min(10),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(10).optional(),
  STRIPE_SECRET_KEY: z.string().min(10).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(10).optional(),
  STRIPE_PRICE_SOLO_MONTHLY: z.string().min(6).optional(),
  STRIPE_PRICE_PRO_MONTHLY: z.string().min(6).optional(),
  STRIPE_PRICE_SOLO_YEARLY: z.string().min(6).optional(),
  STRIPE_PRICE_PRO_YEARLY: z.string().min(6).optional(),
  CREDENTIALS_ENCRYPTION_KEY: z.string().min(16).optional(),
});

let cachedEnv: z.infer<typeof serverEnvSchema> | null = null;

export function getServerEnv() {
  if (!cachedEnv) {
    cachedEnv = serverEnvSchema.parse(process.env);
  }
  return cachedEnv;
}
