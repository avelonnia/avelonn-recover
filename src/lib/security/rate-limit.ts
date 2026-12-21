import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

let redisClient: Redis | null = null;
const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token || url.includes('...')) return null;
  redisClient = new Redis({ url, token });
  return redisClient;
}

function windowToMs(windowStr: '1 m' | '10 m' | '1 h'): number {
  if (windowStr === '1 m') return 60_000;
  if (windowStr === '10 m') return 600_000;
  return 3_600_000;
}

export async function checkRateLimit(
  bucket: string,
  identifier: string,
  maxRequests: number,
  windowStr: '1 m' | '10 m' | '1 h'
) {
  const redis = getRedis();
  if (!redis) {
    const now = Date.now();
    const key = `${bucket}:${identifier}`;
    const existing = memoryBuckets.get(key);
    if (!existing || now >= existing.resetAt) {
      memoryBuckets.set(key, { count: 1, resetAt: now + windowToMs(windowStr) });
      return { allowed: true, remaining: Math.max(0, maxRequests - 1) };
    }
    if (existing.count >= maxRequests) {
      return { allowed: false, remaining: 0 };
    }
    existing.count += 1;
    return { allowed: true, remaining: Math.max(0, maxRequests - existing.count) };
  }

  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(maxRequests, windowStr),
    prefix: `avelonn:${bucket}`,
  });

  const res = await limiter.limit(identifier);
  return { allowed: res.success, remaining: res.remaining };
}
