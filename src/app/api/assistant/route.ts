import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { getEffectivePlanLimits } from '@/config/plans';
import { formatMoney } from '@/lib/billing/money';
import { resolveAiConfig } from '@/lib/ai/provider';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';
import type {
  AiChatMessageRow,
  AiChatThreadRow,
  ReceivableRow,
  WorkspaceRow,
} from '@/lib/types';

const postSchema = z.object({
  threadId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(2).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      })
    )
    .max(20)
    .optional(),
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
  const signature =
    params.workspace.signature_text?.trim() ||
    `Bien cordialement,\n${params.workspace.sender_name || params.workspace.company_name}`;
  const topOverdue = params.overdueList[0];
  const topQuote = params.quotesList[0];
  const overdueTotal = params.overdueList.reduce((acc, r) => acc + r.balance_due_cents, 0);
  const quotesTotal = params.quotesList.reduce((acc, r) => acc + r.balance_due_cents, 0);

  // Salutations / aide générale
  if (
    /^(bonjour|salut|hello|hi|coucou|bonsoir|aide|help)\b/.test(q.trim()) &&
    q.trim().length < 40
  ) {
    return [
      `Bonjour ! Je suis l’Assistant IA d’**${params.workspace.company_name}**.`,
      '',
      'Je peux vous aider immédiatement sur :',
      '• **Synthèse de trésorerie** : vos factures en retard et devis en attente.',
      '• **Rédaction de relances** : douce, ferme, dernière relance (J+30), devis dormant ou en anglais.',
      '• **Cadre légal B2B** : mentions obligatoires, pénalités, indemnité forfaitaire de 40 €, franchise TVA 293 B, QR SEPA.',
      '• **Stratégie Playbooks** : différence entre Manuel, Co-pilote et Automatique.',
      '',
      '_Aucun email n’est jamais envoyé sans votre validation._',
    ].join('\n');
  }

  // Relance en anglais
  if (q.includes('anglais') || q.includes('english') || q.includes('en eng')) {
    const docRef = topOverdue?.doc_number ?? 'FA-2026-XXX';
    const amount = topOverdue
      ? formatMoney(topOverdue.balance_due_cents, topOverdue.currency, 'en')
      : '€X,XXX.XX';
    const due = topOverdue?.due_date ?? '[due date]';
    return [
      'Here is a polite and clear English payment reminder ready to adapt:',
      '',
      `**Subject:** Friendly reminder — Invoice ${docRef}`,
      '',
      'Hello,',
      '',
      `I hope you are doing well. I am following up regarding invoice **${docRef}** for **${amount}**, which was due on ${due}.`,
      'Could you please confirm if the wire transfer has been scheduled? If payment has already been sent, feel free to reply to this email so we can update our records.',
      '',
      'Best regards,',
      params.workspace.sender_name || params.workspace.company_name,
      '',
      '_Note: no email is sent automatically from this chat._',
    ].join('\n');
  }

  // Mentions légales B2B / SEPA / 293B / 40€
  if (
    q.includes('mention') ||
    q.includes('obligatoire') ||
    q.includes('293') ||
    q.includes('facture b2b') ||
    q.includes('40') ||
    q.includes('pénalité') ||
    q.includes('penalite') ||
    q.includes('sepa') ||
    q.includes('iban') ||
    q.includes('qr')
  ) {
    return [
      'Voici les points essentiels pour une facture B2B conforme en France :',
      '• **Identité émetteur** : raison sociale, forme juridique, adresse du siège, SIREN/SIRET, ville RCS, capital social (ou mention EI).',
      '• **Identité client** : raison sociale, adresse de facturation, SIREN / n° TVA intracommunautaire si applicable.',
      '• **Numérotation** : numéro unique, séquentiel et sans trou (`FA-AAAA-XXX`), date d’émission et date d’échéance.',
      '• **Montants** : désignation, quantité, prix unitaire HT, taux de TVA, Total HT / TTC (ou mention *« TVA non applicable, art. 293 B du CGI »*).',
      '• **Retard B2B** : taux des pénalités de retard + indemnité forfaitaire de recouvrement de **40 €** + conditions d’escompte.',
      '• **Règlement direct (SEPA)** : indiquez vos propres IBAN / BIC et activez le **QR code EPC** local dans *Paramètres* pour faciliter le virement direct sans intermédiaire.',
      '',
      '_Rappel : ces indications sont pratiques et ne remplacent pas un expert-comptable ou un conseil juridique._',
    ].join('\n');
  }

  // Relance ferme / mise en demeure / J+30
  if (
    q.includes('ferme') ||
    q.includes('mise en demeure') ||
    q.includes('j+30') ||
    q.includes('dernière') ||
    q.includes('derniere') ||
    q.includes('dernier rappel') ||
    q.includes('contentieux')
  ) {
    const docRef = topOverdue?.doc_number ?? 'FA-2026-XXX';
    const client = topOverdue?.client ?? 'votre entreprise';
    const amount = topOverdue
      ? formatMoney(topOverdue.balance_due_cents, topOverdue.currency, 'fr')
      : '[montant]';
    const due = topOverdue?.due_date ?? '[date d’échéance]';
    return [
      `Voici un modèle de **relance ferme**${topOverdue ? ` pour **${docRef}** (${client})` : ''} :`,
      '',
      `**Objet :** Dernier rappel avant escalade — Facture ${docRef}`,
      '',
      'Bonjour,',
      '',
      `Malgré nos précédents rappels, la facture **${docRef}** d’un montant de **${amount}**, échue le ${due}, demeure impayée à ce jour.`,
      'Sauf erreur ou virement déjà en cours de traitement, je vous remercie de bien vouloir procéder au règlement sous **8 jours** ou de nous indiquer immédiatement si un point bloque sa validation.',
      'À défaut de retour dans ce délai, nous nous verrons contraints d’appliquer les conditions de retard prévues aux CGV et d’engager une procédure de recouvrement amiable.',
      '',
      signature,
      '',
      '_Astuce : pour une mise en demeure formelle, privilégiez un courrier recommandé avec AR et faites valider le texte par un professionnel juridique si l’enjeu est élevé._',
    ].join('\n');
  }

  // Relance de devis dormant
  if (q.includes('devis') || q.includes('proposition') || q.includes('quote')) {
    const docRef = topQuote?.doc_number ?? 'DV-2026-XXX';
    const client = topQuote?.client ?? 'ce prospect';
    const amount = topQuote
      ? formatMoney(topQuote.balance_due_cents, topQuote.currency, 'fr')
      : '[montant]';
    return [
      `Voici une proposition de **suivi de devis**${topQuote ? ` pour **${docRef}** (${client} — **${amount}**)` : ''} :`,
      '',
      `**Objet :** Des questions concernant le devis ${docRef} ?`,
      '',
      'Bonjour,',
      '',
      `Je reviens vers vous au sujet du devis **${docRef}** (${amount}) transmis récemment.`,
      'Avez-vous eu l’occasion d’en prendre connaissance ? Je reste disponible pour ajuster le périmètre, répondre à une question ou bloquer un créneau de démarrage dès que cela vous convient.',
      '',
      signature,
      '',
      '_Aucun email n’est envoyé automatiquement : vous pouvez adapter ce texte puis l’utiliser depuis votre Tableau de bord ou Scénarios emails._',
    ].join('\n');
  }

  // Playbooks / modes d'automatisation
  if (q.includes('playbook') || q.includes('manuel') || q.includes('co-pilote') || q.includes('copilote') || q.includes('automatique')) {
    return [
      'Voici comment choisir le bon mode dans **Playbooks** :',
      '• **Manuel** : aucun envoi automatique. Idéal pour un client stratégique ou sensible — vous copiez/ouvrez le brouillon et marquez l’envoi vous-même.',
      '• **Co-pilote (recommandé)** : Avelonn prépare chaque relance à la bonne date et l’ajoute à votre file *« À approuver »*. Rien ne part sans votre clic.',
      '• **Automatique** : les relances partent aux jours ouvrés depuis votre boîte mail connectée (ou expéditeur vérifié) et se mettent immédiatement en pause si le client répond.',
      '',
      '**Conseil cadence B2B** : `J-3, J0, J+7, J+15, J+30` pour les factures, et `J+3, J+7, J+14` pour les devis dormants.',
    ].join('\n');
  }

  // Relance douce / email de relance
  if (
    q.includes('rédige') ||
    q.includes('redige') ||
    q.includes('écris') ||
    q.includes('ecris') ||
    q.includes('mail') ||
    q.includes('email') ||
    q.includes('relance') ||
    q.includes('retard')
  ) {
    const docRef = topOverdue?.doc_number ?? 'FA-2026-XXX';
    const client = topOverdue?.client ?? 'votre client';
    const amount = topOverdue
      ? formatMoney(topOverdue.balance_due_cents, topOverdue.currency, 'fr')
      : '[montant]';
    const due = topOverdue?.due_date ?? '[date d’échéance]';
    return [
      topOverdue
        ? `Voici une proposition de relance douce pour votre plus gros retard (**${docRef}** — ${client}, **${amount}**) :`
        : 'Voici un modèle de relance douce prêt à être personnalisé :',
      '',
      `**Objet :** Rappel amiable — facture ${docRef}`,
      '',
      'Bonjour,',
      '',
      `Je me permets de revenir vers vous au sujet de la facture **${docRef}** d’un montant de **${amount}**, arrivée à échéance le ${due}.`,
      'Pourriez-vous me confirmer si le virement est bien programmé cette semaine ? Si le règlement a déjà été émis, merci de simplement répondre à ce message.',
      '',
      signature,
      '',
      '_Note : aucun email n’est envoyé automatiquement depuis ce chat — copiez ce texte ou utilisez votre file « À approuver »._',
    ].join('\n');
  }

  // Synthèse trésorerie / défaut
  return [
    `Synthèse actuelle de votre espace **${params.workspace.company_name}** :`,
    `• **Factures en retard** : ${params.overdueList.length} dossier(s) pour un total de **${formatMoney(overdueTotal, params.workspace.reporting_currency, 'fr')}**.`,
    `• **Devis & suivis en cours** : ${params.quotesList.length} dossier(s) représentant **${formatMoney(quotesTotal, params.workspace.reporting_currency, 'fr')}**.`,
    topOverdue
      ? `• **Priorité n°1** : relancer **${topOverdue.doc_number}** (${topOverdue.client} — ${formatMoney(topOverdue.balance_due_cents, topOverdue.currency, 'fr')}).`
      : '• Aucun impayé critique détecté pour l’instant. Vous pouvez importer un PDF ou créer un devis dans **Devis & Factures**.',
    '',
    'Demandez-moi par exemple : *« Rédige une relance douce »*, *« Relance ferme J+30 »*, *« Relance en anglais »*, *« Relance devis »* ou *« Mentions obligatoires B2B »*.',
  ].join('\n');
}

async function callModelAssistant(params: {
  systemContext: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<string | null> {
  const ai = resolveAiConfig();
  if (!ai) return null;

  for (const model of ai.models) {
    try {
      if (ai.provider === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.apiKey)}`;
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
        if (res.status === 404) continue;
        if (!res.ok) return null;
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
        continue;
      }

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ai.apiKey}`,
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
      if (res.status === 404) continue;
      if (!res.ok) return null;
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch {
      continue;
    }
  }

  return null;
}

type HydratedReceivable = Pick<
  ReceivableRow,
  | 'id'
  | 'doc_type'
  | 'doc_number'
  | 'due_date'
  | 'total_cents'
  | 'balance_due_cents'
  | 'currency'
  | 'status'
  | 'last_contacted_at'
> & {
  contacts?:
    | {
        display_name: string;
        first_name: string | null;
        preferred_name?: string | null;
        relation_tone?: string;
        relationship_context?: string | null;
        tags?: string[];
      }
    | Array<{
        display_name: string;
        first_name: string | null;
        preferred_name?: string | null;
        relation_tone?: string;
        relationship_context?: string | null;
        tags?: string[];
      }>
    | null;
};

async function loadReceivablesForAssistant(
  db: ReturnType<typeof getBestDbClient>,
  workspaceId: string
): Promise<HydratedReceivable[]> {
  try {
    const { data, error } = await db
      .from('receivables')
      .select(
        'id, doc_type, doc_number, due_date, total_cents, balance_due_cents, currency, status, last_contacted_at, contacts(display_name, first_name, preferred_name, relation_tone, relationship_context, tags)'
      )
      .eq('workspace_id', workspaceId)
      .order('due_date', { ascending: true })
      .limit(35);

    if (!error && data) {
      return data as unknown as HydratedReceivable[];
    }

    const fallback = await db
      .from('receivables')
      .select(
        'id, doc_type, doc_number, due_date, total_cents, balance_due_cents, currency, status, last_contacted_at, contacts(display_name, first_name)'
      )
      .eq('workspace_id', workspaceId)
      .order('due_date', { ascending: true })
      .limit(35);

    return ((fallback.data ?? []) as unknown) as HydratedReceivable[];
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: 'Authentification requise.' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });

  const db = getBestDbClient(supabase);
  const url = new URL(request.url);
  const threadId = url.searchParams.get('threadId');

  let threads: AiChatThreadRow[] = [];
  let usedThisMonth = 0;

  try {
    const [threadsRes, countRes] = await Promise.all([
      db
        .from('ai_chat_threads')
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('updated_at', { ascending: false })
        .limit(30),
      db
        .from('ai_chat_messages')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspace.id)
        .eq('role', 'user')
        .gte('created_at', startOfCurrentMonthISO()),
    ]);
    if (!threadsRes.error && threadsRes.data) {
      threads = threadsRes.data as AiChatThreadRow[];
    }
    if (!countRes.error && typeof countRes.count === 'number') {
      usedThisMonth = countRes.count;
    }
  } catch {
    // Gracefully degrade when ai_chat_* tables are not migrated yet
  }

  const activeThreadId = threadId ?? threads[0]?.id ?? null;
  let messages: AiChatMessageRow[] = [];
  if (activeThreadId) {
    try {
      const { data: msgs, error: msgErr } = await db
        .from('ai_chat_messages')
        .select('*')
        .eq('workspace_id', workspace.id)
        .eq('thread_id', activeThreadId)
        .order('created_at', { ascending: true })
        .limit(100);
      if (!msgErr && msgs) {
        messages = msgs as AiChatMessageRow[];
      }
    } catch {
      messages = [];
    }
  }

  return NextResponse.json({
    threads,
    activeThreadId,
    messages,
    usedThisMonth,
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

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });

  const ws = workspace as WorkspaceRow;
  const db = getBestDbClient(supabase);
  const limits = getEffectivePlanLimits(ws.plan_tier, user.email);

  if (!limits.aiChatEnabled) {
    return NextResponse.json(
      { message: 'L’Assistant IA est réservé aux abonnements Standard et Pro.' },
      { status: 403 }
    );
  }

  let usedThisMonth = 0;
  try {
    const { count, error } = await db
      .from('ai_chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', ws.id)
      .eq('role', 'user')
      .gte('created_at', startOfCurrentMonthISO());
    if (!error && typeof count === 'number') {
      usedThisMonth = count;
    }
  } catch {
    usedThisMonth = 0;
  }

  if (usedThisMonth >= limits.aiChatMonthlyLimit) {
    return NextResponse.json(
      {
        message: `Vous avez atteint votre quota mensuel de ${limits.aiChatMonthlyLimit} messages Assistant IA.`,
      },
      { status: 429 }
    );
  }

  const nowIso = new Date().toISOString();
  let persistedStorage = true;
  let threadId = parsed.data.threadId ?? null;

  if (!threadId) {
    const title = parsed.data.message.slice(0, 60) + (parsed.data.message.length > 60 ? '…' : '');
    try {
      const { data: createdThread, error: threadErr } = await db
        .from('ai_chat_threads')
        .insert({ workspace_id: ws.id, title })
        .select('id')
        .maybeSingle();
      if (!threadErr && createdThread?.id) {
        threadId = String(createdThread.id);
      } else {
        persistedStorage = false;
        threadId = crypto.randomUUID();
      }
    } catch {
      persistedStorage = false;
      threadId = crypto.randomUUID();
    }
  }

  let userMsg: AiChatMessageRow = {
    id: crypto.randomUUID(),
    thread_id: threadId,
    workspace_id: ws.id,
    role: 'user',
    content: parsed.data.message,
    created_at: nowIso,
  };

  if (persistedStorage) {
    try {
      const { data: insertedUserMsg, error: msgErr } = await db
        .from('ai_chat_messages')
        .insert({
          thread_id: threadId,
          workspace_id: ws.id,
          role: 'user',
          content: parsed.data.message,
        })
        .select('*')
        .maybeSingle();
      if (!msgErr && insertedUserMsg) {
        userMsg = insertedUserMsg as AiChatMessageRow;
      } else {
        persistedStorage = false;
      }
    } catch {
      persistedStorage = false;
    }
  }

  // Load workspace context in read-only (EXCLUDING private contact internal_notes)
  const [hydratedRecs, meetingsResult, historyResult] = await Promise.all([
    loadReceivablesForAssistant(db, ws.id),
    (async () => {
      try {
        const { data, error } = await db
          .from('meeting_notes')
          .select('meeting_type, meeting_date, ai_next_action, ai_summary_json')
          .eq('workspace_id', ws.id)
          .order('meeting_date', { ascending: false })
          .limit(10);
        return error ? [] : data ?? [];
      } catch {
        return [];
      }
    })(),
    persistedStorage
      ? (async () => {
          try {
            const { data, error } = await db
              .from('ai_chat_messages')
              .select('role, content')
              .eq('workspace_id', ws.id)
              .eq('thread_id', threadId)
              .order('created_at', { ascending: true })
              .limit(16);
            return error ? null : (data as Array<{ role: 'user' | 'assistant'; content: string }> | null);
          } catch {
            return null;
          }
        })()
      : Promise.resolve(null),
  ]);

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
    `Dernières notes post-RDV (${meetingsResult.length}) :`,
    ...meetingsResult.map(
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

  const fallbackHistory = [
    ...(parsed.data.history ?? []).slice(-10),
    { role: 'user' as const, content: parsed.data.message },
  ];
  const modelHistory =
    historyResult && historyResult.length > 0 ? historyResult.slice(-12) : fallbackHistory;

  const aiReply =
    (await callModelAssistant({ systemContext, history: modelHistory })) ??
    buildFallbackAssistantReply({
      question: parsed.data.message,
      workspace: ws,
      overdueList,
      quotesList,
    });

  let assistantMsg: AiChatMessageRow = {
    id: crypto.randomUUID(),
    thread_id: threadId,
    workspace_id: ws.id,
    role: 'assistant',
    content: aiReply,
    created_at: new Date().toISOString(),
  };

  if (persistedStorage) {
    try {
      const { data: insertedAssistant, error: assistantErr } = await db
        .from('ai_chat_messages')
        .insert({
          thread_id: threadId,
          workspace_id: ws.id,
          role: 'assistant',
          content: aiReply,
        })
        .select('*')
        .maybeSingle();
      if (!assistantErr && insertedAssistant) {
        assistantMsg = insertedAssistant as AiChatMessageRow;
      }

      await db
        .from('ai_chat_threads')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', threadId)
        .eq('workspace_id', ws.id);
    } catch {
      // Return synthesized assistantMsg cleanly even if thread update fails
    }
  }

  return NextResponse.json({
    threadId,
    userMessage: userMsg,
    assistantMessage: assistantMsg,
    usedThisMonth: usedThisMonth + 1,
    persisted: persistedStorage,
  });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: 'Authentification requise.' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ message: 'Espace introuvable.' }, { status: 404 });

  const url = new URL(request.url);
  const threadId = url.searchParams.get('threadId');
  if (!threadId || !z.string().uuid().safeParse(threadId).success) {
    return NextResponse.json({ message: 'Conversation invalide.' }, { status: 400 });
  }

  const db = getBestDbClient(supabase);
  try {
    await db
      .from('ai_chat_threads')
      .delete()
      .eq('id', threadId)
      .eq('workspace_id', workspace.id);
  } catch {
    // Non-blocking if ai_chat_threads is absent
  }

  return NextResponse.json({ ok: true });
}
