import { describe, expect, it } from 'vitest';
import { renderReminderEmail, type RenderInput } from '@/lib/recover/templates';

const baseInput: RenderInput = {
  locale: 'fr',
  docType: 'INVOICE',
  formatMode: 'PLAIN',
  subjectTemplate: 'Facture {{numero_doc}} — {{nom_entreprise}}',
  bodyTemplate: '{{salutation}}\n\nClient : {{nom_entreprise}}\nMerci de régler {{montant_du}}.\n\n{{signature}}',
  fallbackGreetingFr: 'Bonjour,',
  fallbackGreetingEn: 'Hello,',
  includePaymentInstructions: true,
  includeLateNotice: false,
  includeUnsubscribeLink: false,
  contactFirstName: null,
  contactCompanyName: 'Acme <script>alert(1)</script>',
  docNumber: 'FA-2026-01',
  balanceDueCents: 50000,
  currency: 'EUR',
  dueDateISO: '2026-12-14',
  todayISO: '2026-12-21',
  contextNote: null,
  paymentInstructions: 'IBAN FR76...',
  externalPaymentUrl: null,
  lateNoticeFr: null,
  lateNoticeEn: null,
  signatureText: 'Camille',
  unsubscribeUrl: null,
};

describe('templates.ts', () => {
  it('escapes HTML injection in contact fields and uses fallback greeting when firstName is missing', () => {
    const res = renderReminderEmail(baseInput);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.text).toContain('Bonjour,');
    expect(res.html).not.toContain('<script>');
    expect(res.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('uses personalized greeting when firstName is present', () => {
    const res = renderReminderEmail({ ...baseInput, locale: 'en', contactFirstName: 'Claire' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.text).toContain('Hi Claire,');
  });

  it('blocks rendering invoices with zero balance', () => {
    const res = renderReminderEmail({ ...baseInput, balanceDueCents: 0 });
    expect(res).toEqual({ ok: false, reason: 'ZERO_BALANCE' });
  });

  it('renders IBAN/BIC cleanly with paragraph spacing before signature and never injects Stripe payment links', () => {
    const res = renderReminderEmail({
      ...baseInput,
      bodyTemplate: '{{salutation}}\n\n{{bloc_paiement}}\n{{signature}}',
      bankAccountHolder: 'Atelier Avelonn',
      bankIban: 'FR7630006000011234567890189',
      bankBic: 'AGRIFRPP',
      paymentInstructions: 'Indiquez la référence FA-2026-01.',
      externalPaymentUrl: 'https://buy.stripe.com/test_demo_avelonn',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.text).toContain('IBAN : FR76 3000 6000 0112 3456 7890 189');
    expect(res.text).toContain('BIC : AGRIFRPP');
    expect(res.text).toContain('Indiquez la référence FA-2026-01.\n\nCamille');
    expect(res.text).not.toContain('buy.stripe.com');
  });

  it('interpolates {{contexte_perso}}, {{derniere_note}}, collapses empty lines, and adapts TU tone', () => {
    const res = renderReminderEmail({
      ...baseInput,
      contactFirstName: 'Thomas',
      relationTone: 'TU',
      relationshipContext: 'Rencontré au salon de Nancy.',
      contextNote: 'Attente validation vendredi.',
      bodyTemplate:
        '{{salutation}}\n\n{{contexte_perso}}\n{{derniere_note}}\n\nPouvez-vous me confirmer votre accord ?\n\n{{signature}}',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.text).toContain('Rencontré au salon de Nancy.');
    expect(res.text).toContain('Attente validation vendredi.');
    expect(res.text.toLowerCase()).toContain('peux-tu me confirmer');

    const emptyRes = renderReminderEmail({
      ...baseInput,
      bodyTemplate: '{{salutation}}\n\n{{contexte_perso}}\n\n{{derniere_note}}\n\nMerci.\n\n{{signature}}',
      relationshipContext: null,
      contextNote: null,
    });
    expect(emptyRes.ok).toBe(true);
    if (!emptyRes.ok) return;
    expect(emptyRes.text).not.toContain('\n\n\n');
  });
});
