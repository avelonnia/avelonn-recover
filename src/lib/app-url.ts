export function getAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw && (raw.startsWith('https://') || raw.startsWith('http://')) && !raw.includes('COLLE_ICI')) {
    return raw.replace(/\/+$/, '');
  }
  const prodUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodUrl) {
    return `https://${prodUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  return 'http://localhost:3000';
}
