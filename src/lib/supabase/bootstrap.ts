import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { TRIAL_DURATION_DAYS } from '@/config/plans';
import {
  DEFAULT_CADENCE_BY_PLAYBOOK,
  DEFAULT_REMINDER_TEMPLATES,
  type PlaybookType,
} from '@/lib/recover/default-templates';
import { pickCanonicalWorkspace } from '@/lib/supabase/workspace-resolver';
import type { AutomationMode, CountryCode, Locale, WorkspaceRow } from '@/lib/types';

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
    const { data: existingRows, error: selErr } = await candidate
      .from('workspaces')
      .select('*')
      .eq('owner_id', input.userId)
      .order('created_at', { ascending: true })
      .limit(20);
    if (!selErr) {
      db = candidate;
      const canonical = pickCanonicalWorkspace((existingRows ?? []) as WorkspaceRow[]);
      workspaceId = canonical?.id ?? null;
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
      stripe_subscription_status: null,
      is_demo: false,
      onboarding_completed: input.markOnboardingCompleted ?? false,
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
      const updatePayload: Record<string, unknown> = {
        company_name: company,
        country_code: input.countryCode ?? undefined,
        default_locale: input.defaultLocale ?? undefined,
        reporting_currency: input.currency ?? undefined,
        reply_to_email: replyEmail,
        reminder_timezone: input.timezone ?? undefined,
      };
      if (typeof input.markOnboardingCompleted === 'boolean') {
        updatePayload.onboarding_completed = input.markOnboardingCompleted;
      }

      const { error: updErr } = await db
        .from('workspaces')
        .update(updatePayload)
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

    // 1. Intégrations par défaut
    try {
      const bccAlias = `suivi-${crypto.randomBytes(5).toString('hex')}@in.avelonn.com`;
      await db
        .from('integrations')
        .upsert(
          [
            {
              workspace_id: workspaceId,
              provider: 'INBOUND_EMAIL',
              display_name: 'Transfert email / BCC',
              status: 'ACTIVE',
              inbound_alias_email: bccAlias,
            },
            {
              workspace_id: workspaceId,
              provider: 'WEBHOOK',
              display_name: 'Webhooks Make / Zapier',
              status: 'INACTIVE',
              inbound_alias_email: null,
            },
            {
              workspace_id: workspaceId,
              provider: 'TIIME',
              display_name: 'Tiime',
              status: 'PENDING_PARTNERSHIP',
              inbound_alias_email: null,
            },
            {
              workspace_id: workspaceId,
              provider: 'PENNYLANE',
              display_name: 'Pennylane',
              status: 'PENDING_PARTNERSHIP',
              inbound_alias_email: null,
            },
            {
              workspace_id: workspaceId,
              provider: 'QUICKBOOKS',
              display_name: 'QuickBooks',
              status: 'PENDING_PARTNERSHIP',
              inbound_alias_email: null,
            },
            {
              workspace_id: workspaceId,
              provider: 'STRIPE',
              display_name: 'Stripe',
              status: 'INACTIVE',
              inbound_alias_email: null,
            },
          ],
          { onConflict: 'workspace_id,provider', ignoreDuplicates: true }
        );
    } catch {
      // Non-blocking default integrations seed
    }

    // 2. Scénarios emails par défaut
    try {
      const { data: wsPlaybooks } = await db
        .from('playbooks')
        .select('id, playbook_type')
        .eq('workspace_id', workspaceId);
      const pbMap = new Map<PlaybookType, string>();
      for (const pb of wsPlaybooks ?? []) {
        pbMap.set(pb.playbook_type as PlaybookType, pb.id as string);
      }

      const rulesToInsert = DEFAULT_REMINDER_TEMPLATES.map((tpl) => ({
        workspace_id: workspaceId,
        playbook_id: pbMap.get(tpl.playbookType) ?? null,
        doc_type: tpl.docType,
        name: tpl.name,
        cycle_key: tpl.cycleKey,
        offset_days: tpl.offsetDays,
        tone: tpl.tone,
        format_mode: tpl.formatMode,
        include_payment_instructions: tpl.includePaymentInstructions,
        include_late_notice: tpl.includeLateNotice,
        include_unsubscribe_link: tpl.includeUnsubscribeLink,
        subject_fr: tpl.subjectFr,
        body_fr: tpl.bodyFr,
        subject_en: tpl.subjectEn,
        body_en: tpl.bodyEn,
        is_active: true,
        sort_order: tpl.sortOrder,
      }));

      await db
        .from('reminder_rules')
        .upsert(rulesToInsert, { onConflict: 'workspace_id,cycle_key', ignoreDuplicates: true });
    } catch {
      // Non-blocking default reminder rules seed
    }

    // 3. Connexion email plateforme par défaut
    try {
      const { data: existingConn } = await db
        .from('email_connections')
        .select('id')
        .eq('workspace_id', workspaceId)
        .limit(1);

      if (!existingConn || existingConn.length === 0) {
        const { error: fullConnErr } = await db.from('email_connections').insert({
          workspace_id: workspaceId,
          label: company,
          provider: 'PLATFORM',
          channel_type: 'PLATFORM',
          sender_name: company,
          reply_to_email: replyEmail,
          is_default: true,
          status: 'UNCONFIGURED',
          is_active: true,
        });
        if (fullConnErr) {
          await db.from('email_connections').insert({
            workspace_id: workspaceId,
            channel_type: 'PLATFORM',
            sender_name: company,
            reply_to_email: replyEmail,
            is_active: true,
          });
        }
      }
    } catch {
      // Non-blocking default email connection seed
    }
  }

  return workspaceId;
}
