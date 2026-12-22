import type { EmailChannelType, EmailConnectionPublicRow, EmailMailboxProvider } from '@/lib/types';

export interface SmtpProviderPreset {
  id: EmailMailboxProvider;
  label: string;
  shortDesc: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  helpTitle: string;
  helpSteps: string[];
}

export const SMTP_PROVIDER_PRESETS: SmtpProviderPreset[] = [
  {
    id: 'GMAIL_SMTP',
    label: 'Gmail / Workspace',
    shortDesc: 'Adresse @gmail.com ou Google Workspace via mot de passe d’application',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Comment obtenir un mot de passe d’application Google ?',
    helpSteps: [
      'Activez la validation en deux étapes sur votre compte Google (myaccount.google.com/security).',
      'Recherchez « Mots de passe des applications », créez-en un nommé « Avelonn Recover » et collez le code à 16 lettres ci-dessous.',
    ],
  },
  {
    id: 'OUTLOOK_SMTP',
    label: 'Outlook / Office 365',
    shortDesc: 'Microsoft 365 pro, @outlook.fr ou @hotmail.com',
    smtpHost: 'smtp.office365.com',
    smtpPort: 587,
    smtpSecure: false,
    imapHost: 'outlook.office365.com',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Paramètres Outlook / Microsoft 365',
    helpSteps: [
      'Utilisez votre adresse complète et vérifiez que « SMTP authentifié » est activé dans votre centre d’administration Microsoft 365.',
      'Si la double authentification est active, créez un mot de passe d’application dans Sécurité Microsoft.',
    ],
  },
  {
    id: 'OVH',
    label: 'OVHcloud',
    shortDesc: 'MX Plan, Email Pro ou Exchange OVH',
    smtpHost: 'ssl0.ovh.net',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: 'ssl0.ovh.net',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Connexion boîte mail OVH',
    helpSteps: [
      'Saisissez votre adresse email complète et son mot de passe habituel (serveur ssl0.ovh.net, port 465 SSL).',
      'Pour Exchange OVH, indiquez ex.mail.ovh.net (port 587) dans Paramètres avancés.',
    ],
  },
  {
    id: 'IONOS',
    label: 'IONOS',
    shortDesc: 'Messagerie professionnelle IONOS (1&1)',
    smtpHost: 'smtp.ionos.fr',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: 'imap.ionos.fr',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Connexion IONOS',
    helpSteps: [
      'Utilisez l’adresse email complète comme identifiant avec votre mot de passe messagerie IONOS.',
    ],
  },
  {
    id: 'HOSTINGER',
    label: 'Hostinger',
    shortDesc: 'Hostinger Email ou Titan Mail',
    smtpHost: 'smtp.hostinger.com',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: 'imap.hostinger.com',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Connexion Hostinger',
    helpSteps: [
      'Serveur pré-rempli : smtp.hostinger.com (SSL port 465). Utilisez votre email complet et le mot de passe du compte mail.',
    ],
  },
  {
    id: 'ZOHO',
    label: 'Zoho Mail',
    shortDesc: 'Zoho Mail Europe (@entreprise.fr)',
    smtpHost: 'smtp.zoho.eu',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: 'imap.zoho.eu',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Connexion Zoho Mail',
    helpSteps: [
      'Si la 2FA Zoho est activée, générez un mot de passe spécifique à l’application depuis accounts.zoho.eu.',
    ],
  },
  {
    id: 'INFOMANIAK',
    label: 'Infomaniak',
    shortDesc: 'Messagerie suisse Infomaniak (kMail)',
    smtpHost: 'mail.infomaniak.com',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: 'mail.infomaniak.com',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Connexion Infomaniak',
    helpSteps: [
      'Serveur mail.infomaniak.com pré-rempli. Si vous utilisez la 2FA Infomaniak, créez un mot de passe d’application dédié.',
    ],
  },
  {
    id: 'ICLOUD',
    label: 'iCloud Mail',
    shortDesc: 'Adresses @icloud.com ou domaine iCloud+',
    smtpHost: 'smtp.mail.me.com',
    smtpPort: 587,
    smtpSecure: false,
    imapHost: 'imap.mail.me.com',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Mot de passe d’application Apple iCloud',
    helpSteps: [
      'Rendez-vous sur account.apple.com → Connexion et sécurité → Mots de passe pour application afin de créer un mot de passe dédié à Avelonn Recover.',
    ],
  },
  {
    id: 'CUSTOM_SMTP',
    label: 'Autre serveur',
    shortDesc: 'Serveur SMTP dédié, Brevo, Gandi ou hébergeur interne',
    smtpHost: '',
    smtpPort: 465,
    smtpSecure: true,
    imapHost: '',
    imapPort: 993,
    imapSecure: true,
    helpTitle: 'Configuration manuelle SMTP',
    helpSteps: [
      'Ouvrez « Paramètres avancés » ci-dessous pour renseigner le nom d’hôte SMTP, le port (465 SSL ou 587 STARTTLS) et vos identifiants.',
    ],
  },
];

export function getProviderPreset(provider?: string | null): SmtpProviderPreset {
  return (
    SMTP_PROVIDER_PRESETS.find((p) => p.id === provider) ??
    SMTP_PROVIDER_PRESETS[SMTP_PROVIDER_PRESETS.length - 1]
  );
}

export function formatMailboxStatusBadge(
  status: EmailConnectionPublicRow['status']
): { label: string; className: string } {
  switch (status) {
    case 'CONNECTED':
      return { label: 'Connectée', className: 'bg-[#ECF6F1] text-[#1F5E42] border border-[#1F7A54]/30' };
    case 'TEST_REQUIRED':
      return { label: 'Test requis', className: 'bg-[#FDF6E9] text-[#8A5300] border border-[#D97706]/30' };
    case 'ERROR':
      return { label: 'Erreur', className: 'bg-[#FCEEEA] text-[#9B2C2C] border border-[#C24136]/30' };
    default:
      return { label: 'Non configurée', className: 'bg-[#F2F4F7] text-[#475467] border border-[#E6E6EE]' };
  }
}

export function formatChannelOriginPill(
  channelType: EmailChannelType | null | undefined,
  status?: EmailConnectionPublicRow['status']
): { label: string; isPlatform: boolean } {
  if (!channelType || channelType === 'PLATFORM' || status === 'UNCONFIGURED') {
    return { label: 'Via Avelonn — boîte non liée', isPlatform: true };
  }
  switch (channelType) {
    case 'GOOGLE_OAUTH':
      return { label: 'Via Gmail lié', isPlatform: false };
    case 'MICROSOFT_OAUTH':
      return { label: 'Via Outlook lié', isPlatform: false };
    case 'CUSTOM_DOMAIN':
      return { label: 'Via domaine pro', isPlatform: false };
    case 'SMTP':
      return { label: 'Via SMTP pro', isPlatform: false };
    default:
      return { label: 'Via Avelonn — boîte non liée', isPlatform: true };
  }
}

export function translateSmtpErrorFR(rawMessage: string): string {
  const m = rawMessage.toLowerCase();
  if (m.includes('535') || m.includes('auth') || m.includes('invalid login') || m.includes('credentials')) {
    return 'Identifiant ou mot de passe refusé par votre messagerie. Si vous utilisez Gmail, Outlook ou iCloud avec la 2FA, créez un mot de passe d’application dédié.';
  }
  if (m.includes('timeout') || m.includes('etimedout') || m.includes('econnrefused') || m.includes('enotfound')) {
    return 'Serveur inaccessible ou port bloqué. Vérifiez l’adresse du serveur SMTP, le port (465 en SSL ou 587 en STARTTLS) et le chiffrement.';
  }
  if (m.includes('tls') || m.includes('ssl') || m.includes('wrong version number') || m.includes('certificate')) {
    return 'Incompatibilité SSL/TLS : essayez le port 465 avec SSL activé, ou le port 587 avec SSL décoché (STARTTLS).';
  }
  return 'La connexion au serveur mail a échoué. Vérifiez vos identifiants et relancez le test.';
}
