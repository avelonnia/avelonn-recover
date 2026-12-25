import { NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, {
    userEmail: user.email,
    createIfMissing: false,
  });
  if (!workspace) {
    return NextResponse.json({ clients: [], receivables: [], quickDocs: [] });
  }

  const db = getBestDbClient(supabase);
  const [contactsRes, recsRes, qdocsRes] = await Promise.allSettled([
    db
      .from('contacts')
      .select('id, display_name, email_primary')
      .eq('workspace_id', workspace.id)
      .limit(40),
    db
      .from('receivables')
      .select('id, doc_number, balance_due_cents, currency, contacts(display_name)')
      .eq('workspace_id', workspace.id)
      .order('due_date', { ascending: true })
      .limit(40),
    db
      .from('quick_documents')
      .select('id, doc_number, temp_reference, client_name, total_cents')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  const contacts =
    contactsRes.status === 'fulfilled' && !contactsRes.value.error
      ? contactsRes.value.data ?? []
      : [];
  const recs =
    recsRes.status === 'fulfilled' && !recsRes.value.error
      ? recsRes.value.data ?? []
      : [];
  const qdocs =
    qdocsRes.status === 'fulfilled' && !qdocsRes.value.error
      ? qdocsRes.value.data ?? []
      : [];

  return NextResponse.json({
    clients: contacts.map((c) => ({
      id: c.id as string,
      name: (c.display_name as string) || 'Client',
      email: (c.email_primary as string) || '',
    })),
    receivables: recs.map((r) => {
      const raw = r.contacts as { display_name?: string } | Array<{ display_name?: string }> | null;
      const cName = Array.isArray(raw) ? raw[0]?.display_name : raw?.display_name;
      return {
        id: r.id as string,
        docNumber: (r.doc_number as string) || '',
        clientName: cName || 'Client',
        amountCents: Number(r.balance_due_cents ?? 0),
        currency: (r.currency as string) || 'EUR',
      };
    }),
    quickDocs: qdocs.map((d) => ({
      id: d.id as string,
      docNumber: (d.doc_number as string) || (d.temp_reference as string) || 'Brouillon',
      clientName: (d.client_name as string) || 'Client',
      totalTtcCents: Number(d.total_cents ?? 0),
    })),
  });
}
