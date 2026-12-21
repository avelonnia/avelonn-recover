import { formatDateISO, diffDaysISO } from '@/lib/billing/dates';
import { formatMoney } from '@/lib/billing/money';
import { formatIbanDisplay } from '@/lib/billing/sepa';
import type { DocType } from './default-templates';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RenderInput {
  locale: 'fr' | 'en';
  docType: DocType;
  formatMode: 'PLAIN' | 'STYLED';
  subjectTemplate: string;
  bodyTemplate: string;
  fallbackGreetingFr: string;
  fallbackGreetingEn: string;
  includePaymentInstructions: boolean;
  includeLateNotice: boolean;
  includeUnsubscribeLink: boolean;
  contactFirstName: string | null;
  contactCompanyName: string;
  docNumber: string;
  balanceDueCents: number;
  currency: string;
  dueDateISO: string;
  todayISO: string;
  contextNote: string | null;
  bankAccountHolder?: string | null;
  bankIban?: string | null;
  bankBic?: string | null;
  paymentInstructions: string | null;
  externalPaymentUrl?: string | null; // Kept optional in type signature only; never auto-injected as Stripe link
  lateNoticeFr: string | null;
  lateNoticeEn: string | null;
  signatureText: string | null;
  unsubscribeUrl: string | null;
}

export type RenderResult =
  | { ok: true; subject: string; text: string; html: string }
  | { ok: false; reason: string };

export function renderReminderEmail(input: RenderInput): RenderResult {
  if (input.docType === 'INVOICE' && input.balanceDueCents <= 0) {
    return { ok: false, reason: 'ZERO_BALANCE' };
  }
  if ((input.docType === 'INVOICE' || input.docType === 'QUOTE') && !input.docNumber.trim()) {
    return { ok: false, reason: 'MISSING_DOC_NUMBER' };
  }

  const greeting = input.contactFirstName?.trim()
    ? (input.locale === 'fr' ? `Bonjour ${input.contactFirstName.trim()},` : `Hi ${input.contactFirstName.trim()},`)
    : (input.locale === 'fr' ? input.fallbackGreetingFr : input.fallbackGreetingEn);

  const daysOverdue = Math.max(0, diffDaysISO(input.todayISO, input.dueDateISO));
  const formattedAmount = formatMoney(input.balanceDueCents, input.currency, input.locale);
  const formattedDue = formatDateISO(input.dueDateISO, input.locale);

  const paymentParts: string[] = [];
  if (input.includePaymentInstructions) {
    if (input.bankIban?.trim()) {
      const holder = input.bankAccountHolder?.trim();
      const ibanStr = formatIbanDisplay(input.bankIban);
      const bicStr = input.bankBic?.trim().toUpperCase();
      const bankLine = [
        holder ? (input.locale === 'fr' ? `Titulaire : ${holder}` : `Account holder: ${holder}`) : null,
        `IBAN : ${ibanStr}`,
        bicStr ? `BIC : ${bicStr}` : null,
      ]
        .filter(Boolean)
        .join('\n');
      paymentParts.push(bankLine);
    }
    if (input.paymentInstructions?.trim()) {
      paymentParts.push(input.paymentInstructions.trim());
    }
  }

  const lateNotice = input.includeLateNotice
    ? (input.locale === 'fr' ? input.lateNoticeFr ?? '' : input.lateNoticeEn ?? '')
    : '';

  const vars: Record<string, string> = {
    salutation: greeting,
    prenom: input.contactFirstName?.trim() || '',
    nom_entreprise: input.contactCompanyName.trim(),
    numero_doc: input.docNumber.trim(),
    montant_du: formattedAmount,
    echeance: formattedDue,
    jours_retard: String(daysOverdue),
    derniere_note: input.contextNote?.trim() || '',
    bloc_paiement: paymentParts.join('\n\n'),
    mentions_retard: lateNotice.trim(),
    signature: input.signatureText?.trim() || '',
  };

  // Ensure a clean paragraph separation before signature even if templates omit blank lines
  const preparedBody = input.bodyTemplate.replace(
    /(\{\{\s*(?:bloc_paiement|mentions_retard)\s*\}\})\s*\n\s*(\{\{\s*signature\s*\}\})/g,
    '$1\n\n$2'
  );

  const replaceVars = (tpl: string) =>
    tpl
      .replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const subject = replaceVars(input.subjectTemplate).replace(/\s+/g, ' ');
  let text = replaceVars(preparedBody);

  if (input.includeUnsubscribeLink && input.unsubscribeUrl) {
    const footer = input.locale === 'fr'
      ? `\n\n---\nNe plus recevoir ces messages de suivi : ${input.unsubscribeUrl}`
      : `\n\n---\nOpt out of future follow-ups: ${input.unsubscribeUrl}`;
    text += footer;
  }

  const safeParagraphs = text
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 14px;line-height:1.55;">${escapeHtml(block).replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const html = input.formatMode === 'PLAIN'
    ? `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;color:#141720;">${safeParagraphs}</div>`
    : `<div style="background:#F4F5F9;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
         <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E6E8F0;border-radius:16px;padding:28px;color:#141720;font-size:14px;">
           ${safeParagraphs}
         </div>
       </div>`;

  return { ok: true, subject, text, html };
}
