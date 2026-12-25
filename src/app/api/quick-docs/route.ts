import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { addDaysISO, isValidISODate, todayInTimezoneISO } from '@/lib/billing/dates';
import { parseAmountToCents } from '@/lib/billing/money';
import { ALLOWED_VAT_RATES_BPS, computeDocumentTotals } from '@/lib/billing/invoice-math';
import type { ManualPaymentEntry, QuickDocumentLine, QuickDocumentRow } from '@/lib/types';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

async function computeFallbackDocumentNumber(
  db: SupabaseClient,
  workspaceId: string,
  docKind: 'QUOTE' | 'INVOICE' | 'CREDIT_NOTE' | 'QUICK_INVOICE',
  year: number
): Promise<string> {
  const prefix = docKind === 'QUOTE' ? 'DV' : docKind === 'CREDIT_NOTE' ? 'AV' : 'FA';
  const pattern = `${prefix}-${year}-%`;
  let maxSeq = 0;
  try {
    const { data } = await db
      .from('quick_documents')
      .select('doc_number')
      .eq('workspace_id', workspaceId)
      .ilike('doc_number', pattern)
      .limit(500);

    for (const row of data ?? []) {
      const num = typeof row.doc_number === 'string' ? row.doc_number : '';
      const match = num.match(/(\d+)$/);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    }
  } catch {
    maxSeq = 0;
  }
  return `${prefix}-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

const lineInputSchema = z.object({
  label: z.string().trim().min(1).max(240),
  quantity: z.number().positive().max(100000),
  unit: z.string().trim().max(24).optional(),
  unitPriceInput: z.union([z.string(), z.number()]).optional(),
  unit_price_cents: z.number().int().min(0).max(100_000_000).optional(),
  discount_pct: z.number().min(0).max(100).optional(),
  vat_rate_bps: z
    .number()
    .int()
    .refine((v) => (ALLOWED_VAT_RATES_BPS as readonly number[]).includes(v), {
      message: 'Taux de TVA invalide',
    })
    .optional(),
});

const documentPayloadSchema = z.object({
  docKind: z.enum(['QUOTE', 'INVOICE', 'CREDIT_NOTE']),
  mode: z.enum(['DRAFT', 'ISSUE', 'ISSUE_AND_FOLLOW']).default('ISSUE'),
  clientName: z.string().trim().min(1).max(140),
  clientFirstName: z.string().trim().max(80).optional().or(z.literal('')),
  clientEmail: z.string().trim().email(),
  clientAddress: z.string().trim().max(400).optional().or(z.literal('')),
  clientSiren: z.string().trim().max(32).optional().or(z.literal('')),
  clientVat: z.string().trim().max(32).optional().or(z.literal('')),
  purchaseOrderRef: z.string().trim().max(80).optional().or(z.literal('')),
  paymentTermsText: z.string().trim().max(240).optional().or(z.literal('')),
  currency: z.enum(['EUR', 'USD', 'GBP', 'CHF']).default('EUR'),
  issueDate: z.string().optional(),
  dueDate: z.string().optional(),
  notes: z.string().trim().max(1500).optional().or(z.literal('')),
  lines: z.array(lineInputSchema).min(1).max(50),
});

const patchActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('UPDATE_DRAFT'),
    docId: z.string().uuid(),
    payload: documentPayloadSchema.omit({ mode: true, docKind: true }),
  }),
  z.object({
    action: z.literal('ISSUE_AND_FOLLOW'),
    docId: z.string().uuid(),
    followInRecover: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('CONVERT_TO_INVOICE'),
    docId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('CREATE_CREDIT_NOTE'),
    docId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('RECORD_PAYMENT'),
    docId: z.string().uuid(),
    fullPayment: z.boolean().optional(),
    amountInput: z.union([z.string(), z.number()]).optional(),
    method: z.enum(['VIREMENT', 'CARTE', 'CHEQUE', 'ESPECES', 'AUTRE']).default('VIREMENT'),
    date: z.string().optional(),
    note: z.string().trim().max(240).optional(),
  }),
  z.object({
    action: z.literal('UPDATE_QUOTE_STATUS'),
    docId: z.string().uuid(),
    status: z.enum(['ACCEPTED', 'DECLINED', 'EXPIRED']),
  }),
]);

function normalizeLines(rawLines: z.infer<typeof lineInputSchema>[]): QuickDocumentLine[] | null {
  const result: QuickDocumentLine[] = [];
  for (const item of rawLines) {
    const unitPriceCents =
      typeof item.unit_price_cents === 'number'
        ? item.unit_price_cents
        : parseAmountToCents(item.unitPriceInput);
    if (unitPriceCents === null || unitPriceCents < 0) return null;
    result.push({
      label: item.label,
      quantity: item.quantity,
      unit: item.unit?.trim() || undefined,
      unit_price_cents: unitPriceCents,
      discount_pct: item.discount_pct ?? 0,
      vat_rate_bps: item.vat_rate_bps ?? 2000,
    });
  }
  return result;
}

async function upsertContactForDoc(
  supabase: SupabaseClient,
  workspaceId: string,
  countryCode: string,
  defaultLocale: string,
  data: {
    clientName: string;
    clientFirstName?: string;
    clientEmail: string;
  }
): Promise<string> {
  const cleanEmail = data.clientEmail.trim().toLowerCase();
  const { data: existing } = await supabase
    .from('contacts')
    .select('id')
    .eq('workspace_id', workspaceId)
    .ilike('email_primary', cleanEmail)
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    return existing.id;
  }

  const { data: created, error } = await supabase
    .from('contacts')
    .insert({
      workspace_id: workspaceId,
      display_name: data.clientName,
      first_name: data.clientFirstName?.trim() || null,
      email_primary: cleanEmail,
      country_code: countryCode,
      locale: defaultLocale,
    })
    .select('id')
    .single();

  if (error || !created) {
    throw new Error('CONTACT_CREATE_FAILED');
  }
  return created.id;
}

async function createLinkedReceivable(
  supabase: SupabaseClient,
  params: {
    workspaceId: string;
    contactId: string;
    docKind: 'QUOTE' | 'INVOICE' | 'CREDIT_NOTE' | 'QUICK_INVOICE';
    docNumber: string;
    issueDate: string;
    dueDate: string;
    currency: string;
    totalCents: number;
    amountPaidCents: number;
    notes: string | null;
  }
): Promise<string | null> {
  if (params.docKind === 'CREDIT_NOTE') return null;

  const isQuote = params.docKind === 'QUOTE';
  const playbookType = isQuote ? 'QUOTE_FOLLOWUP' : 'INVOICE_RECOVERY';
  const docType = isQuote ? 'QUOTE' : 'INVOICE';

  const { data: pb } = await supabase
    .from('playbooks')
    .select('id')
    .eq('workspace_id', params.workspaceId)
    .eq('playbook_type', playbookType)
    .maybeSingle();

  const { data: receivable, error } = await supabase
    .from('receivables')
    .insert({
      workspace_id: params.workspaceId,
      contact_id: params.contactId,
      playbook_id: pb?.id ?? null,
      doc_type: docType,
      doc_number: params.docNumber,
      issue_date: params.issueDate,
      due_date: params.dueDate,
      currency: params.currency,
      total_cents: params.totalCents,
      amount_paid_cents: Math.min(params.totalCents, params.amountPaidCents),
      context_note: params.notes,
      source_software_hint: 'Avelonn Devis & Factures',
    })
    .select('id')
    .single();

  if (error || !receivable) {
    console.error('[quick-docs] createLinkedReceivable failed:', error?.message);
    return null;
  }

  return receivable.id;
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const db = getBestDbClient(supabase);

  const url = new URL(request.url);
  const docKind = url.searchParams.get('docKind');
  const status = url.searchParams.get('status');

  let query = db
    .from('quick_documents')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (docKind && docKind !== 'ALL') {
    query = query.eq('doc_kind', docKind);
  }
  if (status && status !== 'ALL') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'QUERY_FAILED' }, { status: 500 });
  }
  return NextResponse.json({ docs: data ?? [] });
}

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

  const parsed = documentPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const db = getBestDbClient(supabase);

  const d = parsed.data;
  const lines = normalizeLines(d.lines);
  if (!lines || lines.length === 0) {
    return NextResponse.json({ error: 'INVALID_LINE_PRICE' }, { status: 400 });
  }

  const totals = computeDocumentTotals(lines, Boolean(workspace.vat_exempt_293b));
  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
  const issueDate = isValidISODate(d.issueDate) ? d.issueDate : todayISO;
  const dueDate = isValidISODate(d.dueDate) ? d.dueDate : addDaysISO(issueDate, 30);

  let contactId: string;
  try {
    contactId = await upsertContactForDoc(
      db,
      workspace.id,
      workspace.country_code,
      workspace.default_locale,
      {
        clientName: d.clientName,
        clientFirstName: d.clientFirstName || undefined,
        clientEmail: d.clientEmail,
      }
    );
  } catch {
    return NextResponse.json({ error: 'CONTACT_CREATE_FAILED' }, { status: 500 });
  }

  const isDraft = d.mode === 'DRAFT';
  let docNumber: string | null = null;
  if (!isDraft) {
    const issueYear = Number(issueDate.slice(0, 4)) || new Date().getUTCFullYear();
    const { data: seqNum, error: seqErr } = await db.rpc('next_document_number', {
      p_workspace_id: workspace.id,
      p_doc_kind: d.docKind,
      p_year: issueYear,
    });
    if (seqErr || !seqNum) {
      console.warn('[quick-docs] next_document_number RPC failed, using TS fallback:', seqErr?.message);
      docNumber = await computeFallbackDocumentNumber(db, workspace.id, d.docKind, issueYear);
    } else {
      docNumber = String(seqNum);
    }
  }

  const initialStatus = isDraft
    ? 'DRAFT'
    : d.mode === 'ISSUE_AND_FOLLOW' && d.docKind !== 'CREDIT_NOTE'
    ? 'TRANSFERRED_TO_RECOVER'
    : 'ISSUED';

  const isLocked = !isDraft && d.docKind !== 'QUOTE';

  const { data: createdDoc, error: docErr } = await db
    .from('quick_documents')
    .insert({
      workspace_id: workspace.id,
      contact_id: contactId,
      doc_kind: d.docKind,
      doc_number: docNumber,
      temp_reference: docNumber ?? 'BROUILLON',
      issue_date: issueDate,
      due_date: dueDate,
      currency: d.currency,
      lines_json: lines,
      subtotal_ht_cents: totals.subtotalHtCents,
      vat_total_cents: totals.vatTotalCents,
      vat_breakdown_json: totals.vatBreakdown,
      total_cents: totals.totalTtcCents,
      amount_paid_cents: 0,
      payments_json: [],
      client_name: d.clientName,
      client_first_name: d.clientFirstName || null,
      client_email: d.clientEmail.trim().toLowerCase(),
      client_address: d.clientAddress || null,
      client_siren: d.clientSiren || null,
      client_vat: d.clientVat || null,
      purchase_order_ref: d.purchaseOrderRef || null,
      payment_terms_text: d.paymentTermsText || '30 jours à réception',
      notes: d.notes || null,
      status: initialStatus,
      is_locked: isLocked,
    })
    .select('*')
    .single();

  if (docErr || !createdDoc) {
    console.error('[quick-docs] insert failed:', docErr?.message);
    return NextResponse.json({ error: 'DOC_CREATE_FAILED' }, { status: 500 });
  }

  let linkedReceivableId: string | null = null;
  if (d.mode === 'ISSUE_AND_FOLLOW' && docNumber && d.docKind !== 'CREDIT_NOTE') {
    linkedReceivableId = await createLinkedReceivable(db, {
      workspaceId: workspace.id,
      contactId,
      docKind: d.docKind,
      docNumber,
      issueDate,
      dueDate,
      currency: d.currency,
      totalCents: totals.totalTtcCents,
      amountPaidCents: 0,
      notes: d.notes || null,
    });
    if (linkedReceivableId) {
      await supabase
        .from('quick_documents')
        .update({ linked_receivable_id: linkedReceivableId })
        .eq('id', createdDoc.id);
    }
  }

  return NextResponse.json({
    ok: true,
    doc: { ...createdDoc, linked_receivable_id: linkedReceivableId },
    linkedReceivableId,
  });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = patchActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const db = getBestDbClient(supabase);

  const safeResolveReceivable = async (
    receivableId: string,
    newStatus: 'CONVERTED' | 'ARCHIVED' | 'PAID' | 'WON' | 'LOST'
  ) => {
    const rpcRes = await supabase.rpc('resolve_receivable', {
      p_receivable_id: receivableId,
      p_new_status: newStatus,
    });
    if (!rpcRes.error) return;
    const patch: Record<string, unknown> = { status: newStatus, reminders_paused: true };
    if (newStatus === 'PAID') {
      const { data: cur } = await db
        .from('receivables')
        .select('total_cents, last_contacted_at')
        .eq('id', receivableId)
        .eq('workspace_id', workspace.id)
        .maybeSingle();
      patch.paid_at = new Date().toISOString();
      if (cur) {
        patch.amount_paid_cents = cur.total_cents;
        if (cur.last_contacted_at) patch.recovered_by_avelonn = true;
      }
    }
    await db
      .from('receivables')
      .update(patch)
      .eq('id', receivableId)
      .eq('workspace_id', workspace.id);
    await db
      .from('reminder_logs')
      .update({ status: 'CANCELLED', skip_reason: 'RESOLVED_BY_USER' })
      .eq('receivable_id', receivableId)
      .eq('workspace_id', workspace.id)
      .in('status', ['DRAFT_REVIEW', 'QUEUED']);
  };

  const { data: docRaw } = await db
    .from('quick_documents')
    .select('*')
    .eq('id', parsed.data.docId)
    .eq('workspace_id', workspace.id)
    .maybeSingle();
  if (!docRaw) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const doc = docRaw as QuickDocumentRow;
  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);

  if (parsed.data.action === 'UPDATE_DRAFT') {
    if (doc.is_locked) {
      return NextResponse.json({ error: 'LOCKED_DOCUMENT' }, { status: 400 });
    }
    const p = parsed.data.payload;
    const lines = normalizeLines(p.lines);
    if (!lines) return NextResponse.json({ error: 'INVALID_LINE_PRICE' }, { status: 400 });
    const totals = computeDocumentTotals(lines, Boolean(workspace.vat_exempt_293b));
    const issueDate = isValidISODate(p.issueDate) ? p.issueDate : doc.issue_date;
    const dueDate = isValidISODate(p.dueDate) ? p.dueDate : doc.due_date ?? addDaysISO(issueDate, 30);

    const { data: updated, error } = await db
      .from('quick_documents')
      .update({
        currency: p.currency,
        issue_date: issueDate,
        due_date: dueDate,
        lines_json: lines,
        subtotal_ht_cents: totals.subtotalHtCents,
        vat_total_cents: totals.vatTotalCents,
        vat_breakdown_json: totals.vatBreakdown,
        total_cents: totals.totalTtcCents,
        client_name: p.clientName,
        client_first_name: p.clientFirstName || null,
        client_email: p.clientEmail.trim().toLowerCase(),
        client_address: p.clientAddress || null,
        client_siren: p.clientSiren || null,
        client_vat: p.clientVat || null,
        purchase_order_ref: p.purchaseOrderRef || null,
        payment_terms_text: p.paymentTermsText || doc.payment_terms_text,
        notes: p.notes || null,
      })
      .eq('id', doc.id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, doc: updated });
  }

  if (parsed.data.action === 'ISSUE_AND_FOLLOW') {
    const normalizedKind = doc.doc_kind === 'QUICK_INVOICE' ? 'INVOICE' : doc.doc_kind;
    let docNumber = doc.doc_number;
    if (!docNumber) {
      const issueYear = Number(doc.issue_date.slice(0, 4)) || new Date().getUTCFullYear();
      const { data: seqNum, error: seqErr } = await db.rpc('next_document_number', {
        p_workspace_id: workspace.id,
        p_doc_kind: normalizedKind,
        p_year: issueYear,
      });
      if (seqErr || !seqNum) {
        docNumber = await computeFallbackDocumentNumber(db, workspace.id, normalizedKind, issueYear);
      } else {
        docNumber = String(seqNum);
      }
    }

    let linkedReceivableId = doc.linked_receivable_id;
    if (parsed.data.followInRecover && !linkedReceivableId && normalizedKind !== 'CREDIT_NOTE') {
      let contactId = doc.contact_id;
      if (!contactId && doc.client_email && doc.client_name) {
        contactId = await upsertContactForDoc(
          db,
          workspace.id,
          workspace.country_code,
          workspace.default_locale,
          {
            clientName: doc.client_name,
            clientFirstName: doc.client_first_name ?? undefined,
            clientEmail: doc.client_email,
          }
        );
      }
      if (contactId) {
        linkedReceivableId = await createLinkedReceivable(db, {
          workspaceId: workspace.id,
          contactId,
          docKind: normalizedKind,
          docNumber,
          issueDate: doc.issue_date,
          dueDate: doc.due_date ?? addDaysISO(doc.issue_date, 30),
          currency: doc.currency,
          totalCents: doc.total_cents,
          amountPaidCents: doc.amount_paid_cents ?? 0,
          notes: doc.notes,
        });
      }
    }

    const nextStatus =
      parsed.data.followInRecover && linkedReceivableId
        ? 'TRANSFERRED_TO_RECOVER'
        : doc.status === 'DRAFT'
        ? 'ISSUED'
        : doc.status;

    const updateFields: Record<string, unknown> = {
      status: nextStatus,
      linked_receivable_id: linkedReceivableId,
    };
    if (!doc.doc_number) {
      updateFields.doc_number = docNumber;
      updateFields.temp_reference = docNumber;
    }
    if (!doc.is_locked && normalizedKind !== 'QUOTE') {
      updateFields.is_locked = true;
    }

    const { data: updated, error } = await db
      .from('quick_documents')
      .update(updateFields)
      .eq('id', doc.id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json({ error: 'ISSUE_FAILED' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, doc: updated });
  }

  if (parsed.data.action === 'CONVERT_TO_INVOICE') {
    if (doc.doc_kind !== 'QUOTE') {
      return NextResponse.json({ error: 'ONLY_QUOTE_CAN_CONVERT' }, { status: 400 });
    }

    const { data: draftInvoice, error: invErr } = await db
      .from('quick_documents')
      .insert({
        workspace_id: workspace.id,
        contact_id: doc.contact_id,
        doc_kind: 'INVOICE',
        doc_number: null,
        temp_reference: 'BROUILLON',
        issue_date: todayISO,
        due_date: addDaysISO(todayISO, 30),
        currency: doc.currency,
        lines_json: doc.lines_json,
        subtotal_ht_cents: doc.subtotal_ht_cents ?? doc.total_cents,
        vat_total_cents: doc.vat_total_cents ?? 0,
        vat_breakdown_json: doc.vat_breakdown_json ?? [],
        total_cents: doc.total_cents,
        amount_paid_cents: 0,
        payments_json: [],
        client_name: doc.client_name,
        client_first_name: doc.client_first_name,
        client_email: doc.client_email,
        client_address: doc.client_address,
        client_siren: doc.client_siren,
        client_vat: doc.client_vat,
        purchase_order_ref: doc.purchase_order_ref,
        payment_terms_text: doc.payment_terms_text ?? '30 jours à réception',
        notes: doc.notes,
        status: 'DRAFT',
        is_locked: false,
        source_quote_id: doc.id,
      })
      .select('*')
      .maybeSingle();

    if (invErr || !draftInvoice) {
      return NextResponse.json({ error: 'CONVERT_FAILED' }, { status: 500 });
    }

    const { data: updatedQuote } = await db
      .from('quick_documents')
      .update({ status: 'CONVERTED' })
      .eq('id', doc.id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .maybeSingle();

    if (doc.linked_receivable_id) {
      await safeResolveReceivable(doc.linked_receivable_id, 'CONVERTED');
    }

    return NextResponse.json({ ok: true, doc: updatedQuote ?? doc, newDoc: draftInvoice });
  }

  if (parsed.data.action === 'CREATE_CREDIT_NOTE') {
    if (doc.doc_kind !== 'INVOICE' && doc.doc_kind !== 'QUICK_INVOICE') {
      return NextResponse.json({ error: 'ONLY_INVOICE_CAN_CREDIT' }, { status: 400 });
    }
    if (doc.status === 'DRAFT' || doc.status === 'CREDITED') {
      return NextResponse.json({ error: 'INVALID_INVOICE_STATE' }, { status: 400 });
    }

    const creditYear = Number(todayISO.slice(0, 4)) || new Date().getUTCFullYear();
    const { data: seqNum, error: seqErr } = await db.rpc('next_document_number', {
      p_workspace_id: workspace.id,
      p_doc_kind: 'CREDIT_NOTE',
      p_year: creditYear,
    });
    const creditNumber =
      seqErr || !seqNum
        ? await computeFallbackDocumentNumber(db, workspace.id, 'CREDIT_NOTE', creditYear)
        : String(seqNum);

    const { data: creditDoc, error: creditErr } = await db
      .from('quick_documents')
      .insert({
        workspace_id: workspace.id,
        contact_id: doc.contact_id,
        doc_kind: 'CREDIT_NOTE',
        doc_number: creditNumber,
        temp_reference: creditNumber,
        issue_date: todayISO,
        due_date: todayISO,
        currency: doc.currency,
        lines_json: doc.lines_json,
        subtotal_ht_cents: doc.subtotal_ht_cents ?? doc.total_cents,
        vat_total_cents: doc.vat_total_cents ?? 0,
        vat_breakdown_json: doc.vat_breakdown_json ?? [],
        total_cents: doc.total_cents,
        amount_paid_cents: 0,
        payments_json: [],
        client_name: doc.client_name,
        client_first_name: doc.client_first_name,
        client_email: doc.client_email,
        client_address: doc.client_address,
        client_siren: doc.client_siren,
        client_vat: doc.client_vat,
        purchase_order_ref: doc.purchase_order_ref,
        payment_terms_text: `Annulation de la facture ${doc.doc_number ?? doc.temp_reference ?? ''}`.trim(),
        notes: `Avoir émis en annulation de la facture ${doc.doc_number ?? doc.temp_reference ?? ''}`.trim(),
        status: 'ISSUED',
        is_locked: true,
        credited_invoice_id: doc.id,
      })
      .select('*')
      .maybeSingle();

    if (creditErr || !creditDoc) {
      return NextResponse.json({ error: 'CREDIT_NOTE_CREATE_FAILED' }, { status: 500 });
    }

    const { data: updatedInvoice } = await db
      .from('quick_documents')
      .update({ status: 'CREDITED' })
      .eq('id', doc.id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .maybeSingle();

    if (doc.linked_receivable_id) {
      await safeResolveReceivable(doc.linked_receivable_id, 'ARCHIVED');
    }

    return NextResponse.json({ ok: true, doc: updatedInvoice ?? doc, newDoc: creditDoc });
  }

  if (parsed.data.action === 'RECORD_PAYMENT') {
    if (doc.doc_kind !== 'INVOICE' && doc.doc_kind !== 'QUICK_INVOICE') {
      return NextResponse.json({ error: 'ONLY_INVOICE_PAYMENT' }, { status: 400 });
    }

    const prevPaid = doc.amount_paid_cents ?? 0;
    const remaining = Math.max(0, doc.total_cents - prevPaid);
    if (remaining === 0) {
      return NextResponse.json({ error: 'ALREADY_PAID' }, { status: 400 });
    }

    const addedCents = parsed.data.fullPayment
      ? remaining
      : parseAmountToCents(parsed.data.amountInput);

    if (addedCents === null || addedCents <= 0) {
      return NextResponse.json({ error: 'INVALID_PAYMENT_AMOUNT' }, { status: 400 });
    }

    const payDate = isValidISODate(parsed.data.date) ? parsed.data.date : todayISO;
    const appliedCents = Math.min(remaining, addedCents);
    const nextPaid = prevPaid + appliedCents;
    const isNowFull = nextPaid >= doc.total_cents;

    const existingPayments = Array.isArray(doc.payments_json) ? doc.payments_json : [];
    const newEntry: ManualPaymentEntry = {
      date: payDate,
      amount_cents: appliedCents,
      method: parsed.data.method,
      note: parsed.data.note,
    };

    const { data: updated, error } = await db
      .from('quick_documents')
      .update({
        amount_paid_cents: nextPaid,
        payments_json: [...existingPayments, newEntry],
        status: isNowFull ? 'PAID' : 'PARTIALLY_PAID',
      })
      .eq('id', doc.id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json({ error: 'PAYMENT_UPDATE_FAILED' }, { status: 500 });
    }

    if (doc.linked_receivable_id) {
      if (isNowFull) {
        await safeResolveReceivable(doc.linked_receivable_id, 'PAID');
      } else {
        await db
          .from('receivables')
          .update({ amount_paid_cents: nextPaid })
          .eq('id', doc.linked_receivable_id)
          .eq('workspace_id', workspace.id);
      }
    }

    return NextResponse.json({ ok: true, doc: updated });
  }

  if (parsed.data.action === 'UPDATE_QUOTE_STATUS') {
    if (doc.doc_kind !== 'QUOTE') {
      return NextResponse.json({ error: 'ONLY_QUOTE' }, { status: 400 });
    }
    const { data: updated, error } = await db
      .from('quick_documents')
      .update({ status: parsed.data.status })
      .eq('id', doc.id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json({ error: 'STATUS_UPDATE_FAILED' }, { status: 500 });
    }

    if (doc.linked_receivable_id) {
      if (parsed.data.status === 'ACCEPTED') {
        await safeResolveReceivable(doc.linked_receivable_id, 'WON');
      } else if (parsed.data.status === 'DECLINED' || parsed.data.status === 'EXPIRED') {
        await safeResolveReceivable(doc.linked_receivable_id, 'LOST');
      }
    }

    return NextResponse.json({ ok: true, doc: updated });
  }

  return NextResponse.json({ error: 'UNSUPPORTED_ACTION' }, { status: 400 });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const url = new URL(request.url);
  const docId = url.searchParams.get('id');
  if (!docId || !z.string().uuid().safeParse(docId).success) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const db = getBestDbClient(supabase);

  const { data: doc } = await db
    .from('quick_documents')
    .select('id, is_locked')
    .eq('id', docId)
    .eq('workspace_id', workspace.id)
    .maybeSingle();

  if (!doc) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (doc.is_locked) {
    return NextResponse.json({ error: 'LOCKED_DOCUMENT_CANNOT_BE_DELETED' }, { status: 400 });
  }

  const { error } = await db
    .from('quick_documents')
    .delete()
    .eq('id', docId)
    .eq('workspace_id', workspace.id);

  if (error) {
    return NextResponse.json({ error: 'DELETE_FAILED' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
