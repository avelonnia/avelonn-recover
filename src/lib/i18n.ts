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

export function formatAutomationMode(mode: AutomationMode, locale: 'fr' | 'en' = 'fr'): string {
  const map: Record<AutomationMode, { fr: string; en: string }> = {
    MANUAL: { fr: 'Manuel', en: 'Manual' },
    COPILOT: { fr: 'Co-pilote', en: 'Copilot' },
    AUTO: { fr: 'Automatique', en: 'Automatic' },
  };
  return map[mode][locale];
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
  };
  if (prefix === 'MANUAL') return labels.MANUAL[locale];
  const label = labels[prefix]?.[locale];
  if (label && step) return `${label} · ${step}`;
  return cycleKey;
}
