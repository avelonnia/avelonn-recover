export interface ResolvedAiConfig {
  provider: 'gemini' | 'openai';
  apiKey: string;
  models: string[];
}

function normalizeSecret(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^["']|["']$/g, '');
}

function isUsableAiKey(raw: string): boolean {
  if (!raw || raw.length < 20) return false;
  const lower = raw.toLowerCase();
  if (
    lower.includes('colle_ici') ||
    lower.includes('votre-cle') ||
    lower.includes('your_') ||
    lower.includes('example') ||
    raw.includes('...')
  ) {
    return false;
  }
  // Never mistake Stripe keys or webhook secrets for an LLM API key
  if (
    raw.startsWith('sk_live_') ||
    raw.startsWith('sk_test_') ||
    raw.startsWith('pk_live_') ||
    raw.startsWith('pk_test_') ||
    raw.startsWith('rk_live_') ||
    raw.startsWith('rk_test_') ||
    raw.startsWith('whsec_')
  ) {
    return false;
  }
  return true;
}

function isCompatibleModel(provider: 'gemini' | 'openai', model: string): boolean {
  const lower = model.toLowerCase();
  if (!lower || lower.includes('colle_ici') || lower.includes('votre-')) return false;
  if (provider === 'gemini') {
    return !lower.startsWith('gpt-') && !lower.startsWith('o1') && !lower.startsWith('o3') && !lower.startsWith('o4');
  }
  return !lower.startsWith('gemini');
}

export function resolveAiConfig(): ResolvedAiConfig | null {
  const keyCandidates = [
    process.env.VISION_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.AI_API_KEY,
  ];

  let apiKey = '';
  for (const raw of keyCandidates) {
    const clean = normalizeSecret(raw);
    if (isUsableAiKey(clean)) {
      apiKey = clean;
      break;
    }
  }

  if (!apiKey) return null;

  let provider: 'gemini' | 'openai';
  if (apiKey.startsWith('AIza')) {
    provider = 'gemini';
  } else if (apiKey.startsWith('sk-')) {
    provider = 'openai';
  } else {
    const hint = normalizeSecret(process.env.VISION_PROVIDER || process.env.AI_PROVIDER).toLowerCase();
    provider = hint === 'openai' ? 'openai' : 'gemini';
  }

  const configuredModels = [
    normalizeSecret(process.env.VISION_MODEL),
    normalizeSecret(process.env.AI_MODEL),
  ].filter((m) => isCompatibleModel(provider, m));

  const fallbackModels =
    provider === 'gemini' ? ['gemini-2.5-flash', 'gemini-2.0-flash'] : ['gpt-4o-mini'];

  const seen = new Set<string>();
  const models: string[] = [];
  for (const m of [...configuredModels, ...fallbackModels]) {
    if (m && !seen.has(m)) {
      seen.add(m);
      models.push(m);
    }
  }

  return { provider, apiKey, models };
}
