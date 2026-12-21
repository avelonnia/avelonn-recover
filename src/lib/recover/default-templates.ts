export type PlaybookType =
  | 'INVOICE_RECOVERY'
  | 'QUOTE_FOLLOWUP'
  | 'OUTBOUND_LEAD'
  | 'CALL_FOLLOWUP'
  | 'CLIENT_REACTIVATION';

export type DocType = 'INVOICE' | 'QUOTE' | 'LEAD' | 'CALL_FOLLOWUP' | 'REACTIVATION';

export interface DefaultRuleTemplate {
  playbookType: PlaybookType;
  docType: DocType;
  name: string;
  cycleKey: string;
  offsetDays: number;
  tone: 'FRIENDLY' | 'NEUTRAL' | 'FIRM' | 'FINAL';
  formatMode: 'PLAIN' | 'STYLED';
  includePaymentInstructions: boolean;
  includeLateNotice: boolean;
  includeUnsubscribeLink: boolean;
  subjectFr: string;
  bodyFr: string;
  subjectEn: string;
  bodyEn: string;
  sortOrder: number;
}

export const DEFAULT_CADENCE_BY_PLAYBOOK: Record<PlaybookType, number[]> = {
  INVOICE_RECOVERY: [-3, 0, 7, 15, 30],
  QUOTE_FOLLOWUP: [3, 7, 14],
  OUTBOUND_LEAD: [3, 7, 14],
  CALL_FOLLOWUP: [1, 5, 12],
  CLIENT_REACTIVATION: [90, 180],
};

export const DEFAULT_REMINDER_TEMPLATES: DefaultRuleTemplate[] = [
  // --- 1. IMPAYÉS & ÉCHÉANCES ---
  {
    playbookType: 'INVOICE_RECOVERY',
    docType: 'INVOICE',
    name: 'Rappel préventif J-3',
    cycleKey: 'INV_J-3',
    offsetDays: -3,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: true,
    includeLateNotice: false,
    includeUnsubscribeLink: false,
    subjectFr: 'Rappel : facture {{numero_doc}} à échéance le {{echeance}}',
    bodyFr: `{{salutation}}

Un petit mot rapide pour vous rappeler que la facture {{numero_doc}} ({{montant_du}}) arrive à échéance le {{echeance}}.

Tout est bon de votre côté pour le règlement\u00A0? Si le virement est déjà programmé, ne tenez pas compte de ce message.

{{bloc_paiement}}

Si vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.

{{signature}}`,
    subjectEn: 'Reminder: invoice {{numero_doc}} due {{echeance}}',
    bodyEn: `{{salutation}}

Just a quick heads-up that invoice {{numero_doc}} ({{montant_du}}) is due on {{echeance}}.

Please disregard if the transfer is already scheduled.

{{bloc_paiement}}

If you have already sent payment, simply reply to this email to let us know.

{{signature}}`,
    sortOrder: 1,
  },
  {
    playbookType: 'INVOICE_RECOVERY',
    docType: 'INVOICE',
    name: 'Échéance du jour J0',
    cycleKey: 'INV_J0',
    offsetDays: 0,
    tone: 'NEUTRAL',
    formatMode: 'PLAIN',
    includePaymentInstructions: true,
    includeLateNotice: false,
    includeUnsubscribeLink: false,
    subjectFr: 'Échéance aujourd’hui — facture {{numero_doc}}',
    bodyFr: `{{salutation}}

La facture {{numero_doc}} d’un montant de {{montant_du}} arrive à échéance aujourd’hui ({{echeance}}).

Vous trouverez ci-dessous les informations pour le virement. Merci de me prévenir dès qu’il est effectué ou si vous avez besoin d’un justificatif.

{{bloc_paiement}}

Si vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.

{{signature}}`,
    subjectEn: 'Due today — invoice {{numero_doc}}',
    bodyEn: `{{salutation}}

Invoice {{numero_doc}} for {{montant_du}} is due today ({{echeance}}).

Bank transfer details are listed below. Please let me know once sent or if you need anything else from my side.

{{bloc_paiement}}

If you have already sent payment, simply reply to this email to let us know.

{{signature}}`,
    sortOrder: 2,
  },
  {
    playbookType: 'INVOICE_RECOVERY',
    docType: 'INVOICE',
    name: 'Relance amiable J+7',
    cycleKey: 'INV_J+7',
    offsetDays: 7,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: true,
    includeLateNotice: false,
    includeUnsubscribeLink: false,
    subjectFr: 'Suivi facture {{numero_doc}} ({{jours_retard}} j de retard)',
    bodyFr: `{{salutation}}

Sauf erreur de ma part, la facture {{numero_doc}} ({{montant_du}}), échue le {{echeance}}, n’apparaît pas encore réglée.

Avez-vous bien reçu la pièce ou y a-t-il un point bloquant côté comptabilité\u00A0?

{{bloc_paiement}}

Si vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.

{{signature}}`,
    subjectEn: 'Following up on invoice {{numero_doc}} ({{jours_retard}} days overdue)',
    bodyEn: `{{salutation}}

It looks like invoice {{numero_doc}} ({{montant_du}}), due on {{echeance}}, is still open on our end.

Could you confirm if you have everything needed to process it?

{{bloc_paiement}}

If you have already sent payment, simply reply to this email to let us know.

{{signature}}`,
    sortOrder: 3,
  },
  {
    playbookType: 'INVOICE_RECOVERY',
    docType: 'INVOICE',
    name: 'Relance ferme J+15',
    cycleKey: 'INV_J+15',
    offsetDays: 15,
    tone: 'FIRM',
    formatMode: 'PLAIN',
    includePaymentInstructions: true,
    includeLateNotice: true,
    includeUnsubscribeLink: false,
    subjectFr: 'Second rappel — facture {{numero_doc}} échue',
    bodyFr: `{{salutation}}

Je reviens vers vous concernant la facture {{numero_doc}} ({{montant_du}}), désormais en retard de {{jours_retard}} jours.

Merci de me donner une date précise de règlement cette semaine.

{{bloc_paiement}}

{{mentions_retard}}

Si vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.

{{signature}}`,
    subjectEn: 'Second notice — overdue invoice {{numero_doc}}',
    bodyEn: `{{salutation}}

Invoice {{numero_doc}} ({{montant_du}}) is now {{jours_retard}} days past due.

Please share an expected payment date this week so we can update our records.

{{bloc_paiement}}

{{mentions_retard}}

If you have already sent payment, simply reply to this email to let us know.

{{signature}}`,
    sortOrder: 4,
  },
  {
    playbookType: 'INVOICE_RECOVERY',
    docType: 'INVOICE',
    name: 'Dernier rappel J+30',
    cycleKey: 'INV_J+30',
    offsetDays: 30,
    tone: 'FINAL',
    formatMode: 'PLAIN',
    includePaymentInstructions: true,
    includeLateNotice: true,
    includeUnsubscribeLink: false,
    subjectFr: 'Dernier rappel avant suivi : facture {{numero_doc}}',
    bodyFr: `{{salutation}}

Malgré mes précédents messages, la facture {{numero_doc}} ({{montant_du}}) demeure impayée après {{jours_retard}} jours de retard.

Sans retour ou règlement sous 48\u00A0h ouvrées, je vous appellerai directement pour faire le point sur ce dossier avant toute procédure complémentaire.

{{bloc_paiement}}

{{mentions_retard}}

Si vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.

{{signature}}`,
    subjectEn: 'Final reminder: invoice {{numero_doc}}',
    bodyEn: `{{salutation}}

Despite our earlier reminders, invoice {{numero_doc}} ({{montant_du}}) remains unpaid ({{jours_retard}} days overdue).

If we don’t hear back within 2 business days, I’ll follow up directly by phone to resolve this before taking next steps.

{{bloc_paiement}}

{{mentions_retard}}

If you have already sent payment, simply reply to this email to let us know.

{{signature}}`,
    sortOrder: 5,
  },

  // --- 2. DEVIS DORMANTS ---
  {
    playbookType: 'QUOTE_FOLLOWUP',
    docType: 'QUOTE',
    name: 'Prise de nouvelles J+3',
    cycleKey: 'QT_J+3',
    offsetDays: 3,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: false,
    subjectFr: 'Avez-vous eu le temps de voir le devis {{numero_doc}}\u00A0?',
    bodyFr: `{{salutation}}

Je voulais m’assurer que le devis {{numero_doc}} ({{montant_du}}) vous était bien parvenu.

Y a-t-il un point que vous souhaiteriez clarifier ou ajuster avant de vous décider\u00A0?

{{signature}}`,
    subjectEn: 'Any questions on quote {{numero_doc}}?',
    bodyEn: `{{salutation}}

Just checking that quote {{numero_doc}} ({{montant_du}}) landed safely in your inbox.

Let me know if you’d like to adjust the scope or clarify anything.

{{signature}}`,
    sortOrder: 1,
  },
  {
    playbookType: 'QUOTE_FOLLOWUP',
    docType: 'QUOTE',
    name: 'Relance valeur J+7',
    cycleKey: 'QT_J+7',
    offsetDays: 7,
    tone: 'NEUTRAL',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: false,
    subjectFr: 'Retour sur notre proposition {{numero_doc}}',
    bodyFr: `{{salutation}}

Je fais un rapide suivi sur le devis {{numero_doc}}. Si vous préférez qu’on en discute 10 minutes pour caler le périmètre ou le planning, dites-moi simplement deux créneaux qui vous arrangent.

{{signature}}`,
    subjectEn: 'Quick follow-up on proposal {{numero_doc}}',
    bodyEn: `{{salutation}}

Checking back in on proposal {{numero_doc}}. If a quick 10-minute call would help align on scope or timing, feel free to reply with a time that works.

{{signature}}`,
    sortOrder: 2,
  },
  {
    playbookType: 'QUOTE_FOLLOWUP',
    docType: 'QUOTE',
    name: 'Clôture polie J+14',
    cycleKey: 'QT_J+14',
    offsetDays: 14,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: false,
    subjectFr: 'Dois-je clôturer le devis {{numero_doc}}\u00A0?',
    bodyFr: `{{salutation}}

Sans retour sur le devis {{numero_doc}}, j’imagine que le projet est en pause ou décalé.

Répondez-moi simplement « Plus tard » ou « On avance » afin que je sache si je garde le créneau ouvert pour {{nom_entreprise}}.

{{signature}}`,
    subjectEn: 'Should I close out quote {{numero_doc}}?',
    bodyEn: `{{salutation}}

Since I haven’t heard back on quote {{numero_doc}}, I’ll assume the project is paused for now.

A one-line reply (“Later” or “Let’s move forward”) helps me know whether to keep capacity open for {{nom_entreprise}}.

{{signature}}`,
    sortOrder: 3,
  },

  // --- 3. PROSPECTION / LEADS ---
  {
    playbookType: 'OUTBOUND_LEAD',
    docType: 'LEAD',
    name: 'Relance 1 J+3',
    cycleKey: 'LEAD_J+3',
    offsetDays: 3,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Re : échange rapide pour {{nom_entreprise}}',
    bodyFr: `{{salutation}}

Je remonte brièvement mon message précédent au cas où il serait passé entre deux urgences. {{derniere_note}}

Est-ce un sujet d’actualité chez {{nom_entreprise}} en ce moment\u00A0?

{{signature}}`,
    subjectEn: 'Re: quick note for {{nom_entreprise}}',
    bodyEn: `{{salutation}}

Quick bump in case my last note got buried. {{derniere_note}}

Is this on the radar for {{nom_entreprise}} right now?

{{signature}}`,
    sortOrder: 1,
  },
  {
    playbookType: 'OUTBOUND_LEAD',
    docType: 'LEAD',
    name: 'Relance 2 J+7',
    cycleKey: 'LEAD_J+7',
    offsetDays: 7,
    tone: 'NEUTRAL',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Une autre piste pour {{nom_entreprise}}',
    bodyFr: `{{salutation}}

Pour rester concret, si le sujet n’est pas prioritaire ce mois-ci, je peux vous envoyer un exemple chiffré court en 3 lignes que vous garderez sous le coude. Ça vous dit\u00A0?

{{signature}}`,
    subjectEn: 'Short idea for {{nom_entreprise}}',
    bodyEn: `{{salutation}}

To keep things practical: if this isn’t a priority right now, happy to send over a 3-line breakdown you can save for later. Would that be useful?

{{signature}}`,
    sortOrder: 2,
  },
  {
    playbookType: 'OUTBOUND_LEAD',
    docType: 'LEAD',
    name: 'Dernière relance J+14',
    cycleKey: 'LEAD_J+14',
    offsetDays: 14,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Je ne vous relance plus sauf signe',
    bodyFr: `{{salutation}}

Je ne veux pas encombrer votre boîte mail : je clôture le suivi de mon côté. Si le sujet revient sur la table chez {{nom_entreprise}}, répondez simplement à ce mail.

{{signature}}`,
    subjectEn: 'Closing the loop',
    bodyEn: `{{salutation}}

I don’t want to clutter your inbox, so I’ll leave things here. If this comes back up for {{nom_entreprise}}, just reply to this email.

{{signature}}`,
    sortOrder: 3,
  },

  // --- 4. SUIVI POST-APPEL / RDV ---
  {
    playbookType: 'CALL_FOLLOWUP',
    docType: 'CALL_FOLLOWUP',
    name: 'Récapitulatif J+1',
    cycleKey: 'CALL_J+1',
    offsetDays: 1,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Suite à notre échange — {{nom_entreprise}}',
    bodyFr: `{{salutation}}

Merci pour notre échange d’hier. Comme convenu : {{derniere_note}}

Dites-moi si tout vous semble exact et quelle est la meilleure suite pour vous.

{{signature}}`,
    subjectEn: 'Following up on our call — {{nom_entreprise}}',
    bodyEn: `{{salutation}}

Thanks for speaking yesterday. Quick recap: {{derniere_note}}

Let me know if everything looks accurate and how you’d like to proceed.

{{signature}}`,
    sortOrder: 1,
  },
  {
    playbookType: 'CALL_FOLLOWUP',
    docType: 'CALL_FOLLOWUP',
    name: 'Point J+5',
    cycleKey: 'CALL_J+5',
    offsetDays: 5,
    tone: 'NEUTRAL',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Des nouvelles suite à notre rendez-vous\u00A0?',
    bodyFr: `{{salutation}}

Je fais un point rapide suite à notre discussion de la semaine dernière. Avez-vous pu avancer en interne ou avez-vous besoin d’un élément complémentaire de ma part\u00A0?

{{signature}}`,
    subjectEn: 'Any update since our call?',
    bodyEn: `{{salutation}}

Checking in after last week’s conversation. Did you have a chance to review internally, or do you need anything else from me?

{{signature}}`,
    sortOrder: 2,
  },
  {
    playbookType: 'CALL_FOLLOWUP',
    docType: 'CALL_FOLLOWUP',
    name: 'Relance finale J+12',
    cycleKey: 'CALL_J+12',
    offsetDays: 12,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Toujours d’actualité pour {{nom_entreprise}}\u00A0?',
    bodyFr: `{{salutation}}

Je n’ai pas eu de retour depuis notre échange. Préférez-vous qu’on décale ce point au mois prochain ou qu’on mette en pause pour le moment\u00A0?

{{signature}}`,
    subjectEn: 'Still a priority for {{nom_entreprise}}?',
    bodyEn: `{{salutation}}

Haven’t heard back since our call. Would you prefer to revisit next month or pause this for now?

{{signature}}`,
    sortOrder: 3,
  },

  // --- 5. RÉACTIVATION ANCIENS CLIENTS ---
  {
    playbookType: 'CLIENT_REACTIVATION',
    docType: 'REACTIVATION',
    name: 'Prise de nouvelles J+90',
    cycleKey: 'REACT_J+90',
    offsetDays: 90,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Comment avance {{nom_entreprise}}\u00A0?',
    bodyFr: `{{salutation}}

Ça fait déjà un petit moment depuis notre dernière collaboration. J’espère que tout se passe bien chez {{nom_entreprise}}.

Si vous avez un nouveau besoin ou une question rapide dans les semaines à venir, je reste disponible.

{{signature}}`,
    subjectEn: 'How are things going at {{nom_entreprise}}?',
    bodyEn: `{{salutation}}

It’s been a little while since we last worked together — hope everything is going well at {{nom_entreprise}}.

If anything comes up over the next few weeks, happy to help.

{{signature}}`,
    sortOrder: 1,
  },
  {
    playbookType: 'CLIENT_REACTIVATION',
    docType: 'REACTIVATION',
    name: 'Relance douce J+180',
    cycleKey: 'REACT_J+180',
    offsetDays: 180,
    tone: 'FRIENDLY',
    formatMode: 'PLAIN',
    includePaymentInstructions: false,
    includeLateNotice: false,
    includeUnsubscribeLink: true,
    subjectFr: 'Un point rapide à 6 mois\u00A0?',
    bodyFr: `{{salutation}}

Je prends brièvement de vos nouvelles chez {{nom_entreprise}}. Avez-vous des priorités prévues ce trimestre sur lesquelles un coup de main serait utile\u00A0?

{{signature}}`,
    subjectEn: 'Quick 6-month check-in',
    bodyEn: `{{salutation}}

Just checking in briefly with {{nom_entreprise}}. Anything on your roadmap this quarter where an extra hand would help?

{{signature}}`,
    sortOrder: 2,
  },
];
