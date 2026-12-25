import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { hasRecentReauthCookie } from '@/lib/security/reauth';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const resetSchema = z.object({
  confirmText: z.literal('RESET'),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'CONFIRM_REQUIRED', message: 'Saisissez RESET pour confirmer la réinitialisation.' },
      { status: 400 }
    );
  }

  const workspace = await fetchUserWorkspace(supabase, user.id);
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const reauthOk = await hasRecentReauthCookie(user.id);
  if (!reauthOk) {
    return NextResponse.json(
      { error: 'REAUTH_REQUIRED', message: 'Confirmez votre identité avant de réinitialiser l’espace.' },
      { status: 403 }
    );
  }

  const admin = createSupabaseAdmin();
  const wsId = workspace.id;

  await Promise.all([
    admin.from('reminder_logs').delete().eq('workspace_id', wsId),
    admin.from('receivables').delete().eq('workspace_id', wsId),
    admin.from('contacts').delete().eq('workspace_id', wsId),
    admin.from('quick_documents').delete().eq('workspace_id', wsId),
    admin.from('meeting_notes').delete().eq('workspace_id', wsId),
    admin.from('scheduled_calls').delete().eq('workspace_id', wsId),
    admin.from('bookings').delete().eq('workspace_id', wsId),
    admin.from('notifications').delete().eq('workspace_id', wsId),
    admin.from('ai_chat_threads').delete().eq('workspace_id', wsId),
    admin.from('document_sequences').delete().eq('workspace_id', wsId),
  ]);

  await admin.from('audit_logs').insert({
    workspace_id: wsId,
    actor_user_id: user.id,
    action: 'WORKSPACE_RESET',
    metadata: { at: new Date().toISOString() },
  });

  return NextResponse.json({ ok: true });
}
