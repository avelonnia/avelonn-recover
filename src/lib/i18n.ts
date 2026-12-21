import type { DocType, PlaybookType } from './recover/default-templates';
import type { AutomationMode } from './types';

export const DOC_TYPE_TO_PLAYBOOK: Record<DocType, PlaybookType> = {
  INVOICE: 'INVOICE_RECOVERY',
  QUOTE: 'QUOTE_FOLLOWUP',
  LEAD: 'OUTBOUND_LEAD',
  CALL_FOLLOWUP: 'CALL_FOLLOWUP',
  REACTIVATION: 'CLIENT_REACTIVATION',
};

export const PLAYBOOK_LABELS: Record<
  PlaybookType,
  { fr: string; en: string; descriptionFr: string; descriptionEn: string }
> = {
  INVOICE_RECOVERY: {
    fr: 'Impayés & échéances',
    en: 'Overdue & due invoices',
    descriptionFr: 'Rappels avant échéance et relances graduées sur factures ouvertes.',
    descriptionEn: 'Pre-due reminders and graduated follow-ups on open invoices.',
  },
  QUOTE_FOLLOWUP: {
    fr: 'Devis dormants',
    en: 'Dormant quotes',
    descriptionFr: 'Relances cordiales pour convertir vos propositions en attente.',
    descriptionEn: 'Friendly nudges to convert pending proposals into signed work.',
  },
  OUTBOUND_LEAD: {
    fr: 'Prospection / Leads',
    en: 'Outbound leads',
    descriptionFr: 'Suivi léger des prospects sans spam avec lien de désinscription.',
    descriptionEn: 'Low-friction prospect follow-ups with built-in opt-out link.',
  },
  CALL_FOLLOWUP: {
    fr: 'Suivi post-appel',
    en: 'Post-call follow-up',
    descriptionFr: 'Récapitulatif à J+1 et relances douces après un rendez-vous.',
    descriptionEn: 'Next-day recap and gentle follow-ups after discovery calls.',
  },
  CLIENT_REACTIVATION: {
    fr: 'Réactivation clients',
    en: 'Client reactivation',
    descriptionFr: 'Prise de nouvelles à 3 et 6 mois auprès d’anciens clients.',
    descriptionEn: '90-day and 180-day check-ins with past clients.',
  },
};

export function formatPlaybookLabel(type: PlaybookType, locale: 'fr' | 'en'): string {
  return PLAYBOOK_LABELS[type]?.[locale] ?? type;
}

export function formatDocTypeLabel(docType: DocType, locale: 'fr' | 'en'): string {
  const map: Record<DocType, { fr: string; en: string }> = {
    INVOICE: { fr: 'Facture', en: 'Invoice' },
    QUOTE: { fr: 'Devis', en: 'Quote' },
    LEAD: { fr: 'Lead', en: 'Lead' },
    CALL_FOLLOWUP: { fr: 'Post-appel', en: 'Call follow-up' },
    REACTIVATION: { fr: 'Réactivation', en: 'Reactivation' },
  };
  return map[docType][locale];
}

export const AUTOMATION_MODE_DETAILS: Record<
  AutomationMode,
  { shortLabel: string; label: string; description: string }
> = {
  MANUAL: {
    shortLabel: 'Manuel',
    label: 'Manuel — je valide et j’envoie moi-même',
    description:
      'Aucun envoi automatique. Vous pouvez envoyer en 1 clic depuis votre boîte liée, ou ouvrir/copier le brouillon dans votre messagerie habituelle puis le marquer comme envoyé.',
  },
  COPILOT: {
    shortLabel: 'Co-pilote',
    label: 'Co-pilote — préparé, validé avant départ',
    description:
      'Avelonn prépare chaque relance à la bonne date ; elle attend votre clic dans la To-do avant de partir depuis votre boîte liée.',
  },
  AUTO: {
    shortLabel: 'Automatique',
    label: 'Automatique — envoi planifié',
    description:
      'Part automatiquement aux jours ouvrés depuis votre boîte liée (avec pause automatique si le client répond).',
  },
};

export function formatAutomationMode(mode: AutomationMode, locale: 'fr' | 'en' = 'fr'): string {
  if (locale === 'fr') {
    return AUTOMATION_MODE_DETAILS[mode]?.shortLabel ?? mode;
  }
  const enMap: Record<AutomationMode, string> = {
    MANUAL: 'Manual',
    COPILOT: 'Copilot',
    AUTO: 'Automatic',
  };
  return enMap[mode];
}

export function formatCycleBadge(cycleKey: string, locale: 'fr' | 'en' = 'fr'): string {
  const [prefix, step] = cycleKey.split('_');
  const labels: Record<string, { fr: string; en: string }> = {
    INV: { fr: 'Facture', en: 'Invoice' },
    QT: { fr: 'Devis', en: 'Quote' },
    LEAD: { fr: 'Lead', en: 'Lead' },
    CALL: { fr: 'Post-appel', en: 'Call' },
    REACT: { fr: 'Réactivation', en: 'Reactivation' },
    MANUAL: { fr: 'Relance manuelle', en: 'Manual' },
    EXTERNAL: { fr: 'Envoi externe', en: 'External send' },
  };
  if (prefix === 'MANUAL') return labels.MANUAL[locale];
  if (prefix === 'EXTERNAL') return labels.EXTERNAL[locale];
  const label = labels[prefix]?.[locale];
  if (label && step) return `${label} · ${step}`;
  return cycleKey;
}
