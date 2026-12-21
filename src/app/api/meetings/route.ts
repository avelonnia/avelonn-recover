import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRow, MeetingNoteRow } from '@/lib/types';

const createMeetingSchema = z.object({
  meetingType: z.enum(['CALL', 'VIDEO', 'IN_PERSON', 'EVENT']).default('CALL'),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rawNotes: z.string().trim().min(3).max(8000),
  contactId: z.string().uuid().nullable().optional(),
  quickContact: z
    .object({
      displayName: z.string().trim().min(1).max(150),
      firstName: z.string().trim().max(80).optional().default(''),
      email: z.string().trim().email(),
    })
    .nullable()
    .optional(),
  receivableId: z.string().uuid().nullable().optional(),
  quickDocumentId: z.string().uuid().nullable().optional(),
  aiSummary: z.array(z.string().trim()).max(10).default([]),
  aiObjections: z.array(z.string().trim()).max(10).default([]),
  aiNextAction: z.string().trim().max(500).nullable().optional(),
  aiSuggestedDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  aiRelationshipCues: z.string().trim().max(500).nullable().optional(),
  applyRelationshipCue: z.boolean().default(false),
  aiFollowupSubject: z.string().trim().max(300).nullable().optional(),
  aiFollowupBody: z.string().trim().max(6000).nullable().optional(),
  sendToApproval: z.boolean().default(false),
});

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: 'Authentification requise.' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ notes: [] });

  const { data: notes, error } = await supabase
    .from('meeting_notes')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('meeting_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('[meetings.GET]', error.message);
    return NextResponse.json({ message: 'Chargement impossible.' }, { status: 500 });
  }

  return NextResponse.json({ notes: (notes ?? []) as MeetingNoteRow[] });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: 'Authentification requise.' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Requête invalide.' }, { status: 400 });
  }

  const parsed = createMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: 'Vérifiez les champs de votre note.' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, reminder_timezone, reporting_currency, default_locale')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) {
    return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });
  }

  const input = parsed.data;
  let resolvedContactId = input.contactId ?? null;
  let resolvedContact: ContactRow | null = null;

  if (!resolvedContactId && input.quickContact) {
    const cleanEmail = input.quickContact.email.trim().toLowerCase();
    const { data: existing } = await supabase
      .from('contacts')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('email_primary', cleanEmail)
      .maybeSingle();

    if (existing) {
      resolvedContact = existing as ContactRow;
      resolvedContactId = resolvedContact.id;
    } else {
      const { data: createdContact, error: contactErr } = await supabase
        .from('contacts')
        .insert({
          workspace_id: workspace.id,
          display_name: input.quickContact.displayName.trim(),
          first_name: input.quickContact.firstName.trim() || null,
          preferred_name: input.quickContact.firstName.trim() || null,
          email_primary: cleanEmail,
          locale: workspace.default_locale === 'en' ? 'en' : 'fr',
          country_code: 'FR',
          relation_tone: 'WARM_VOUS',
        })
        .select('*')
        .single();

      if (contactErr || !createdContact) {
        console.error('[meetings.POST.contact]', contactErr?.message);
        return NextResponse.json({ message: 'Impossible d’enregistrer le contact.' }, { status: 500 });
      }
      resolvedContact = createdContact as ContactRow;
      resolvedContactId = resolvedContact.id;
    }
  } else if (resolvedContactId) {
    const { data: loaded } = await supabase
      .from('contacts')
      .select('*')
      .eq('id', resolvedContactId)
      .eq('workspace_id', workspace.id)
      .maybeSingle();
    resolvedContact = (loaded as ContactRow) ?? null;
  }

  // Optionally append validated relationship cue onto contact
  if (input.applyRelationshipCue && input.aiRelationshipCues?.trim() && resolvedContactId) {
    const existingCtx = resolvedContact?.relationship_context?.trim() ?? '';
    const nextCtx = existingCtx
      ? `${existingCtx}\n${input.aiRelationshipCues.trim()}`
      : input.aiRelationshipCues.trim();
    const { data: updatedContact } = await supabase
      .from('contacts')
      .update({ relationship_context: nextCtx.slice(0, 600) })
      .eq('id', resolvedContactId)
      .eq('workspace_id', workspace.id)
      .select('*')
      .single();
    if (updatedContact) {
      resolvedContact = updatedContact as ContactRow;
    }
  }

  let linkedReceivableId = input.receivableId ?? null;
  let sentToApproval = false;

  if (
    input.sendToApproval &&
    resolvedContact?.email_primary &&
    input.aiFollowupSubject?.trim() &&
    input.aiFollowupBody?.trim()
  ) {
    const todayISO = todayInTimezoneISO(workspace.reminder_timezone);

    if (!linkedReceivableId) {
      const { data: callPlaybook } = await supabase
        .from('playbooks')
        .select('id')
        .eq('workspace_id', workspace.id)
        .eq('playbook_type', 'CALL_FOLLOWUP')
        .maybeSingle();

      const shortRef = `RDV-${input.meetingDate.replace(/-/g, '').slice(2)}-${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`;

      const { data: createdRec } = await supabase
        .from('receivables')
        .insert({
          workspace_id: workspace.id,
          contact_id: resolvedContact.id,
          playbook_id: callPlaybook?.id ?? null,
          doc_type: 'CALL_FOLLOWUP',
          doc_number: shortRef,
          issue_date: input.meetingDate,
          due_date: input.aiSuggestedDueDate ?? addDaysDefault(todayISO),
          currency: workspace.reporting_currency || 'EUR',
          total_cents: 0,
          amount_paid_cents: 0,
          balance_due_cents: 0,
          status: 'PENDING',
          context_note: input.aiNextAction?.trim() || input.aiSummary[0] || null,
        })
        .select('id')
        .single();

      linkedReceivableId = createdRec?.id ?? null;
    }

    if (linkedReceivableId) {
      const { error: logErr } = await supabase.from('reminder_logs').insert({
        workspace_id: workspace.id,
        receivable_id: linkedReceivableId,
        cycle_key: 'CALL_J+1',
        trigger_type: 'MANUAL',
        recipient_email: resolvedContact.email_primary,
        cc_emails: resolvedContact.email_cc ?? [],
        bcc_emails: [],
        subject_rendered: input.aiFollowupSubject.trim(),
        body_rendered: input.aiFollowupBody.trim(),
        scheduled_for: input.aiSuggestedDueDate ?? todayISO,
        status: 'DRAFT_REVIEW',
      });
      if (!logErr) {
        sentToApproval = true;
      }
    }
  }

  const { data: note, error: noteErr } = await supabase
    .from('meeting_notes')
    .insert({
      workspace_id: workspace.id,
      contact_id: resolvedContactId,
      receivable_id: linkedReceivableId,
      quick_document_id: input.quickDocumentId ?? null,
      meeting_type: input.meetingType,
      meeting_date: input.meetingDate,
      raw_notes: input.rawNotes,
      ai_summary_json: input.aiSummary,
      ai_objections_json: input.aiObjections,
      ai_next_action: input.aiNextAction ?? null,
      ai_suggested_due_date: input.aiSuggestedDueDate ?? null,
      ai_relationship_cues: input.aiRelationshipCues ?? null,
      ai_followup_subject: input.aiFollowupSubject ?? null,
      ai_followup_body: input.aiFollowupBody ?? null,
      sent_to_approval: sentToApproval,
    })
    .select('*')
    .single();

  if (noteErr || !note) {
    console.error('[meetings.POST]', noteErr?.message);
    return NextResponse.json({ message: 'Impossible d’enregistrer la note.' }, { status: 500 });
  }

  return NextResponse.json({
    note: note as MeetingNoteRow,
    contact: resolvedContact,
    sentToApproval,
  });
}

function addDaysDefault(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 2);
  return d.toISOString().slice(0, 10);
}
