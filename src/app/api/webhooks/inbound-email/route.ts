import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { timingSafeEqualStr } from '@/lib/security/tokens';
import { validateUploadBuffer } from '@/lib/security/file-validation';
import { extractReceivableWithVision } from '@/lib/recover/vision-extractor';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import { DOC_TYPE_TO_PLAYBOOK } from '@/lib/i18n';

const attachmentSchema = z.object({
  filename: z.string().max(180),
  contentBase64: z.string().min(16),
});

const inboundSchema = z.object({
  to: z.union([z.string().email(), z.array(z.string().email()).min(1)]),
  from: z.string().max(240).optional(),
  subject: z.string().max(300).optional(),
  text: z.string().max(12000).optional(),
  attachments: z.array(attachmentSchema).max(5).optional().default([]),
});

export async function POST(request: Request) {
  const env = getServerEnv();
  const authHeader = request.headers.get('authorization') ?? '';
  const secretHeader = request.headers.get('x-inbound-secret') ?? '';
  const presentedSecret = secretHeader || (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '');

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = inboundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const recipients = Array.isArray(parsed.data.to) ? parsed.data.to : [parsed.data.to];
  const normalizedRecipients = recipients.map((r) => r.trim().toLowerCase());

  const admin = createSupabaseAdmin();
  const { data: integration } = await admin
    .from('integrations')
    .select('workspace_id, inbound_alias_email')
    .eq('provider', 'INBOUND_EMAIL')
    .eq('status', 'ACTIVE')
    .in('inbound_alias_email', normalizedRecipients)
    .maybeSingle();

  if (!integration) {
    return NextResponse.json({ error: 'UNKNOWN_ALIAS' }, { status: 404 });
  }

  const { data: workspace } = await admin
    .from('workspaces')
    .select('id, default_locale, country_code, reporting_currency, reminder_timezone, inbound_webhook_secret')
    .eq('id', integration.workspace_id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const globalValid = timingSafeEqualStr(presentedSecret, env.INBOUND_WEBHOOK_SECRET);
  const wsValid = Boolean(
    workspace.inbound_webhook_secret &&
      timingSafeEqualStr(presentedSecret, workspace.inbound_webhook_secret)
  );
  if (!globalValid && !wsValid) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  for (const att of parsed.data.attachments) {
    const bytes = new Uint8Array(Buffer.from(att.contentBase64, 'base64'));
    const validation = validateUploadBuffer(bytes);
    if (!validation.ok) continue;

    const ext = validation.mime === 'application/pdf'
      ? 'pdf'
      : validation.mime === 'image/png'
      ? 'png'
      : validation.mime === 'image/webp'
      ? 'webp'
      : 'jpg';
    const storagePath = `${workspace.id}/${crypto.randomUUID()}.${ext}`;

    await admin.storage
      .from('recover-pdfs')
      .upload(storagePath, bytes, { contentType: validation.mime, upsert: false });

    const draft = await extractReceivableWithVision({
      bytes,
      mime: validation.mime,
      fileName: att.filename || `inbound.${ext}`,
    });

    if (!draft.contactEmail) {
      return NextResponse.json({
        ok: true,
        queuedForReview: true,
        storagePath,
        warnings: draft.warnings,
      });
    }

    const { data: existingContact } = await admin
      .from('contacts')
      .select('id')
      .eq('workspace_id', workspace.id)
      .eq('email_primary', draft.contactEmail)
      .maybeSingle();

    let contactId = existingContact?.id;
    if (!contactId) {
      const { data: newContact } = await admin
        .from('contacts')
        .insert({
          workspace_id: workspace.id,
          display_name: draft.contactName || draft.contactEmail,
          first_name: draft.contactFirstName,
          email_primary: draft.contactEmail,
          email_cc: draft.contactCc,
          locale: draft.language,
          country_code: draft.countryHint,
        })
        .select('id')
        .single();
      contactId = newContact?.id;
    }

    if (!contactId) {
      return NextResponse.json({ error: 'CONTACT_CREATE_FAILED' }, { status: 500 });
    }

    const playbookType = DOC_TYPE_TO_PLAYBOOK[draft.docType];
    const { data: playbook } = await admin
      .from('playbooks')
      .select('id')
      .eq('workspace_id', workspace.id)
      .eq('playbook_type', playbookType)
      .maybeSingle();

    const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
    const dueDate = draft.dueDate ?? todayISO;
    const totalCents = draft.totalCents ?? 0;

    const { data: receivable } = await admin
      .from('receivables')
      .insert({
        workspace_id: workspace.id,
        contact_id: contactId,
        playbook_id: playbook?.id ?? null,
        doc_type: draft.docType,
        doc_number: draft.docNumber || `INB-${Date.now().toString().slice(-6)}`,
        issue_date: draft.issueDate,
        due_date: dueDate,
        currency: draft.currency,
        total_cents: totalCents,
        amount_paid_cents: draft.amountPaidCents,
        status: draft.docType === 'INVOICE' && dueDate < todayISO && totalCents > draft.amountPaidCents ? 'OVERDUE' : 'PENDING',
        pdf_storage_path: storagePath,
        external_payment_url: null,
        source_software_hint: draft.sourceSoftwareHint ?? 'inbound_email',
      })
      .select('id')
      .single();

    await admin
      .from('integrations')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('workspace_id', workspace.id)
      .eq('provider', 'INBOUND_EMAIL');

    return NextResponse.json({ ok: true, receivableId: receivable?.id ?? null });
  }

  return NextResponse.json({ ok: true, ignored: true, reason: 'NO_VALID_ATTACHMENT' });
}
