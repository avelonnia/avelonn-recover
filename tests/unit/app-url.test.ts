import { afterEach, describe, expect, it } from 'vitest';
import { getAppUrl } from '@/lib/app-url';

const ORIGINAL_ENV = {
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  VERCEL_URL: process.env.VERCEL_URL,
};

afterEach(() => {
  if (ORIGINAL_ENV.NEXT_PUBLIC_APP_URL === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL;
  } else {
    process.env.NEXT_PUBLIC_APP_URL = ORIGINAL_ENV.NEXT_PUBLIC_APP_URL;
  }
  if (ORIGINAL_ENV.VERCEL_PROJECT_PRODUCTION_URL === undefined) {
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  } else {
    process.env.VERCEL_PROJECT_PRODUCTION_URL = ORIGINAL_ENV.VERCEL_PROJECT_PRODUCTION_URL;
  }
  if (ORIGINAL_ENV.VERCEL_URL === undefined) {
    delete process.env.VERCEL_URL;
  } else {
    process.env.VERCEL_URL = ORIGINAL_ENV.VERCEL_URL;
  }
});

describe('getAppUrl', () => {
  it('prefers trusted incoming Vercel request host over placeholder app.avelonn.com', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.avelonn.com';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'avelonn-recover.vercel.app';

    const req = new Request('https://avelonn-recover.vercel.app/api/stripe/checkout', {
      headers: {
        'x-forwarded-host': 'avelonn-recover.vercel.app',
        'x-forwarded-proto': 'https',
      },
    });

    expect(getAppUrl(req)).toBe('https://avelonn-recover.vercel.app');
  });

  it('falls back to VERCEL_PROJECT_PRODUCTION_URL when NEXT_PUBLIC_APP_URL is placeholder without request', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.avelonn.com';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'avelonn-recover.vercel.app';

    expect(getAppUrl()).toBe('https://avelonn-recover.vercel.app');
  });

  it('returns http://localhost:3000 for local requests', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.avelonn.com';
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;

    const req = new Request('http://localhost:3000/api/stripe/checkout', {
      headers: { host: 'localhost:3000' },
    });

    expect(getAppUrl(req)).toBe('http://localhost:3000');
  });

  it('rejects untrusted spoofed x-forwarded-host headers', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.avelonn.com';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'avelonn-recover.vercel.app';

    const req = new Request('https://avelonn-recover.vercel.app/api/stripe/checkout', {
      headers: {
        'x-forwarded-host': 'attacker.evil.com',
        'x-forwarded-proto': 'https',
      },
    });

    expect(getAppUrl(req)).toBe('https://avelonn-recover.vercel.app');
  });
});
