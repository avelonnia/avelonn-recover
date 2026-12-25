import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getEffectivePlanLimits, isTrialExpired, type PlanTier } from '@/lib/plans';
import { validateUploadBuffer } from '@/lib/security/file-validation';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { extractReceivableWithVision } from '@/lib/recover/vision-extractor';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const rl = await checkRateLimit('vision-import', user.id, 15, '10 m');
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const tier = (workspace.plan_tier as PlanTier) ?? 'TRIAL';
  if (
    isTrialExpired(
      {
        plan_tier: tier,
        stripe_subscription_status: workspace.stripe_subscription_status,
        trial_ends_at: workspace.trial_ends_at,
        trial_started_at: workspace.trial_started_at,
      },
      Date.now(),
      user.email
    )
  ) {
    return NextResponse.json(
      {
        error: 'TRIAL_EXPIRED',
        message: 'Votre essai gratuit est terminé. Choisissez Standard ou Pro pour effectuer de nouvelles extractions IA.',
      },
      { status: 402 }
    );
  }

  const { getBestDbClient } = await import('@/lib/supabase/admin');
  const db = getBestDbClient(supabase);
  const limits = getEffectivePlanLimits(tier, user.email);
  const { data: existingFiles } = await db.storage
    .from('recover-pdfs')
    .list(workspace.id, { limit: limits.maxExtractions + 5 });
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const usedCount =
    tier === 'TRIAL'
      ? (existingFiles ?? []).length
      : (existingFiles ?? []).filter((f) => (f.created_at ?? '').startsWith(currentMonthPrefix)).length;

  if (usedCount >= limits.maxExtractions) {
    return NextResponse.json(
      {
        error: 'EXTRACTION_QUOTA_REACHED',
        message: `Quota de ${limits.maxExtractions} extractions IA atteint pour votre formule.`,
      },
      { status: 402 }
    );
  }

  const formData = await request.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'MISSING_FILE' }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateUploadBuffer(bytes);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const ext = validation.mime === 'application/pdf'
    ? 'pdf'
    : validation.mime === 'image/png'
    ? 'png'
    : validation.mime === 'image/webp'
    ? 'webp'
    : 'jpg';
  const storagePath = `${workspace.id}/${crypto.randomUUID()}.${ext}`;

  let uploadRes = await db.storage
    .from('recover-pdfs')
    .upload(storagePath, bytes, { contentType: validation.mime, upsert: false });

  if (uploadRes.error) {
    await db.storage
      .createBucket('recover-pdfs', {
        public: false,
        fileSizeLimit: 10 * 1024 * 1024,
      })
      .catch(() => undefined);
    uploadRes = await db.storage
      .from('recover-pdfs')
      .upload(storagePath, bytes, { contentType: validation.mime, upsert: false });
  }

  if (uploadRes.error) {
    console.error('[vision-import] storage upload failed:', uploadRes.error.message);
    return NextResponse.json({ error: 'UPLOAD_FAILED' }, { status: 500 });
  }

  try {
    const draft = await extractReceivableWithVision({
      bytes,
      mime: validation.mime,
      fileName: `document.${ext}`,
    });

    return NextResponse.json({
      storagePath,
      mime: validation.mime,
      draft,
      requiresHumanConfirmation: true,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'unknown';
    console.error('[vision-import] extraction failed', code);
    if (code === 'VISION_API_KEY_MISSING') {
      return NextResponse.json(
        {
          storagePath,
          mime: validation.mime,
          draft: null,
          error: 'VISION_NOT_CONFIGURED',
          message:
            'L’analyse automatique IA n’est pas encore activée sur cet environnement. Vous pouvez saisir les champs manuellement ci-dessous.',
          requiresHumanConfirmation: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { storagePath, mime: validation.mime, draft: null, error: 'EXTRACTION_FAILED', requiresHumanConfirmation: true },
      { status: 200 }
    );
  }
}
