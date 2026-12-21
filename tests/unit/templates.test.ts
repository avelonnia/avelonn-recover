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
});
