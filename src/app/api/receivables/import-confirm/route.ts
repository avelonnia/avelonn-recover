import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { isValidISODate, todayInTimezoneISO } from '@/lib/billing/dates';
import { DOC_TYPE_TO_PLAYBOOK } from '@/lib/i18n';
import { getEffectivePlanLimits, type PlanTier } from '@/lib/plans';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const itemSchema = z.object({
  docType: z.enum(['INVOICE', 'QUOTE', 'LEAD', 'CALL_FOLLOWUP', 'REACTIVATION']),
  docNumber: z.string().trim().min(1).max(80),
  contactName: z.string().trim().min(1).max(160),
  contactFirstName: z.string().trim().max(80).nullable().optional(),
  contactEmail: z.string().trim().email().max(200),
  contactCc: z.array(z.string().trim().email()).max(5).optional().default([]),
  issueDate: z.string().nullable().optional(),
  dueDate: z.string().refine((val) => isValidISODate(val), 'INVALID_DUE_DATE'),
  currency: z.string().trim().length(3).default('EUR'),
  totalCents: z.number().int().min(0).max(10_000_000_000),
  amountPaidCents: z.number().int().min(0).default(0),
  language: z.enum(['fr', 'en']).default('fr'),
  countryHint: z.enum(['FR', 'EU', 'US']).default('FR'),
  externalPaymentUrl: z.string().url().nullable().optional(),
  pdfStoragePath: z.string().max(300).nullable().optional(),
  sourceSoftwareHint: z.string().max(60).nullable().optional(),
  contextNote: z.string().max(1000).nullable().optional(),
  automationModeOverride: z.enum(['MANUAL', 'COPILOT', 'AUTO']).nullable().optional(),
});

const requestSchema = z.object({
  items: z.array(itemSchema).min(1).max(200),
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

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const db = getBestDbClient(supabase);

  const limits = getEffectivePlanLimits((workspace.plan_tier as PlanTier) ?? 'TRIAL', user.email);
  if (limits.maxActiveDocs !== null) {
    const { count } = await db
      .from('receivables')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id)
      .in('status', ['PENDING', 'OVERDUE', 'SNOOZED', 'DISPUTED', 'REPLIED']);

    const activeCount = count ?? 0;
    if (activeCount + parsed.data.items.length > limits.maxActiveDocs) {
      return NextResponse.json(
        {
          error: 'ACTIVE_DOCS_LIMIT_REACHED',
          message: `L’essai permet de suivre jusqu’à ${limits.maxActiveDocs} dossiers en simultané. Passez à Standard ou Pro pour importer davantage de dossiers.`,
        },
        { status: 402 }
      );
    }
  }

  if (limits.maxActiveDocsMonthly !== null) {
    const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
    const { count: monthCount } = await db
      .from('receivables')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id)
      .gte('created_at', monthStart);

    if ((monthCount ?? 0) + parsed.data.items.length > limits.maxActiveDocsMonthly) {
      return NextResponse.json(
        {
          error: 'MONTHLY_DOCS_LIMIT_REACHED',
          message: `Plafond de ${limits.maxActiveDocsMonthly} dossiers suivis ce mois atteint pour la formule Standard. Passez à Pro pour un suivi illimité.`,
        },
        { status: 402 }
      );
    }
  }

  if (limits.maxContacts !== null) {
    const { count: contactCount } = await db
      .from('contacts')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id);
    if ((contactCount ?? 0) >= limits.maxContacts) {
      return NextResponse.json(
        {
          error: 'CONTACTS_LIMIT_REACHED',
          message: `Plafond de ${limits.maxContacts} clients atteint pour votre formule. Passez à Pro pour des contacts illimités.`,
        },
        { status: 402 }
      );
    }
  }

  const { data: playbooks } = await db
    .from('playbooks')
    .select('id, playbook_type')
    .eq('workspace_id', workspace.id);

  const pbMap = new Map<string, string>(
    (playbooks ?? []).map((p) => [p.playbook_type, p.id])
  );

  const { data: existingContacts } = await db
    .from('contacts')
    .select('id, email_primary')
    .eq('workspace_id', workspace.id);

  const contactByEmail = new Map<string, string>(
    (existingContacts ?? []).map((c) => [c.email_primary.toLowerCase(), c.id])
  );

  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
  const createdIds: string[] = [];

  for (const item of parsed.data.items) {
    const emailLower = item.contactEmail.toLowerCase();
    let contactId = contactByEmail.get(emailLower);

    if (!contactId) {
      const { data: newContact, error: contactErr } = await db
        .from('contacts')
        .insert({
          workspace_id: workspace.id,
          display_name: item.contactName,
          first_name: item.contactFirstName || null,
          email_primary: emailLower,
          email_cc: item.contactCc,
          locale: item.language,
          country_code: item.countryHint,
        })
        .select('id')
        .single();

      if (contactErr || !newContact) {
        return NextResponse.json({ error: 'CONTACT_CREATE_FAILED' }, { status: 500 });
      }
      const createdContactId = String(newContact.id);
      contactId = createdContactId;
      contactByEmail.set(emailLower, createdContactId);
    }

    const playbookType = DOC_TYPE_TO_PLAYBOOK[item.docType];
    const playbookId = pbMap.get(playbookType) ?? null;
    const paidCents = Math.min(item.amountPaidCents, item.totalCents);
    const initialStatus =
      item.docType === 'INVOICE' && item.dueDate < todayISO && item.totalCents - paidCents > 0
        ? 'OVERDUE'
        : 'PENDING';

    const issueDate = item.issueDate && isValidISODate(item.issueDate) ? item.issueDate : null;

    let createdRecId: string | null = null;
    const primaryRec = await db
      .from('receivables')
      .insert({
        workspace_id: workspace.id,
        contact_id: contactId,
        playbook_id: playbookId,
        doc_type: item.docType,
        doc_number: item.docNumber,
        issue_date: issueDate,
        due_date: item.dueDate,
        currency: item.currency.toUpperCase(),
        total_cents: item.totalCents,
        amount_paid_cents: paidCents,
        status: initialStatus,
        automation_mode_override: item.automationModeOverride ?? null,
        context_note: item.contextNote ?? null,
        pdf_storage_path: item.pdfStoragePath ?? null,
        external_payment_url: item.externalPaymentUrl ?? null,
        source_software_hint: item.sourceSoftwareHint ?? null,
      })
      .select('id')
      .maybeSingle();

    if (!primaryRec.error && primaryRec.data?.id) {
      createdRecId = String(primaryRec.data.id);
    } else {
      const fallbackRec = await db
        .from('receivables')
        .insert({
          workspace_id: workspace.id,
          contact_id: contactId,
          playbook_id: playbookId,
          doc_type: item.docType,
          doc_number: item.docNumber,
          issue_date: issueDate,
          due_date: item.dueDate,
          currency: item.currency.toUpperCase(),
          total_cents: item.totalCents,
          amount_paid_cents: paidCents,
          status: initialStatus,
          pdf_storage_path: item.pdfStoragePath ?? null,
          source_software_hint: item.sourceSoftwareHint ?? null,
        })
        .select('id')
        .maybeSingle();

      if (!fallbackRec.error && fallbackRec.data?.id) {
        createdRecId = String(fallbackRec.data.id);
      } else {
        console.error(
          '[import-confirm] receivables insert failed:',
          primaryRec.error?.message,
          fallbackRec.error?.message
        );
        return NextResponse.json({ error: 'RECEIVABLE_CREATE_FAILED' }, { status: 500 });
      }
    }
    createdIds.push(createdRecId);
  }

  return NextResponse.json({ ok: true, createdIds, count: createdIds.length });
}
