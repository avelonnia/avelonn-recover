import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getEffectivePlanLimits } from '@/config/plans';
import { formatMoney } from '@/lib/billing/money';
import type {
  AiChatMessageRow,
  AiChatThreadRow,
  ReceivableRow,
  WorkspaceRow,
} from '@/lib/types';

const postSchema = z.object({
  threadId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(2).max(4000),
});

function startOfCurrentMonthISO(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

function buildFallbackAssistantReply(params: {
  question: string;
  workspace: WorkspaceRow;
  overdueList: Array<{ doc_number: string; due_date: string; balance_due_cents: number; currency: string; client: string }>;
  quotesList: Array<{ doc_number: string; due_date: string; balance_due_cents: number; currency: string; client: string }>;
}): string {
  const q = params.question.toLowerCase();

  if (q.includes('mention') || q.includes('obligatoire') || q.includes('293') || q.includes('facture b2b')) {
    return [
      'Voici les mentions obligatoires de base d’une facture B2B en France :',
      '• **Identité émetteur** : raison sociale, forme juridique, adresse du siège, SIREN/SIRET, ville RCS, et capital social le cas échéant.',
      '• **Identité client** : raison sociale, adresse de facturation (et SIREN/n° TVA si applicable).',
      '• **Numérotation** : numéro unique, séquentiel et sans trou (`FA-AAAA-XXX`), date d’émission et date d’échéance.',
      '• **Montants** : désignation précise, quantité, prix unitaire HT, taux de TVA applicable, Total HT et Total TTC (ou mention *« TVA non applicable, art. 293 B du CGI »*).',
      '• **Retard B2B** : taux des pénalités de retard + indemnité forfaitaire de recouvrement de **40 €** + conditions d’escompte.',
      '',
      '_Astuce : vous pouvez vérifier et compléter toutes ces mentions dans **Paramètres → Identité légale**._',
    ].join('\n');
  }

  if (q.includes('rédige') || q.includes('relance douce') || q.includes('retard')) {
    const top = params.overdueList[0];
    if (top) {
      return [
        `Voici une proposition de relance douce pour votre plus gros retard (**${top.doc_number}** — ${top.client}, **${formatMoney(top.balance_due_cents, top.currency, 'fr')}**) :`,
        '',
        `**Objet :** Rappel amiable — facture ${top.doc_number}`,
        '',
        `Bonjour,`,
        `Je me permets de revenir vers vous au sujet de la facture ${top.doc_number} d’un montant de ${formatMoney(top.balance_due_cents, top.currency, 'fr')}, arrivée à échéance le ${top.due_date}.`,
        `Pourriez-vous me confirmer si le virement est bien programmé cette semaine ? Si le règlement a déjà été émis, merci de simplement répondre à ce message.`,
        '',
        params.workspace.signature_text || `Bien cordialement,\n${params.workspace.company_name}`,
        '',
        '_Note : aucun email n’est envoyé automatiquement depuis ce chat — copiez ce texte ou utilisez votre file « À approuver aujourd’hui »._',
      ].join('\n');
    }
  }

  const overdueTotal = params.overdueList.reduce((acc, r) => acc + r.balance_due_cents, 0);
  const quotesTotal = params.quotesList.reduce((acc, r) => acc + r.balance_due_cents, 0);

  return [
    `Synthèse actuelle de votre espace **${params.workspace.company_name}** :`,
    `• **Factures en retard** : ${params.overdueList.length} dossier(s) pour un total de **${formatMoney(overdueTotal, params.workspace.reporting_currency, 'fr')}**.`,
    `• **Devis & suivis en cours** : ${params.quotesList.length} dossier(s) représentant **${formatMoney(quotesTotal, params.workspace.reporting_currency, 'fr')}**.`,
    params.overdueList.length > 0
      ? `• **Priorité n°1** : relancer **${params.overdueList[0].doc_number}** (${params.overdueList[0].client} — ${formatMoney(params.overdueList[0].balance_due_cents, params.overdueList[0].currency, 'fr')}).`
      : '• Aucun impayé critique détecté pour l’instant. Vous pouvez importer un PDF ou créer un devis dans **Devis & Factures**.',
    '',
    'Souhaitez-vous que je vous aide à rédiger un message personnalisé ou à définir une stratégie pour un dossier précis ?',
  ].join('\n');
}

async function callModelAssistant(params: {
  systemContext: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<string | null> {
  const apiKey = process.env.VISION_API_KEY?.trim();
  if (!apiKey) return null;

  const provider = (process.env.VISION_PROVIDER || 'gemini').toLowerCase();
  const model = process.env.VISION_MODEL || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini');

  try {
    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = params.history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemContext }] },
          contents,
          generationConfig: { temperature: 0.35 },
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        model,
        temperature: 0.35,
        messages: [
          { role: 'system', content: params.systemContext },
          ...params.history.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: 'Authentification requise.' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, plan_tier')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });

  const url = new URL(request.url);
  const threadId = url.searchParams.get('threadId');

  const [{ data: threads }, { count: usedThisMonth }] = await Promise.all([
    supabase
      .from('ai_chat_threads')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('updated_at', { ascending: false })
      .limit(30),
    supabase
      .from('ai_chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id)
      .eq('role', 'user')
      .gte('created_at', startOfCurrentMonthISO()),
  ]);

  const activeThreadId = threadId ?? threads?.[0]?.id ?? null;
  let messages: AiChatMessageRow[] = [];
  if (activeThreadId) {
    const { data: msgs } = await supabase
      .from('ai_chat_messages')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('thread_id', activeThreadId)
      .order('created_at', { ascending: true })
      .limit(100);
    messages = (msgs ?? []) as AiChatMessageRow[];
  }

  return NextResponse.json({
    threads: (threads ?? []) as AiChatThreadRow[],
    activeThreadId,
    messages,
    usedThisMonth: usedThisMonth ?? 0,
  });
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

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: 'Saisissez un message d’au moins 2 caractères.' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('*')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });

  const ws = workspace as WorkspaceRow;
  const limits = getEffectivePlanLimits(ws.plan_tier, user.email);

  if (!limits.aiChatEnabled) {
    return NextResponse.json(
      { message: 'L’Assistant IA est réservé aux abonnements Standard et Pro.' },
      { status: 403 }
    );
  }

  const { count: usedThisMonth } = await supabase
    .from('ai_chat_messages')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', ws.id)
    .eq('role', 'user')
    .gte('created_at', startOfCurrentMonthISO());

  if ((usedThisMonth ?? 0) >= limits.aiChatMonthlyLimit) {
    return NextResponse.json(
      {
        message: `Vous avez atteint votre quota mensuel de ${limits.aiChatMonthlyLimit} messages Assistant IA.`,
      },
      { status: 429 }
    );
  }

  let threadId = parsed.data.threadId ?? null;
  if (!threadId) {
    const title = parsed.data.message.slice(0, 60) + (parsed.data.message.length > 60 ? '…' : '');
    const { data: createdThread, error: threadErr } = await supabase
      .from('ai_chat_threads')
      .insert({ workspace_id: ws.id, title })
      .select('id')
      .single();
    if (threadErr || !createdThread) {
      return NextResponse.json({ message: 'Impossible de créer la conversation.' }, { status: 500 });
    }
    threadId = createdThread.id;
  }

  const { data: userMsg, error: msgErr } = await supabase
    .from('ai_chat_messages')
    .insert({
      thread_id: threadId,
      workspace_id: ws.id,
      role: 'user',
      content: parsed.data.message,
    })
    .select('*')
    .single();
  if (msgErr || !userMsg) {
    return NextResponse.json({ message: 'Impossible d’enregistrer le message.' }, { status: 500 });
  }

  // Load workspace context in read-only (EXCLUDING private contact internal_notes)
  const [{ data: recs }, { data: meetings }, { data: historyMsgs }] = await Promise.all([
    supabase
      .from('receivables')
      .select(
        'id, doc_type, doc_number, due_date, total_cents, balance_due_cents, currency, status, last_contacted_at, contacts(display_name, first_name, preferred_name, relation_tone, relationship_context, tags)'
      )
      .eq('workspace_id', ws.id)
      .order('due_date', { ascending: true })
      .limit(35),
    supabase
      .from('meeting_notes')
      .select('meeting_type, meeting_date, ai_next_action, ai_summary_json')
      .eq('workspace_id', ws.id)
      .order('meeting_date', { ascending: false })
      .limit(10),
    supabase
      .from('ai_chat_messages')
      .select('role, content')
      .eq('workspace_id', ws.id)
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true })
      .limit(16),
  ]);

  const hydratedRecs = (recs ?? []) as Array<
    Pick<
      ReceivableRow,
      'id' | 'doc_type' | 'doc_number' | 'due_date' | 'total_cents' | 'balance_due_cents' | 'currency' | 'status' | 'last_contacted_at'
    > & {
      contacts?:
        | {
            display_name: string;
            first_name: string | null;
            preferred_name: string | null;
            relation_tone: string;
            relationship_context: string | null;
            tags: string[];
          }
        | Array<{
            display_name: string;
            first_name: string | null;
            preferred_name: string | null;
            relation_tone: string;
            relationship_context: string | null;
            tags: string[];
          }>
        | null;
    }
  >;

  const overdueList = hydratedRecs
    .filter((r) => r.doc_type === 'INVOICE' && (r.status === 'OVERDUE' || r.status === 'STOPPED_MAX_ATTEMPTS'))
    .sort((a, b) => b.balance_due_cents - a.balance_due_cents)
    .map((r) => {
      const c = Array.isArray(r.contacts) ? r.contacts[0] : r.contacts;
      return {
        doc_number: r.doc_number,
        due_date: r.due_date,
        balance_due_cents: r.balance_due_cents,
        currency: r.currency,
        client: c?.display_name ?? 'Client',
      };
    });

  const quotesList = hydratedRecs
    .filter((r) => (r.doc_type === 'QUOTE' || r.doc_type === 'CALL_FOLLOWUP') && r.status === 'PENDING')
    .map((r) => {
      const c = Array.isArray(r.contacts) ? r.contacts[0] : r.contacts;
      return {
        doc_number: r.doc_number,
        due_date: r.due_date,
        balance_due_cents: r.balance_due_cents,
        currency: r.currency,
        client: c?.display_name ?? 'Client',
      };
    });

  const contextLines = [
    `Entreprise : ${ws.company_name} (Franchise TVA 293 B : ${ws.vat_exempt_293b ? 'Oui' : 'Non'})`,
    `Dossiers actifs (${hydratedRecs.length}) :`,
    ...hydratedRecs.slice(0, 20).map((r) => {
      const c = Array.isArray(r.contacts) ? r.contacts[0] : r.contacts;
      return `- ${r.doc_type} ${r.doc_number} | Client: ${c?.display_name ?? 'N/A'} | Statut: ${r.status} | Reste: ${formatMoney(r.balance_due_cents, r.currency, 'fr')} | Échéance: ${r.due_date} | Relancé: ${r.last_contacted_at ? 'Oui' : 'Jamais'}${c?.relationship_context ? ` | Contexte: ${c.relationship_context}` : ''}`;
    }),
    `Dernières notes post-RDV (${(meetings ?? []).length}) :`,
    ...(meetings ?? []).map(
      (m) => `- ${m.meeting_date} (${m.meeting_type}) : ${m.ai_next_action ?? ''}`
    ),
  ];

  const systemContext = `Tu es l'Assistant IA d'Avelonn Recover pour l'entreprise "${ws.company_name}".
Règles impératives :
1. Réponds en français clair, structuré et actionnable.
2. N'envoie jamais d'email ni ne modifie aucune facture automatiquement (précise que l'utilisateur garde toujours le contrôle final).
3. Rappelle au besoin que tes conseils d'organisation et de rédaction ne remplacent pas un expert-comptable ou un conseil juridique.
4. Appuie-toi uniquement sur les données publiques/relationnelles ci-dessous :
${contextLines.join('\n')}`;

  const modelHistory = ((historyMsgs ?? []) as Array<{ role: 'user' | 'assistant'; content: string }>).slice(-12);
  const aiReply =
    (await callModelAssistant({ systemContext, history: modelHistory })) ??
    buildFallbackAssistantReply({
      question: parsed.data.message,
      workspace: ws,
      overdueList,
      quotesList,
    });

  const { data: assistantMsg } = await supabase
    .from('ai_chat_messages')
    .insert({
      thread_id: threadId,
      workspace_id: ws.id,
      role: 'assistant',
      content: aiReply,
    })
    .select('*')
    .single();

  await supabase
    .from('ai_chat_threads')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', threadId)
    .eq('workspace_id', ws.id);

  return NextResponse.json({
    threadId,
    userMessage: userMsg as AiChatMessageRow,
    assistantMessage: assistantMsg as AiChatMessageRow,
    usedThisMonth: (usedThisMonth ?? 0) + 1,
  });
}

export async function DELETE(request: Request) {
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
  if (!workspace) return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });

  const url = new URL(request.url);
  const threadId = url.searchParams.get('threadId');
  if (!threadId || !z.string().uuid().safeParse(threadId).success) {
    return NextResponse.json({ message: 'Conversation invalide.' }, { status: 400 });
  }

  await supabase
    .from('ai_chat_threads')
    .delete()
    .eq('id', threadId)
    .eq('workspace_id', workspace.id);

  return NextResponse.json({ ok: true });
}
