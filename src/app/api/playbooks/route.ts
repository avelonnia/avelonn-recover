import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { getEffectivePlanLimits } from '@/config/plans';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const updatePlaybookSchema = z.object({
  id: z.string().uuid(),
  is_enabled: z.boolean().optional(),
  automation_mode: z.enum(['MANUAL', 'COPILOT', 'AUTO']).optional(),
  daily_send_cap: z.number().int().min(1).max(500).optional(),
  max_attempts: z.number().int().min(1).max(12).optional(),
  cadence_days: z.array(z.number().int().min(-60).max(365)).min(1).max(12).optional(),
  escalate_to_manual_task: z.boolean().optional(),
  require_unsubscribe_footer: z.boolean().optional(),
  email_connection_id: z.string().uuid().nullable().optional(),
});

export async function PATCH(request: Request) {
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

  const parsed = updatePlaybookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const db = getBestDbClient(supabase);

  if (parsed.data.automation_mode === 'AUTO') {
    const planLimits = getEffectivePlanLimits(workspace.plan_tier, user.email);
    if (!planLimits.autoModeEnabled) {
      return NextResponse.json(
        {
          error: 'AUTO_PLAN_REQUIRED',
          message: 'Le mode Automatique nécessite un abonnement Standard ou Pro.',
        },
        { status: 403 }
      );
    }

    let hasVerifiedMailbox = false;
    try {
      const { data: conns } = await db
        .from('email_connections')
        .select('id, channel_type, status, is_active')
        .eq('workspace_id', workspace.id)
        .eq('is_active', true);

      hasVerifiedMailbox = (conns ?? []).some(
        (c) => c.channel_type !== 'PLATFORM' && c.status === 'CONNECTED'
      );
    } catch {
      hasVerifiedMailbox = false;
    }

    const hasValidFallbackSender = Boolean(
      workspace.sender_name?.trim() && workspace.reply_to_email?.trim()
    );

    if (!hasVerifiedMailbox && !hasValidFallbackSender) {
      return NextResponse.json(
        {
          error: 'NO_VERIFIED_SENDER',
          message:
            'Connectez et testez d’abord une boîte mail d’envoi (ou renseignez un nom d’expéditeur et une adresse de réponse valides dans Paramètres) avant d’activer le mode Automatique.',
        },
        { status: 400 }
      );
    }
  }

  const { id, cadence_days, ...fields } = parsed.data;
  const sortedCadence = cadence_days ? [...cadence_days].sort((a, b) => a - b) : undefined;
  const fullPayload = sortedCadence
    ? { ...fields, cadence_days: sortedCadence }
    : fields;

  let saved: Record<string, unknown> | null = null;
  const primaryRes = await db
    .from('playbooks')
    .update(fullPayload)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .maybeSingle();

  if (!primaryRes.error && primaryRes.data) {
    saved = primaryRes.data as Record<string, unknown>;
  } else {
    // Fallback for v1 remote schema without cadence_days / email_connection_id columns
    const v1Payload: Record<string, unknown> = {};
    if (fields.is_enabled !== undefined) v1Payload.is_enabled = fields.is_enabled;
    if (fields.automation_mode !== undefined) v1Payload.automation_mode = fields.automation_mode;
    if (fields.daily_send_cap !== undefined) v1Payload.daily_send_cap = fields.daily_send_cap;
    if (fields.max_attempts !== undefined) v1Payload.max_attempts = fields.max_attempts;
    if (fields.escalate_to_manual_task !== undefined) {
      v1Payload.escalate_to_manual_task = fields.escalate_to_manual_task;
    }
    if (fields.require_unsubscribe_footer !== undefined) {
      v1Payload.require_unsubscribe_footer = fields.require_unsubscribe_footer;
    }

    if (Object.keys(v1Payload).length > 0) {
      const retryRes = await db
        .from('playbooks')
        .update(v1Payload)
        .eq('id', id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .maybeSingle();

      if (!retryRes.error && retryRes.data) {
        saved = retryRes.data as Record<string, unknown>;
      } else {
        console.error(
          '[api/playbooks] update failed:',
          primaryRes.error?.message,
          retryRes.error?.message
        );
      }
    } else if (!primaryRes.error) {
      // Only cadence_days / email_connection_id changed on v1 schema; re-fetch row
      const refetch = await db
        .from('playbooks')
        .select('*')
        .eq('id', id)
        .eq('workspace_id', workspace.id)
        .maybeSingle();
      if (refetch.data) saved = refetch.data as Record<string, unknown>;
    } else {
      const refetch = await db
        .from('playbooks')
        .select('*')
        .eq('id', id)
        .eq('workspace_id', workspace.id)
        .maybeSingle();
      if (refetch.data) saved = refetch.data as Record<string, unknown>;
    }
  }

  // Sync cadence offsets onto reminder_rules for this playbook in sort_order
  if (sortedCadence) {
    try {
      const { data: rules } = await db
        .from('reminder_rules')
        .select('id, sort_order')
        .eq('workspace_id', workspace.id)
        .eq('playbook_id', id)
        .order('sort_order', { ascending: true });

      for (let idx = 0; idx < (rules ?? []).length; idx += 1) {
        if (idx < sortedCadence.length) {
          await db
            .from('reminder_rules')
            .update({ offset_days: sortedCadence[idx] })
            .eq('id', rules![idx].id)
            .eq('workspace_id', workspace.id);
        }
      }
    } catch {
      // Non-blocking cadence sync onto reminder_rules
    }
  }

  if (!saved) {
    return NextResponse.json(
      { error: 'UPDATE_FAILED', message: 'Impossible de sauvegarder ce Playbook.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    playbook: {
      ...saved,
      ...(sortedCadence ? { cadence_days: sortedCadence } : {}),
    },
  });
}
