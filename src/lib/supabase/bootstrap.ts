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
  markOnboardingCompleted?: boolean;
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
  const candidates: SupabaseClient[] = [];
  if (isSupabaseAdminConfigured()) {
    try {
      candidates.push(createSupabaseAdmin());
    } catch {
      // Ignore admin init failure and try user client
    }
  }
  if (input.client) {
    candidates.push(input.client);
  }
  if (candidates.length === 0) {
    console.error('[bootstrap] no Supabase client available');
    return null;
  }

  let db: SupabaseClient = candidates[0];
  let workspaceId: string | null = null;

  for (const candidate of candidates) {
    const { data: existing, error: selErr } = await candidate
      .from('workspaces')
      .select('id')
      .eq('owner_id', input.userId)
      .maybeSingle();
    if (!selErr) {
      db = candidate;
      workspaceId = existing?.id ?? null;
      break;
    }
    console.warn('[bootstrap] workspace lookup failed on candidate:', selErr.message);
  }

  const company = input.companyName.trim() || 'Mon Entreprise';
  const replyEmail = input.replyToEmail.trim() || input.userEmail || 'contact@entreprise.fr';

  if (!workspaceId) {
    const now = new Date();
    const trialEnds = new Date(now.getTime() + TRIAL_DURATION_DAYS * 86_400_000);
    const normalizedEmail = input.userEmail?.trim().toLowerCase() ?? '';

    let trialAlreadyUsed = false;
    if (normalizedEmail) {
      try {
        const { data: claim } = await db
          .from('trial_claims')
          .select('email_normalized')
          .eq('email_normalized', normalizedEmail)
          .maybeSingle();
        trialAlreadyUsed = Boolean(claim);
      } catch {
        trialAlreadyUsed = false;
      }
    }

    const fullPayload = {
      owner_id: input.userId,
      company_name: company,
      sender_name: company,
      country_code: input.countryCode ?? 'FR',
      default_locale: input.defaultLocale ?? 'fr',
      reporting_currency: input.currency ?? 'EUR',
      reply_to_email: replyEmail,
      reminder_timezone: input.timezone ?? 'Europe/Paris',
      plan_tier: 'TRIAL',
      is_demo: false,
      onboarding_completed: input.markOnboardingCompleted ?? true,
      trial_started_at: trialAlreadyUsed ? null : now.toISOString(),
      trial_ends_at: trialAlreadyUsed ? now.toISOString() : trialEnds.toISOString(),
      trial_used_at: trialAlreadyUsed ? now.toISOString() : null,
    };

    const corePayload = {
      owner_id: input.userId,
      company_name: company,
      sender_name: company,
      country_code: input.countryCode ?? 'FR',
      default_locale: input.defaultLocale ?? 'fr',
      reporting_currency: input.currency ?? 'EUR',
      reply_to_email: replyEmail,
      reminder_timezone: input.timezone ?? 'Europe/Paris',
      plan_tier: 'TRIAL',
    };

    for (const candidate of candidates) {
      const { data: created, error: createErr } = await candidate
        .from('workspaces')
        .insert(fullPayload)
        .select('id')
        .maybeSingle();

      if (created?.id) {
        db = candidate;
        workspaceId = created.id;
        break;
      }

      console.warn('[bootstrap] full workspace insert failed, retrying core columns:', createErr?.message);
      const { data: coreCreated, error: coreErr } = await candidate
        .from('workspaces')
        .insert(corePayload)
        .select('id')
        .maybeSingle();

      if (coreCreated?.id) {
        db = candidate;
        workspaceId = coreCreated.id;
        break;
      }
      console.error('[bootstrap] core workspace insert failed on candidate:', coreErr?.message);
    }

    if (!workspaceId) {
      return null;
    }

    if (normalizedEmail && !trialAlreadyUsed && workspaceId) {
      try {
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
      } catch {
        // Non-blocking if trial_claims table is absent
      }
    }
  } else {
    try {
      const { error: updErr } = await db
        .from('workspaces')
        .update({
          company_name: company,
          country_code: input.countryCode ?? undefined,
          default_locale: input.defaultLocale ?? undefined,
          reporting_currency: input.currency ?? undefined,
          reply_to_email: replyEmail,
          reminder_timezone: input.timezone ?? undefined,
          onboarding_completed: input.markOnboardingCompleted ?? true,
        })
        .eq('id', workspaceId);

      if (updErr) {
        await db
          .from('workspaces')
          .update({
            company_name: company,
            reply_to_email: replyEmail,
          })
          .eq('id', workspaceId);
      }
    } catch {
      // Non-blocking update
    }
  }

  if (workspaceId) {
    try {
      const pbWithCadence = DEFAULT_PLAYBOOKS.map((pb) => ({
        workspace_id: workspaceId,
        ...pb,
        cadence_days: DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type],
      }));

      const { error: pbErr } = await db
        .from('playbooks')
        .upsert(pbWithCadence, { onConflict: 'workspace_id,playbook_type', ignoreDuplicates: true });

      if (pbErr) {
        const pbMinimal = DEFAULT_PLAYBOOKS.map((pb) => ({
          workspace_id: workspaceId,
          ...pb,
        }));
        await db
          .from('playbooks')
          .upsert(pbMinimal, { onConflict: 'workspace_id,playbook_type', ignoreDuplicates: true });
      }
    } catch {
      // Non-blocking if playbooks upsert encounters legacy constraints
    }
  }

  return workspaceId;
}
