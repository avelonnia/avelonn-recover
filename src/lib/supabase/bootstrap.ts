import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdminClients } from '@/lib/supabase/admin';
import { isOwnerAdminEmail } from '@/lib/auth/owner';
import { TRIAL_DURATION_DAYS } from '@/config/plans';
import {
  DEFAULT_CADENCE_BY_PLAYBOOK,
  DEFAULT_REMINDER_TEMPLATES,
  type PlaybookType,
} from '@/lib/recover/default-templates';
import { pickCanonicalWorkspace } from '@/lib/supabase/workspace-resolver';
import type {
  AutomationMode,
  CountryCode,
  Locale,
  PlaybookRow,
  WorkspaceRow,
} from '@/lib/types';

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

export const DEFAULT_PLAYBOOKS: Array<{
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

export function buildSynthesizedPlaybooks(workspaceId: string): PlaybookRow[] {
  const nowIso = new Date().toISOString();
  return DEFAULT_PLAYBOOKS.map((pb, idx) => ({
    id: `00000000-0000-4000-8000-00000000010${idx}`,
    workspace_id: workspaceId,
    name: pb.name,
    playbook_type: pb.playbook_type,
    automation_mode: pb.automation_mode,
    is_enabled: pb.is_enabled,
    daily_send_cap: pb.daily_send_cap,
    max_attempts: pb.max_attempts,
    cadence_days: [...DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type]],
    escalate_to_manual_task: pb.escalate_to_manual_task,
    require_unsubscribe_footer: pb.require_unsubscribe_footer,
    email_connection_id: null,
    created_at: nowIso,
    updated_at: nowIso,
  }));
}

export async function ensureWorkspaceDefaultsSeeded(
  db: SupabaseClient,
  workspaceId: string,
  companyName: string,
  replyToEmail: string
): Promise<void> {
  const company = companyName.trim() || 'Mon Entreprise';
  const replyEmail = replyToEmail.trim() || 'contact@entreprise.fr';

  // 1. Playbooks par défaut (SELECT + INSERT pour éviter 42P10 si contrainte UNIQUE absente)
  try {
    const { data: existingPbs } = await db
      .from('playbooks')
      .select('playbook_type')
      .eq('workspace_id', workspaceId);

    const existingTypes = new Set(
      (existingPbs ?? []).map((p) => String(p.playbook_type))
    );
    const missingPbs = DEFAULT_PLAYBOOKS.filter(
      (pb) => !existingTypes.has(pb.playbook_type)
    );

    if (missingPbs.length > 0) {
      const withCadence = missingPbs.map((pb) => ({
        workspace_id: workspaceId,
        ...pb,
        cadence_days: DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type],
      }));
      const { error: pbErr } = await db.from('playbooks').insert(withCadence);

      if (pbErr) {
        const v1Rows = missingPbs.map((pb) => ({
          workspace_id: workspaceId,
          ...pb,
        }));
        const { error: v1Err } = await db.from('playbooks').insert(v1Rows);
        if (v1Err) {
          const minimalRows = missingPbs.map((pb) => ({
            workspace_id: workspaceId,
            playbook_type: pb.playbook_type,
            name: pb.name,
            is_enabled: pb.is_enabled,
            automation_mode: pb.automation_mode,
            daily_send_cap: pb.daily_send_cap,
            max_attempts: pb.max_attempts,
            require_unsubscribe_footer: pb.require_unsubscribe_footer,
          }));
          const { error: minErr } = await db.from('playbooks').insert(minimalRows);
          if (minErr) {
            console.warn('[bootstrap] playbooks seed failed:', minErr.message);
          }
        }
      }
    }
  } catch (err) {
    console.warn(
      '[bootstrap] playbooks seed exception:',
      err instanceof Error ? err.message : 'unknown'
    );
  }

  // 2. Intégrations par défaut
  try {
    const { data: existingIntegrations } = await db
      .from('integrations')
      .select('provider')
      .eq('workspace_id', workspaceId);

    const existingProviders = new Set(
      (existingIntegrations ?? []).map((i) => String(i.provider))
    );

    const bccAlias = `suivi-${crypto.randomBytes(5).toString('hex')}@in.avelonn.com`;
    const defaultIntegrations = [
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
    ];

    const missingIntegrations = defaultIntegrations.filter(
      (item) => !existingProviders.has(item.provider)
    );
    if (missingIntegrations.length > 0) {
      await db.from('integrations').insert(missingIntegrations);
    }
  } catch {
    // Non-blocking default integrations seed
  }

  // 3. Scénarios emails (reminder_rules) par défaut
  try {
    const [{ data: wsPlaybooks }, { data: existingRules }] = await Promise.all([
      db
        .from('playbooks')
        .select('id, playbook_type')
        .eq('workspace_id', workspaceId),
      db
        .from('reminder_rules')
        .select('cycle_key')
        .eq('workspace_id', workspaceId),
    ]);

    const pbMap = new Map<PlaybookType, string>();
    for (const pb of wsPlaybooks ?? []) {
      pbMap.set(pb.playbook_type as PlaybookType, pb.id as string);
    }
    const existingKeys = new Set(
      (existingRules ?? []).map((r) => String(r.cycle_key))
    );

    const missingRules = DEFAULT_REMINDER_TEMPLATES.filter(
      (tpl) => !existingKeys.has(tpl.cycleKey)
    ).map((tpl) => ({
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

    if (missingRules.length > 0) {
      const { error: rrErr } = await db.from('reminder_rules').insert(missingRules);
      if (rrErr) {
        console.warn('[bootstrap] reminder_rules seed failed:', rrErr.message);
      }
    }
  } catch {
    // Non-blocking default reminder rules seed
  }

  // 4. Connexion email plateforme par défaut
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

export async function ensureWorkspaceBootstrapped(
  input: BootstrapWorkspaceInput
): Promise<string | null> {
  const candidates: SupabaseClient[] = [...getSupabaseAdminClients()];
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
      if (workspaceId) break;
    } else {
      console.warn('[bootstrap] workspace lookup failed on candidate:', selErr.message);
    }
  }

  const isOwner = isOwnerAdminEmail(input.userEmail);
  const company = input.companyName.trim() || (isOwner ? 'Avelonn' : 'Mon Entreprise');
  const replyEmail = input.replyToEmail.trim() || input.userEmail || 'contact@entreprise.fr';

  if (!workspaceId) {
    const now = new Date();
    const trialEnds = new Date(now.getTime() + TRIAL_DURATION_DAYS * 86_400_000);
    const normalizedEmail = input.userEmail?.trim().toLowerCase() ?? '';

    let trialAlreadyUsed = false;
    if (normalizedEmail && !isOwner) {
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
      plan_tier: isOwner ? 'PRO' : 'TRIAL',
      stripe_subscription_status: isOwner ? 'active' : null,
      is_demo: false,
      onboarding_completed: isOwner ? true : (input.markOnboardingCompleted ?? false),
      trial_started_at: isOwner || trialAlreadyUsed ? null : now.toISOString(),
      trial_ends_at: isOwner ? null : trialAlreadyUsed ? now.toISOString() : trialEnds.toISOString(),
      trial_used_at: isOwner ? null : trialAlreadyUsed ? now.toISOString() : null,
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
      plan_tier: isOwner ? 'PRO' : 'TRIAL',
    };

    const minimalPayload = {
      owner_id: input.userId,
      company_name: company,
      reply_to_email: replyEmail,
    };

    // Palier 1 : fullPayload sur tous les candidats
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
      console.warn('[bootstrap] full workspace insert failed:', createErr?.message);
    }

    // Palier 2 : corePayload puis minimalPayload sur tous les candidats
    if (!workspaceId) {
      for (const candidate of candidates) {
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
        console.warn('[bootstrap] core workspace insert failed:', coreErr?.message);

        const { data: minCreated, error: minErr } = await candidate
          .from('workspaces')
          .insert(minimalPayload)
          .select('id')
          .maybeSingle();

        if (minCreated?.id) {
          db = candidate;
          workspaceId = minCreated.id;
          break;
        }
        console.error('[bootstrap] minimal workspace insert failed:', minErr?.message);
      }
    }

    // Palier 3 : RPC SECURITY DEFINER bootstrap_workspace (contourne les RLS manquantes)
    if (!workspaceId && input.client) {
      try {
        const { data: rpcWsId, error: rpcErr } = await input.client.rpc('bootstrap_workspace', {
          p_company_name: company,
          p_country_code: input.countryCode ?? 'FR',
          p_default_locale: input.defaultLocale ?? 'fr',
          p_currency: input.currency ?? 'EUR',
          p_reply_to_email: replyEmail,
          p_timezone: input.timezone ?? 'Europe/Paris',
        });
        if (!rpcErr && typeof rpcWsId === 'string' && rpcWsId) {
          workspaceId = rpcWsId;
          db = candidates[0] ?? input.client;
        } else if (rpcErr) {
          console.error('[bootstrap] bootstrap_workspace RPC failed:', rpcErr.message);
        }
      } catch (err) {
        console.error(
          '[bootstrap] bootstrap_workspace RPC exception:',
          err instanceof Error ? err.message : 'unknown'
        );
      }
    }

    if (!workspaceId) {
      return null;
    }

    if (isOwner) {
      try {
        const { error: ownerUpdErr } = await db
          .from('workspaces')
          .update({
            plan_tier: 'PRO',
            stripe_subscription_status: 'active',
            trial_ends_at: null,
            onboarding_completed: true,
          })
          .eq('id', workspaceId);
        if (ownerUpdErr) {
          await db
            .from('workspaces')
            .update({ plan_tier: 'PRO', stripe_subscription_status: 'active' })
            .eq('id', workspaceId);
        }
      } catch {
        // Non-blocking owner promotion
      }
    }

    if (normalizedEmail && !isOwner && !trialAlreadyUsed && workspaceId) {
      try {
        await db.from('trial_claims').insert({
          email_normalized: normalizedEmail,
          first_workspace_id: workspaceId,
          trial_started_at: now.toISOString(),
          trial_used_at: now.toISOString(),
        });
      } catch {
        // Non-blocking if trial_claims table is absent or already exists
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
      if (isOwner || typeof input.markOnboardingCompleted === 'boolean') {
        updatePayload.onboarding_completed = isOwner ? true : input.markOnboardingCompleted;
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

  await ensureWorkspaceDefaultsSeeded(db, workspaceId, company, replyEmail);

  return workspaceId;
}
