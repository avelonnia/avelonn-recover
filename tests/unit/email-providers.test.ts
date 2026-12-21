import { describe, expect, it } from 'vitest';
import {
  SMTP_PROVIDER_PRESETS,
  formatChannelOriginPill,
  formatMailboxStatusBadge,
  getProviderPreset,
  translateSmtpErrorFR,
} from '@/lib/email/providers';
import { AUTOMATION_MODE_DETAILS, formatAutomationMode } from '@/lib/i18n';

describe('email/providers & automation modes', () => {
  it('provides prefilled SMTP/IMAP presets for major French and business hosts', () => {
    const ids = SMTP_PROVIDER_PRESETS.map((p) => p.id);
    expect(ids).toContain('GMAIL_SMTP');
    expect(ids).toContain('OUTLOOK_SMTP');
    expect(ids).toContain('OVH');
    expect(ids).toContain('IONOS');
    expect(ids).toContain('HOSTINGER');
    expect(ids).toContain('ZOHO');
    expect(ids).toContain('INFOMANIAK');
    expect(ids).toContain('ICLOUD');
    expect(ids).toContain('CUSTOM_SMTP');

    const ovh = getProviderPreset('OVH');
    expect(ovh.smtpHost).toBe('ssl0.ovh.net');
    expect(ovh.smtpPort).toBe(465);
    expect(ovh.smtpSecure).toBe(true);

    const fallback = getProviderPreset('UNKNOWN_PROVIDER');
    expect(fallback.id).toBe('CUSTOM_SMTP');
  });

  it('formats mailbox status badges and channel origin pills in clear French', () => {
    expect(formatMailboxStatusBadge('CONNECTED').label).toBe('Connectée');
    expect(formatMailboxStatusBadge('TEST_REQUIRED').label).toBe('Test requis');
    expect(formatMailboxStatusBadge('ERROR').label).toBe('Erreur');
    expect(formatMailboxStatusBadge('UNCONFIGURED').label).toBe('Non configurée');

    expect(formatChannelOriginPill('PLATFORM')).toEqual({
      label: 'Via Avelonn — boîte non liée',
      isPlatform: true,
    });
    expect(formatChannelOriginPill('GOOGLE_OAUTH', 'CONNECTED')).toEqual({
      label: 'Via Gmail lié',
      isPlatform: false,
    });
    expect(formatChannelOriginPill('MICROSOFT_OAUTH', 'CONNECTED')).toEqual({
      label: 'Via Outlook lié',
      isPlatform: false,
    });
    expect(formatChannelOriginPill('SMTP', 'CONNECTED')).toEqual({
      label: 'Via SMTP pro',
      isPlatform: false,
    });
    expect(formatChannelOriginPill('CUSTOM_DOMAIN', 'CONNECTED')).toEqual({
      label: 'Via domaine pro',
      isPlatform: false,
    });
  });

  it('translates raw SMTP connection errors into actionable non-technical French', () => {
    expect(translateSmtpErrorFR('535 5.7.8 Invalid login or credentials')).toContain(
      'mot de passe d’application'
    );
    expect(translateSmtpErrorFR('connect ETIMEDOUT 1.2.3.4:465')).toContain('Serveur inaccessible');
    expect(translateSmtpErrorFR('SSL routines:wrong version number')).toContain('SSL/TLS');
  });

  it('exposes explicit labels and descriptions for all 3 sending modes', () => {
    expect(AUTOMATION_MODE_DETAILS.MANUAL.label).toBe('Manuel — je valide et j’envoie moi-même');
    expect(AUTOMATION_MODE_DETAILS.COPILOT.label).toBe('Co-pilote — préparé, validé avant départ');
    expect(AUTOMATION_MODE_DETAILS.AUTO.label).toBe('Automatique — envoi planifié');
    expect(formatAutomationMode('MANUAL', 'fr')).toBe('Manuel');
    expect(formatAutomationMode('COPILOT', 'fr')).toBe('Co-pilote');
    expect(formatAutomationMode('AUTO', 'fr')).toBe('Automatique');
  });
});
