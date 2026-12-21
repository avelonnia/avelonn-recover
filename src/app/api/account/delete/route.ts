import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const admin = createSupabaseAdmin();

  const { data: workspace } = await admin
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (workspace) {
    // Delete uploaded PDFs from storage bucket first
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
