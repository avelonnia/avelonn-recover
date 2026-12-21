import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { getServerEnv } from '@/lib/env';

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  const env = getServerEnv();
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) return null;
  redisClient = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });
  return redisClient;
}

export async function checkRateLimit(bucket: string, identifier: string, maxRequests: number, windowStr: '1 m' | '10 m' | '1 h') {
  const redis = getRedis();
  if (!redis) return { allowed: true, remaining: maxRequests };

  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(maxRequests, windowStr),
    prefix: `avelonn:${bucket}`,
  });

  const res = await limiter.limit(identifier);
  return { allowed: res.success, remaining: res.remaining };
}
