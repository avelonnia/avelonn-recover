export type VideoProvider = 'youtube' | 'loom' | 'mp4';

export interface TutorialCapsule {
  id: string;
  order: number;
  title: string;
  durationLabel: string;
  summary: string;
  provider: VideoProvider;
  /** Leave empty ('') while recording: UI automatically shows 'Vidéo bientôt disponible' + step-by-step guide */
  videoUrl: string;
  targetHref: string;
  targetLabel: string;
  steps: string[];
}

export const TUTORIAL_CAPSULES: TutorialCapsule[] = [
  {
    id: 'quick-start',
    order: 1,
    title: 'Démarrer en 3 minutes (import PDF IA Vision & Co-pilote)',
    durationLabel: '3 min',
    summary:
      'Importez votre première facture ou devis PDF, vérifiez les montants extraits et validez votre première relance sans risque.',
    provider: 'youtube',
    videoUrl: '',
    targetHref: '/import',
    targetLabel: 'Ouvrir Importer (IA Vision)',
    steps: [
      'Déposez un PDF ou une image dans l’onglet Importer (IA Vision) — ou importez un fichier CSV.',
      'Vérifiez les champs extraits (email du client, numéro de facture, échéance, total TTC) et confirmez l’import.',
      'Retrouvez le dossier dans votre To-Do du jour, relisez le brouillon préparé en mode Co-pilote et cliquez sur Approuver & envoyer.',
    ],
  },
  {
    id: 'email-channel',
    order: 2,
    title: 'Connecter son email d’expédition (SMTP, domaine pro, BCC)',
    durationLabel: '4 min',
    summary:
      'Envoyez vos relances avec votre propre adresse email pro et centralisez les réponses ou copies de factures via l’adresse BCC.',
    provider: 'youtube',
    videoUrl: '',
    targetHref: '/settings',
    targetLabel: 'Configurer Identité & Expédition',
    steps: [
      'Dans Paramètres → Canal d’expédition, choisissez Avelonn clé en main, SMTP personnalisé (Gmail, OVH, IONOS, Zoho…) ou Domaine personnalisé.',
      'Si vous choisissez SMTP, saisissez votre hôte, port, identifiant et mot de passe d’application puis cliquez sur Tester la connexion.',
      'Pour un domaine personnalisé, ajoutez les 3 enregistrements DNS (SPF, DKIM, DMARC) et cliquez sur Vérifier le domaine.',
      'Copiez votre adresse BCC dédiée dans Intégrations pour transférer vos factures directement depuis votre outil habituel.',
    ],
  },
  {
    id: 'quotes-invoices',
    order: 3,
    title: 'Créer un devis, le convertir en facture et suivre les paiements',
    durationLabel: '4 min',
    summary:
      'Éditez des devis et factures conformes avec TVA multi-taux, QR code SEPA direct 0 % et suivi automatique dans Recover.',
    provider: 'youtube',
    videoUrl: '',
    targetHref: '/quick-docs',
    targetLabel: 'Ouvrir Devis & Factures',
    steps: [
      'Complétez d’abord votre identité légale et votre IBAN/BIC dans Paramètres pour activer le QR code SEPA sur vos PDF.',
      'Créez un devis (DV) ou une facture (FA) avec lignes, remises et TVA, puis cliquez sur Valider & Suivre dans Recover.',
      'Dès qu’un devis est accepté, cliquez sur Convertir en facture ; lorsqu’un client paie par virement, cliquez sur Marquer payée pour stopper les relances.',
    ],
  },
  {
    id: 'playbooks-scenarios',
    order: 4,
    title: 'Paramétrer ses Playbooks & scénarios sans spammer ses clients',
    durationLabel: '3 min',
    summary:
      'Ajustez le mode (Manuel, Co-pilote, Automatique), la cadence J-3 à J+30, le ton et les pauses congés / jours fériés.',
    provider: 'youtube',
    videoUrl: '',
    targetHref: '/playbooks',
    targetLabel: 'Ouvrir les Playbooks',
    steps: [
      'Dans Playbooks, réglez chaque flux (Impayés, Devis dormants, Leads, Post-RDV, Réactivation) en mode Manuel, Co-pilote ou Automatique.',
      'Modifiez la cadence en jours (ex. -3, 0, 7, 15, 30) et le plafond quotidien sans dépasser le quota de votre formule.',
      'Personnalisez le ton (Tutoiement / Vouvoiement) et la signature par client grâce au bloc Contexte & familiarité.',
    ],
  },
  {
    id: 'safety-replies-2fa',
    order: 5,
    title: 'Sécurité & gestion des réponses clients (« déjà payé », pauses, 2FA)',
    durationLabel: '3 min',
    summary:
      'Évitez toute relance maladroite lorsqu’un client répond et protégez votre compte avec la double authentification TOTP.',
    provider: 'youtube',
    videoUrl: '',
    targetHref: '/settings',
    targetLabel: 'Ouvrir Sécurité & 2FA',
    steps: [
      'Dès qu’un client répond à un email de relance, le dossier bascule automatiquement dans « À vérifier / Réponses clients » et ses envois futurs sont mis en pause.',
      'Vous pouvez aussi reporter une échéance (+3 j / +7 j) ou activer la pause congés + jours fériés France dans Paramètres.',
      'Activez la 2FA TOTP (Google Authenticator / 1Password / Apple Mots de passe) dans Paramètres → Sécurité pour protéger vos coordonnées bancaires.',
    ],
  },
];

export function buildEmbedUrl(provider: VideoProvider, rawUrl: string): string | null {
  const clean = rawUrl.trim();
  if (!clean) return null;
  try {
    const u = new URL(clean);
    if (provider === 'youtube') {
      const vid =
        u.searchParams.get('v') ||
        (u.hostname.includes('youtu.be') ? u.pathname.replace('/', '') : u.pathname.split('/').pop());
      return vid ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?rel=0` : null;
    }
    if (provider === 'loom') {
      const id = u.pathname.split('/').filter(Boolean).pop();
      return id ? `https://www.loom.com/embed/${encodeURIComponent(id)}` : null;
    }
    return u.protocol === 'https:' ? clean : null;
  } catch {
    return null;
  }
}
