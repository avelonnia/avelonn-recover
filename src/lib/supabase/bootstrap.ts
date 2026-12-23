import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { TRIAL_DURATION_DAYS } from '@/config/plans';
import {
  DEFAULT_CADENCE_BY_PLAYBOOK,
  type PlaybookType,
} from '@/lib/recover/default-templates';
import type { AutomationMode, CountryCode, Locale } from '@/lib/types';

export interface BootstrapWorkspaceInput {
  userId: string;
  userEmail?: string | null;
  companyName: string;
  countryCode?: CountryCode;
  defaultLocale?: Locale;
  currency?: 'EUR' | 'USD' | 'GBP' | 'CHF';
  replyToEmail: string;
  timezone?: string;
  client?: SupabaseClient;
}

const DEFAULT_PLAYBOOKS: Array<{
  playbook_type: PlaybookType;
  name: string;
  is_enabled: boolean;
  automation_mode: AutomationMode;
  daily_send_cap: number;
  max_attempts: number;
  require_unsubscribe_footer: boolean;
  escalate_to_manual_task: boolean;
}> = [
  {
    playbook_type: 'INVOICE_RECOVERY',
    name: 'Impayés & échéances',
    is_enabled: true,
    automation_mode: 'COPILOT',
    daily_send_cap: 100,
    max_attempts: 5,
    require_unsubscribe_footer: false,
    escalate_to_manual_task: true,
  },
  {
    playbook_type: 'QUOTE_FOLLOWUP',
    name: 'Devis dormants',
    is_enabled: true,
    automation_mode: 'COPILOT',
    daily_send_cap: 100,
    max_attempts: 3,
    require_unsubscribe_footer: false,
    escalate_to_manual_task: false,
  },
  {
    playbook_type: 'OUTBOUND_LEAD',
    name: 'Prospection / Leads',
    is_enabled: false,
    automation_mode: 'MANUAL',
    daily_send_cap: 50,
    max_attempts: 4,
    require_unsubscribe_footer: true,
    escalate_to_manual_task: false,
  },
  {
    playbook_type: 'CALL_FOLLOWUP',
    name: 'Suivi post-appel',
    is_enabled: true,
    automation_mode: 'COPILOT',
    daily_send_cap: 50,
    max_attempts: 2,
    require_unsubscribe_footer: false,
    escalate_to_manual_task: false,
  },
  {
    playbook_type: 'CLIENT_REACTIVATION',
    name: 'Réactivation clients',
    is_enabled: false,
    automation_mode: 'MANUAL',
    daily_send_cap: 50,
    max_attempts: 2,
    require_unsubscribe_footer: true,
    escalate_to_manual_task: false,
  },
];

export async function ensureWorkspaceBootstrapped(
  input: BootstrapWorkspaceInput
): Promise<string | null> {
  const db = isSupabaseAdminConfigured()
    ? createSupabaseAdmin()
    : input.client ?? null;
  if (!db) {
    console.error('[bootstrap] no Supabase client available');
    return null;
  }

  const { data: existing } = await db
    .from('workspaces')
    .select('id')
    .eq('owner_id', input.userId)
    .maybeSingle();

  let workspaceId = existing?.id ?? null;

  if (!workspaceId) {
    const now = new Date();
    const trialEnds = new Date(now.getTime() + TRIAL_DURATION_DAYS * 86_400_000);
    const normalizedEmail = input.userEmail?.trim().toLowerCase() ?? '';

    let trialAlreadyUsed = false;
    if (normalizedEmail) {
      const { data: claim } = await db
        .from('trial_claims')
        .select('email_normalized')
        .eq('email_normalized', normalizedEmail)
        .maybeSingle();
      trialAlreadyUsed = Boolean(claim);
    }

    const { data: created, error: createErr } = await db
      .from('workspaces')
      .insert({
        owner_id: input.userId,
        company_name: input.companyName.trim() || 'Mon Entreprise',
        sender_name: input.companyName.trim() || 'Mon Entreprise',
        country_code: input.countryCode ?? 'FR',
        default_locale: input.defaultLocale ?? 'fr',
        reporting_currency: input.currency ?? 'EUR',
        reply_to_email: input.replyToEmail.trim() || input.userEmail || '',
        reminder_timezone: input.timezone ?? 'Europe/Paris',
        plan_tier: 'TRIAL',
        is_demo: false,
        onboarding_completed: true,
        trial_started_at: trialAlreadyUsed ? null : now.toISOString(),
        trial_ends_at: trialAlreadyUsed ? now.toISOString() : trialEnds.toISOString(),
        trial_used_at: trialAlreadyUsed ? now.toISOString() : null,
      })
      .select('id')
      .single();

    if (createErr || !created) {
      console.error('[bootstrap] workspace insert failed:', createErr?.message);
      return null;
    }

    workspaceId = created.id;

    if (normalizedEmail && !trialAlreadyUsed) {
      await db
        .from('trial_claims')
        .upsert(
          {
            email_normalized: normalizedEmail,
            first_workspace_id: workspaceId,
            trial_started_at: now.toISOString(),
            trial_used_at: now.toISOString(),
          },
          { onConflict: 'email_normalized', ignoreDuplicates: true }
        );
    }
  } else {
    await db
      .from('workspaces')
      .update({
        company_name: input.companyName.trim() || undefined,
        country_code: input.countryCode ?? undefined,
        default_locale: input.defaultLocale ?? undefined,
        reporting_currency: input.currency ?? undefined,
        reply_to_email: input.replyToEmail.trim() || undefined,
        reminder_timezone: input.timezone ?? undefined,
        onboarding_completed: true,
      })
      .eq('id', workspaceId);
  }

  const pbRows = DEFAULT_PLAYBOOKS.map((pb) => ({
    workspace_id: workspaceId,
    ...pb,
    cadence_days: DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type],
  }));

  await db
    .from('playbooks')
    .upsert(pbRows, { onConflict: 'workspace_id,playbook_type', ignoreDuplicates: true });

  return workspaceId;
}
