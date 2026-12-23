const PLACEHOLDER_HOSTS = new Set(['app.avelonn.com']);

function normalizeHost(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!cleaned || !/^[a-z0-9.-]+(?::\d+)?$/i.test(cleaned)) return null;
  return cleaned.toLowerCase();
}

function stripPort(host: string): string {
  return host.replace(/:\d+$/, '').toLowerCase();
}

function isLocalHost(host: string): boolean {
  const bare = stripPort(host);
  return bare === 'localhost' || bare === '127.0.0.1';
}

function isTrustedRequestHost(
  candidateHost: string,
  allowedHosts: Set<string>
): boolean {
  const bare = stripPort(candidateHost);
  if (isLocalHost(candidateHost)) return true;
  if (bare.endsWith('.vercel.app')) return true;
  return allowedHosts.has(bare) || allowedHosts.has(candidateHost);
}

export function getAppUrl(request?: Request): string {
  const prodHost = normalizeHost(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const vercelHost = normalizeHost(process.env.VERCEL_URL);
  const rawEnv = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || '';
  const envIsUsable =
    (rawEnv.startsWith('https://') || rawEnv.startsWith('http://')) &&
    !rawEnv.includes('COLLE_ICI');
  const envHost = envIsUsable ? normalizeHost(rawEnv) : null;
  const envIsPlaceholder = Boolean(envHost && PLACEHOLDER_HOSTS.has(stripPort(envHost)));

  const allowedHosts = new Set<string>();
  if (prodHost && !PLACEHOLDER_HOSTS.has(stripPort(prodHost))) {
    allowedHosts.add(prodHost);
    allowedHosts.add(stripPort(prodHost));
  }
  if (vercelHost && !PLACEHOLDER_HOSTS.has(stripPort(vercelHost))) {
    allowedHosts.add(vercelHost);
    allowedHosts.add(stripPort(vercelHost));
  }
  if (envHost && !envIsPlaceholder) {
    allowedHosts.add(envHost);
    allowedHosts.add(stripPort(envHost));
  }

  if (request) {
    const fwdHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const hdrHost = request.headers.get('host')?.trim();
    let urlHost: string | undefined;
    try {
      const parsed = new URL(request.url);
      urlHost = parsed.host;
    } catch {
      urlHost = undefined;
    }

    const reqHost = normalizeHost(fwdHost || hdrHost || urlHost);
    if (reqHost && !PLACEHOLDER_HOSTS.has(stripPort(reqHost)) && isTrustedRequestHost(reqHost, allowedHosts)) {
      const fwdProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
      const proto = isLocalHost(reqHost) ? (fwdProto === 'https' ? 'https' : 'http') : 'https';
      return `${proto}://${reqHost}`;
    }
  }

  if (envIsPlaceholder) {
    if (prodHost && !PLACEHOLDER_HOSTS.has(stripPort(prodHost))) {
      return `https://${prodHost}`;
    }
    if (vercelHost && !PLACEHOLDER_HOSTS.has(stripPort(vercelHost))) {
      return `https://${vercelHost}`;
    }
  }

  if (envIsUsable && !envIsPlaceholder) {
    return rawEnv;
  }

  if (prodHost && !PLACEHOLDER_HOSTS.has(stripPort(prodHost))) {
    return `https://${prodHost}`;
  }
  if (vercelHost && !PLACEHOLDER_HOSTS.has(stripPort(vercelHost))) {
    return `https://${vercelHost}`;
  }
  return 'http://localhost:3000';
}
