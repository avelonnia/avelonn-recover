import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const upsertIntegrationSchema = z.object({
  provider: z.enum(['INBOUND_EMAIL', 'WEBHOOK', 'CSV_PROFILE', 'TIIME', 'PENNYLANE', 'STRIPE', 'QUICKBOOKS']),
  display_name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(['ACTIVE', 'PENDING_PARTNERSHIP', 'ERROR', 'INACTIVE']).optional(),
  config_json: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = upsertIntegrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const db = getBestDbClient(supabase);
  const { data: existing } = await db
    .from('integrations')
    .select('id')
    .eq('workspace_id', workspace.id)
    .eq('provider', parsed.data.provider)
    .limit(1)
    .maybeSingle();

  const payload = {
    display_name: parsed.data.display_name ?? parsed.data.provider,
    status: parsed.data.status ?? 'ACTIVE',
    config_json: parsed.data.config_json ?? {},
  };

  const { data, error } = existing?.id
    ? await db
        .from('integrations')
        .update(payload)
        .eq('id', existing.id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .maybeSingle()
    : await db
        .from('integrations')
        .insert({
          workspace_id: workspace.id,
          provider: parsed.data.provider,
          ...payload,
        })
        .select('*')
        .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'INTEGRATION_UPSERT_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, integration: data });
}
