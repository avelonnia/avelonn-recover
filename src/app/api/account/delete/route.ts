import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { hasRecentReauthCookie } from '@/lib/security/reauth';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const reauthed = await hasRecentReauthCookie(user.id);
  if (!reauthed) {
    return NextResponse.json(
      { error: 'REAUTH_REQUIRED', message: 'Veuillez confirmer votre identité avant de supprimer votre compte.' },
      { status: 403 }
    );
  }

  const admin = createSupabaseAdmin();

  const workspace = await fetchUserWorkspace(admin, user.id, {
    createIfMissing: false,
    userEmail: user.email,
  });

  if (workspace) {
    const { data: files } = await admin.storage.from('recover-pdfs').list(workspace.id);
    if (files?.length) {
      await admin.storage
        .from('recover-pdfs')
        .remove(files.map((f) => `${workspace.id}/${f.name}`));
    }
    await admin.from('workspaces').delete().eq('id', workspace.id);
  }

  await admin.auth.admin.deleteUser(user.id);
  await supabase.auth.signOut();

  return NextResponse.json({ ok: true });
}
