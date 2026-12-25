import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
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

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const reauthOk = await hasRecentReauthCookie(user.id);
  if (!reauthOk) {
    return NextResponse.json(
      { error: 'REAUTH_REQUIRED', message: 'Confirmez votre identité avant de réinitialiser l’espace.' },
      { status: 403 }
    );
  }

  const db = getBestDbClient(supabase);
  const wsId = workspace.id;

  const tables = [
    'reminder_logs',
    'receivables',
    'contacts',
    'quick_documents',
    'meeting_notes',
    'scheduled_calls',
    'bookings',
    'notifications',
    'ai_chat_threads',
    'document_sequences',
  ];

  await Promise.allSettled(
    tables.map((table) => db.from(table).delete().eq('workspace_id', wsId))
  );

  try {
    await db.from('audit_logs').insert({
      workspace_id: wsId,
      actor_user_id: user.id,
      action: 'WORKSPACE_RESET',
      metadata: { at: new Date().toISOString() },
    });
  } catch {
    // Non-blocking if audit_logs table is absent
  }

  return NextResponse.json({ ok: true });
}
