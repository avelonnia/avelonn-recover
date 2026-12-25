import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const contextSchema = z.object({
  relationTone: z.enum(['WARM_VOUS', 'FORMAL_VOUS', 'TU']).default('WARM_VOUS'),
  preferredName: z.string().trim().max(80).nullable().optional(),
  relationshipContext: z.string().trim().max(600).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  internalNotes: z.string().trim().max(1500).nullable().optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }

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

  const parsed = contextSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const db = getBestDbClient(supabase);
  const d = parsed.data;
  const primaryRes = await db
    .from('contacts')
    .update({
      relation_tone: d.relationTone,
      preferred_name: d.preferredName?.trim() || null,
      relationship_context: d.relationshipContext?.trim() || null,
      tags: d.tags,
      internal_notes: d.internalNotes?.trim() || null,
    })
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .maybeSingle();

  if (!primaryRes.error && primaryRes.data) {
    return NextResponse.json({ ok: true, contact: primaryRes.data });
  }

  // Fallback for v1 contacts table without v4 relational columns
  const fallbackRes = await db
    .from('contacts')
    .update({
      internal_notes: d.internalNotes?.trim() || null,
    })
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .maybeSingle();

  if (fallbackRes.error || !fallbackRes.data) {
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, contact: fallbackRes.data });
}
