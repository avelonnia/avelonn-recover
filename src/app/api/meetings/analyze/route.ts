import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getEffectivePlanLimits, isTrialExpired, type PlanTier } from '@/config/plans';
import { addDaysISO, todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRelationTone, MeetingType, WorkspaceRow } from '@/lib/types';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';
import { resolveAiConfig } from '@/lib/ai/provider';

const analyzeSchema = z.object({
  meetingType: z.enum(['CALL', 'VIDEO', 'IN_PERSON', 'EVENT']).default('CALL'),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  rawNotes: z.string().trim().min(5).max(8000),
  contactName: z.string().trim().max(150).optional().default(''),
  contactFirstName: z.string().trim().max(80).optional().default(''),
  relationTone: z.enum(['WARM_VOUS', 'FORMAL_VOUS', 'TU']).default('WARM_VOUS'),
  docNumber: z.string().trim().max(80).optional().default(''),
});

interface AnalyzedMeetingPayload {
  summary: string[];
  objections: string[];
  nextAction: string;
  suggestedDueDate: string;
  relationshipCue: string;
  followupSubject: string;
  followupBody: string;
  aiPowered: boolean;
}

function buildHeuristicAnalysis(
  input: z.infer<typeof analyzeSchema>,
  workspace: WorkspaceRow,
  todayISO: string
): AnalyzedMeetingPayload {
  const sentences = input.rawNotes
    .split(/[\n.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
  const summary = sentences.slice(0, 3);
  if (summary.length === 0) {
    summary.push('Échange consigné — suivi post-rendez-vous à planifier.');
  }

  const lower = input.rawNotes.toLowerCase();
  const objections: string[] = [];
  if (lower.includes('budget') || lower.includes('prix') || lower.includes('tarif') || lower.includes('coût')) {
    objections.push('Validation budget / tarif mentionnée');
  }
  if (lower.includes('associé') || lower.includes('directeur') || lower.includes('équipe') || lower.includes('valider')) {
    objections.push('Validation interne / décisionnaire tiers attendue');
  }
  if (lower.includes('délai') || lower.includes('planning') || lower.includes('mois prochain') || lower.includes('semaine')) {
    objections.push('Contrainte de calendrier ou démarrage à confirmer');
  }

  const suggestedDueDate = addDaysISO(todayISO, 2);
  const docMention = input.docNumber ? ` concernant ${input.docNumber}` : '';
  const firstName = input.contactFirstName.trim();
  const isTu = input.relationTone === 'TU';

  const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,';
  const signature = workspace.signature_text?.trim() || `Bien cordialement,\n${workspace.sender_name || workspace.company_name}`;

  const bodyLines = isTu
    ? [
        greeting,
        '',
        `Merci pour notre échange${docMention}. Voici un court récapitulatif des points abordés :`,
        ...summary.map((item) => `• ${item}`),
        '',
        'Dis-moi dès que tu as pu avancer de ton côté ou si tu veux que l’on ajuste un point.',
        '',
        signature,
      ]
    : [
        greeting,
        '',
        `Merci pour notre échange${docMention}. Comme convenu, je vous partage un bref récapitulatif :`,
        ...summary.map((item) => `• ${item}`),
        '',
        'Je reste à votre disposition pour toute précision ou pour planifier la suite.',
        '',
        signature,
      ];

  const meetingLabelMap: Record<MeetingType, string> = {
    CALL: 'notre appel',
    VIDEO: 'notre visio',
    IN_PERSON: 'notre rendez-vous',
    EVENT: 'notre échange',
  };

  return {
    summary,
    objections,
    nextAction: `Envoyer un email de suivi personnalisé${docMention} et confirmer l’avancement.`,
    suggestedDueDate,
    relationshipCue: summary[0] ?? '',
    followupSubject: input.docNumber
      ? `Suite à ${meetingLabelMap[input.meetingType]} — ${input.docNumber}`
      : `Suite à ${meetingLabelMap[input.meetingType]} — ${input.contactName || workspace.company_name}`,
    followupBody: bodyLines.join('\n'),
    aiPowered: false,
  };
}

async function callModelForMeeting(
  input: z.infer<typeof analyzeSchema>,
  workspace: WorkspaceRow,
  todayISO: string
): Promise<AnalyzedMeetingPayload | null> {
  const ai = resolveAiConfig();
  if (!ai) return null;

  const toneInstruction: Record<ContactRelationTone, string> = {
    TU: 'Tutoiement naturel et cordial en français.',
    WARM_VOUS: 'Vouvoiement chaleureux et professionnel en français.',
    FORMAL_VOUS: 'Vouvoiement formel et structuré en français.',
  };

  const prompt = `Tu es l'assistant commercial d'Avelonn Recover. Analyse ces notes brutes de rendez-vous et réponds UNIQUEMENT en JSON valide avec les clés suivantes :
{
  "summary": ["puce 1", "puce 2", "puce 3"],
  "objections": ["objection éventuelle"],
  "nextAction": "prochaine action concrète recommandée",
  "suggestedDueDate": "YYYY-MM-DD",
  "relationshipCue": "court repère relationnel humain (1 phrase max)",
  "followupSubject": "objet d'email sobre et efficace",
  "followupBody": "corps de l'email prêt à envoyer avec signature"
}
Date du jour : ${todayISO}.
Ton demandé : ${toneInstruction[input.relationTone]}
Prénom contact : ${input.contactFirstName || '(non précisé)'}
Entreprise / Contact : ${input.contactName || '(non précisé)'}
Document lié : ${input.docNumber || '(aucun)'}
Signature à utiliser : ${workspace.signature_text || workspace.company_name}
Notes brutes :
${input.rawNotes}`;

  for (const model of ai.models) {
    try {
      let rawText = '';
      if (ai.provider === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
        });
        if (res.status === 404) continue;
        if (!res.ok) return null;
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      } else {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ai.apiKey}`,
          },
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        if (res.status === 404) continue;
        if (!res.ok) return null;
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        rawText = data.choices?.[0]?.message?.content ?? '';
      }

      const parsedJson = JSON.parse(rawText.replace(/^```json\s*|\s*```$/g, '').trim()) as Partial<AnalyzedMeetingPayload>;
      if (!parsedJson.followupSubject || !parsedJson.followupBody) return null;

      return {
        summary: Array.isArray(parsedJson.summary) ? parsedJson.summary.slice(0, 4).map(String) : [],
        objections: Array.isArray(parsedJson.objections) ? parsedJson.objections.slice(0, 4).map(String) : [],
        nextAction: String(parsedJson.nextAction || 'Envoyer le suivi post-RDV'),
        suggestedDueDate:
          typeof parsedJson.suggestedDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsedJson.suggestedDueDate)
            ? parsedJson.suggestedDueDate
            : addDaysISO(todayISO, 2),
        relationshipCue: String(parsedJson.relationshipCue || ''),
        followupSubject: String(parsedJson.followupSubject),
        followupBody: String(parsedJson.followupBody),
        aiPowered: true,
      };
    } catch {
      continue;
    }
  }
  return null;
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
    return NextResponse.json({ message: 'Données invalides.' }, { status: 400 });
  }

  const parsed = analyzeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: 'Saisissez au moins quelques mots de compte-rendu.' }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) {
    return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });
  }

  const ws = workspace as WorkspaceRow;
  if (isTrialExpired(ws, Date.now(), user.email)) {
    return NextResponse.json(
      { message: 'Votre essai est terminé. Choisissez Standard ou Pro pour continuer.' },
      { status: 403 }
    );
  }

  const limits = getEffectivePlanLimits((ws.plan_tier as PlanTier) ?? 'TRIAL', user.email);
  if (!limits.meetingNotesAiEnabled) {
    return NextResponse.json(
      {
        error: 'PRO_REQUIRED',
        message: 'Les notes post-réunion IA sont incluses dans la formule Pro (50 / mois).',
      },
      { status: 403 }
    );
  }

  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  let usedNotes = 0;
  try {
    const { getBestDbClient } = await import('@/lib/supabase/admin');
    const db = getBestDbClient(supabase);
    const { count, error } = await db
      .from('meeting_notes')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', ws.id)
      .gte('created_at', monthStart);
    if (!error && typeof count === 'number') {
      usedNotes = count;
    }
  } catch {
    usedNotes = 0;
  }

  if (usedNotes >= limits.maxMeetingNotesMonthly) {
    return NextResponse.json(
      {
        error: 'MEETING_NOTES_QUOTA_REACHED',
        message: `Plafond de ${limits.maxMeetingNotesMonthly} notes post-réunion IA par mois atteint pour votre formule.`,
      },
      { status: 402 }
    );
  }

  const todayISO = todayInTimezoneISO(ws.reminder_timezone);
  const aiResult = await callModelForMeeting(parsed.data, ws, todayISO);
  const result = aiResult ?? buildHeuristicAnalysis(parsed.data, ws, todayISO);

  return NextResponse.json(result);
}
