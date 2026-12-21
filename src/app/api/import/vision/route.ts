import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validateUploadBuffer } from '@/lib/security/file-validation';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { extractReceivableWithVision } from '@/lib/recover/vision-extractor';

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const rl = await checkRateLimit('vision-import', user.id, 15, '10 m');
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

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

  const { error: uploadError } = await supabase.storage
    .from('recover-pdfs')
    .upload(storagePath, bytes, { contentType: validation.mime, upsert: false });

  if (uploadError) {
    console.error('[vision-import] storage upload failed');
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
    console.error('[vision-import] extraction failed', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { storagePath, mime: validation.mime, draft: null, error: 'EXTRACTION_FAILED', requiresHumanConfirmation: true },
      { status: 200 }
    );
  }
}
