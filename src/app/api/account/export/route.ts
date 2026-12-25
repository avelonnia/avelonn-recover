import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id);

  if (!workspace) {
    return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  }

  const [playbooks, contacts, receivables, rules, logs, integrations, quickDocs] = await Promise.all([
    supabase.from('playbooks').select('*').eq('workspace_id', workspace.id),
    supabase.from('contacts').select('*').eq('workspace_id', workspace.id),
    supabase.from('receivables').select('*').eq('workspace_id', workspace.id),
    supabase.from('reminder_rules').select('*').eq('workspace_id', workspace.id),
    supabase.from('reminder_logs').select('*').eq('workspace_id', workspace.id),
    supabase.from('integrations').select('*').eq('workspace_id', workspace.id),
    supabase.from('quick_documents').select('*').eq('workspace_id', workspace.id),
  ]);

  const exportBundle = {
    exportedAt: new Date().toISOString(),
    user: { id: user.id, email: user.email },
    workspace,
    playbooks: playbooks.data ?? [],
    contacts: contacts.data ?? [],
    receivables: receivables.data ?? [],
    reminder_rules: rules.data ?? [],
    reminder_logs: logs.data ?? [],
    integrations: integrations.data ?? [],
    documents: quickDocs.data ?? [],
  };

  return new NextResponse(JSON.stringify(exportBundle, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="avelonn-recover-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
