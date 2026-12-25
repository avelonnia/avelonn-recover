import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 2 * 1024 * 1024;
const BUCKET_NAME = 'workspace-assets';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get('kind') === 'signature' ? 'signature' : 'logo';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const branding = (workspace.document_branding ?? {}) as Record<string, unknown>;
  const path = kind === 'signature' ? branding.signature_path : branding.logo_path;
  if (typeof path !== 'string' || !path.startsWith(`${workspace.id}/`)) {
    return NextResponse.json({ url: null });
  }

  const db = getBestDbClient(supabase);
  const { data: signed } = await db.storage.from(BUCKET_NAME).createSignedUrl(path, 3600);
  return NextResponse.json({ url: signed?.signedUrl ?? null, path });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'INVALID_FORM' }, { status: 400 });
  }

  const file = formData.get('file');
  const kind = formData.get('kind') === 'signature' ? 'signature' : 'logo';

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'MISSING_FILE' }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      { error: 'INVALID_TYPE', message: 'Format accepté : PNG, JPG ou WebP.' },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'FILE_TOO_LARGE', message: 'Fichier trop volumineux (max 2 Mo).' },
      { status: 400 }
    );
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `${workspace.id}/${kind}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const db = getBestDbClient(supabase);
  let uploadRes = await db.storage.from(BUCKET_NAME).upload(storagePath, buffer, {
    contentType: file.type,
    upsert: true,
  });

  if (uploadRes.error) {
    // Auto-create private bucket if missing in remote Supabase, then retry once
    await db.storage
      .createBucket(BUCKET_NAME, {
        public: false,
        fileSizeLimit: MAX_BYTES,
      })
      .catch(() => undefined);
    uploadRes = await db.storage.from(BUCKET_NAME).upload(storagePath, buffer, {
      contentType: file.type,
      upsert: true,
    });
  }

  if (uploadRes.error) {
    console.error('[workspace-assets] upload failed', uploadRes.error.message);
    return NextResponse.json({ error: 'UPLOAD_FAILED' }, { status: 500 });
  }

  const currentBranding =
    workspace.document_branding && typeof workspace.document_branding === 'object'
      ? (workspace.document_branding as unknown as Record<string, unknown>)
      : {};
  const nextBranding = {
    ...currentBranding,
    [kind === 'signature' ? 'signature_path' : 'logo_path']: storagePath,
  };

  await db
    .from('workspaces')
    .update({ document_branding: nextBranding })
    .eq('id', workspace.id);

  const { data: signed } = await db.storage
    .from(BUCKET_NAME)
    .createSignedUrl(storagePath, 3600);

  return NextResponse.json({
    ok: true,
    path: storagePath,
    url: signed?.signedUrl ?? null,
    document_branding: nextBranding,
  });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get('kind') === 'signature' ? 'signature' : 'logo';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const currentBranding =
    workspace.document_branding && typeof workspace.document_branding === 'object'
      ? (workspace.document_branding as unknown as Record<string, unknown>)
      : {};
  const field = kind === 'signature' ? 'signature_path' : 'logo_path';
  const existingPath = currentBranding[field];

  const db = getBestDbClient(supabase);
  if (typeof existingPath === 'string' && existingPath.startsWith(`${workspace.id}/`)) {
    await db.storage.from(BUCKET_NAME).remove([existingPath]);
  }

  const nextBranding = { ...currentBranding, [field]: null };
  await db
    .from('workspaces')
    .update({ document_branding: nextBranding })
    .eq('id', workspace.id);

  return NextResponse.json({ ok: true, document_branding: nextBranding });
}
