import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { isValidISODate, todayInTimezoneISO } from '@/lib/billing/dates';
import { DOC_TYPE_TO_PLAYBOOK } from '@/lib/i18n';

const lineSchema = z.object({
  label: z.string().trim().min(1).max(200),
  quantity: z.number().min(0.01).max(100000),
  unit_price_cents: z.number().int().min(0).max(1_000_000_000),
});

const createQuickDocSchema = z.object({
  doc_kind: z.enum(['QUOTE', 'QUICK_INVOICE']),
  temp_reference: z.string().trim().min(1).max(80),
  client_name: z.string().trim().min(1).max(160),
  client_email: z.string().trim().email(),
  issue_date: z.string().refine((v) => isValidISODate(v)),
  due_date: z.string().refine((v) => isValidISODate(v)),
  currency: z.enum(['EUR', 'USD', 'GBP', 'CHF']).default('EUR'),
  lines: z.array(lineSchema).min(1).max(40),
  notes: z.string().max(2000).nullable().optional(),
  transferToRecover: z.boolean().default(false),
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

  const parsed = createQuickDocSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const input = parsed.data;
  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, default_locale, country_code, reminder_timezone')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const emailLower = input.client_email.toLowerCase();
  const { data: existingContact } = await supabase
    .from('contacts')
    .select('id')
    .eq('workspace_id', workspace.id)
    .eq('email_primary', emailLower)
    .maybeSingle();

  let contactId = existingContact?.id;
  if (!contactId) {
    const { data: newContact } = await supabase
      .from('contacts')
      .insert({
        workspace_id: workspace.id,
        display_name: input.client_name,
        email_primary: emailLower,
        locale: workspace.default_locale,
        country_code: workspace.country_code,
      })
      .select('id')
      .single();
    contactId = newContact?.id;
  }

  const totalCents = input.lines.reduce(
    (sum, line) => sum + Math.round(line.quantity * line.unit_price_cents),
    0
  );

  let linkedReceivableId: string | null = null;
  if (input.transferToRecover && contactId) {
    const docType = input.doc_kind === 'QUOTE' ? 'QUOTE' : 'INVOICE';
    const playbookType = DOC_TYPE_TO_PLAYBOOK[docType];
    const { data: pb } = await supabase
      .from('playbooks')
      .select('id')
      .eq('workspace_id', workspace.id)
      .eq('playbook_type', playbookType)
      .maybeSingle();

    const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
    const { data: rec } = await supabase
      .from('receivables')
      .insert({
        workspace_id: workspace.id,
        contact_id: contactId,
        playbook_id: pb?.id ?? null,
        doc_type: docType,
        doc_number: input.temp_reference,
        issue_date: input.issue_date,
        due_date: input.due_date,
        currency: input.currency,
        total_cents: totalCents,
        amount_paid_cents: 0,
        status: docType === 'INVOICE' && input.due_date < todayISO && totalCents > 0 ? 'OVERDUE' : 'PENDING',
        source_software_hint: 'quick_docs',
      })
      .select('id')
      .single();
    linkedReceivableId = rec?.id ?? null;
  }

  const { data: doc, error } = await supabase
    .from('quick_documents')
    .insert({
      workspace_id: workspace.id,
      contact_id: contactId ?? null,
      doc_kind: input.doc_kind,
      temp_reference: input.temp_reference,
      issue_date: input.issue_date,
      due_date: input.due_date,
      currency: input.currency,
      lines_json: input.lines,
      total_cents: totalCents,
      notes: input.notes ?? null,
      status: linkedReceivableId ? 'TRANSFERRED_TO_RECOVER' : 'DRAFT',
      linked_receivable_id: linkedReceivableId,
    })
    .select('*')
    .single();

  if (error || !doc) {
    return NextResponse.json({ error: 'CREATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, doc, linkedReceivableId });
}
