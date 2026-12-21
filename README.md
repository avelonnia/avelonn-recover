# Avelonn Recover

Cockpit autonome de recouvrement et de relances B2B sans changer de logiciel de facturation (Tiime, Pennylane, Freebe, QuickBooks, Stripe).

## Fonctionnalités principales

- **Import PDF / Photo IA Vision (`/import`)** : validation magic-bytes, stockage privé Supabase (`recover-pdfs`), extraction structurée Gemini / OpenAI, surlignage ambre des champs incertains et revue humaine obligatoire.
- **5 Playbooks configurables (`/playbooks`)** : Impayés & échéances, Devis dormants, Prospection / Leads, Suivi post-appel, Réactivation clients (modes `MANUAL`, `COPILOT`, `AUTO`, caps quotidiens, escalade).
- **Tableau de bord des oublis (`/dashboard`)** : 3 KPI animés, 4 onglets (`À approuver aujourd’hui`, `Urgents / En retard`, `En attente / Suivi`, `Bloqués / À vérifier`), approbation groupée et tiroir d’édition ponctuelle.
- **Scénarios bilingues FR/EN (`/scenarios`)** : variables dynamiques, aperçu en direct sur un vrai dossier, test email via Resend.
- **Intégrations (`/integrations`)** : transfert email BCC unique, profils CSV sauvegardables, webhook entrant, connecteurs à venir.
- **Documents rapides (`/quick-docs`)** : outil d’appoint devis/facture rapide avec export PDF (`@react-pdf/renderer`) et transfert vers Recover.

## Vérifications locales

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Base de données Supabase

Appliquer la migration unique : `supabase/migrations/202612210001_avelonn_recover.sql`.
