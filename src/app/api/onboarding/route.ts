import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import {
  ensureWorkspaceBootstrapped,
  ensureWorkspaceDefaultsSeeded,
} from '@/lib/supabase/bootstrap';
import { getWorkspaceRoutingState } from '@/lib/auth/post-auth-redirect';
import { DEFAULT_CADENCE_BY_PLAYBOOK, type PlaybookType } from '@/lib/recover/default-templates';

const playbookPrefSchema = z.object({
  playbookType: z.enum([
    'INVOICE_RECOVERY',
    'QUOTE_FOLLOWUP',
    'OUTBOUND_LEAD',
    'CALL_FOLLOWUP',
    'CLIENT_REACTIVATION',
  ]),
  isEnabled: z.boolean(),
  automationMode: z.enum(['MANUAL', 'COPILOT', 'AUTO']),
});

const onboardingSchema = z.object({
  companyName: z.string().trim().min(2).max(140),
  countryCode: z.enum(['FR', 'EU', 'US']),
  defaultLocale: z.enum(['fr', 'en']),
  currency: z.enum(['EUR', 'USD', 'GBP', 'CHF']),
  replyToEmail: z.string().trim().email(),
  timezone: z.string().trim().min(3).max(80),
  sirenSiret: z.string().trim().max(40).optional(),
  vatNumber: z.string().trim().max(40).optional(),
  bankIban: z.string().trim().max(45).optional(),
  bankBic: z.string().trim().max(20).optional(),
  signatureText: z.string().trim().max(500).optional(),
  playbooks: z.array(playbookPrefSchema).optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const routing = await getWorkspaceRoutingState(supabase, user);
  if (!routing.hasActiveSubscription) {
    return NextResponse.json(
      { error: 'SUBSCRIPTION_REQUIRED', message: 'Un abonnement actif est requis pour configurer votre espace.' },
      { status: 402 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const input = parsed.data;
  const db = getBestDbClient(supabase);

  const wsId = await ensureWorkspaceBootstrapped({
    userId: user.id,
    userEmail: user.email,
    companyName: input.companyName,
    countryCode: input.countryCode,
    defaultLocale: input.defaultLocale,
    currency: input.currency,
    replyToEmail: input.replyToEmail,
    timezone: input.timezone,
    markOnboardingCompleted: true,
    client: supabase,
  });

  if (!wsId) {
    return NextResponse.json(
      { error: 'BOOTSTRAP_FAILED', message: 'Impossible d’initialiser votre espace pour le moment.' },
      { status: 500 }
    );
  }

  const nowIso = new Date().toISOString();
  const optionalUpdate: Record<string, unknown> = {
    onboarding_completed: true,
    onboarding_completed_at: nowIso,
  };
  if (input.sirenSiret !== undefined) optionalUpdate.siren_siret = input.sirenSiret || null;
  if (input.vatNumber !== undefined) optionalUpdate.vat_number = input.vatNumber || null;
  if (input.bankIban !== undefined) optionalUpdate.bank_iban = input.bankIban.replace(/\s+/g, '').toUpperCase() || null;
  if (input.bankBic !== undefined) optionalUpdate.bank_bic = input.bankBic.replace(/\s+/g, '').toUpperCase() || null;
  if (input.signatureText !== undefined) optionalUpdate.signature_text = input.signatureText || null;

  const { error: profileUpdErr } = await db
    .from('workspaces')
    .update(optionalUpdate)
    .eq('id', wsId);

  if (profileUpdErr) {
    const { onboarding_completed_at: _omit, ...fallbackUpdate } = optionalUpdate;
    void _omit;
    const { error: secondErr } = await db
      .from('workspaces')
      .update(fallbackUpdate)
      .eq('id', wsId);
    if (secondErr) {
      // 3rd tier: minimal flag for legacy schema missing v2 columns
      await db
        .from('workspaces')
        .update({ onboarding_completed: true })
        .eq('id', wsId);
    }
  }

  const { data: playbooks } = await db
    .from('playbooks')
    .select('id, playbook_type')
    .eq('workspace_id', wsId);

  const pbMap = new Map<PlaybookType, string>();
  for (const pb of playbooks ?? []) {
    pbMap.set(pb.playbook_type as PlaybookType, pb.id);
  }

  if (input.playbooks?.length) {
    for (const pref of input.playbooks) {
      const pbId = pbMap.get(pref.playbookType);
      if (pbId) {
        try {
          const { error: pbUpdErr } = await db
            .from('playbooks')
            .update({
              is_enabled: pref.isEnabled,
              automation_mode: pref.automationMode,
              cadence_days: DEFAULT_CADENCE_BY_PLAYBOOK[pref.playbookType],
            })
            .eq('id', pbId)
            .eq('workspace_id', wsId);
          if (pbUpdErr) {
            await db
              .from('playbooks')
              .update({
                is_enabled: pref.isEnabled,
                automation_mode: pref.automationMode,
              })
              .eq('id', pbId)
              .eq('workspace_id', wsId);
          }
        } catch {
          // Non-blocking playbook preference save
        }
      }
    }
  }

  await ensureWorkspaceDefaultsSeeded(db, wsId, input.companyName, input.replyToEmail);

  if (user.email) {
    try {
      await db
        .from('demo_leads')
        .update({ converted_user_id: user.id })
        .ilike('email', user.email)
        .is('converted_user_id', null);
    } catch {
      // Non-blocking conversion tracking
    }
  }

  return NextResponse.json({ ok: true, workspaceId: wsId });
}
