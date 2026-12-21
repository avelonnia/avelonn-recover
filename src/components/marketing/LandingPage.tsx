'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Zap,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Sparkles,
  MailCheck,
  ShieldCheck,
  Clock,
  Calculator,
  Globe,
} from 'lucide-react';
import { formatMoney, formatPercent } from '@/lib/billing/money';
import { PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/lib/plans';
import { fadeUp, staggerContainer, buttonTapProps } from '@/lib/motion/presets';
import { DemoLeadModal } from '@/components/marketing/DemoLeadForm';

export function LandingPage({ annualEnabled = false }: { annualEnabled?: boolean }) {
  const [locale, setLocale] = useState<'fr' | 'en'>('fr');
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [overdueCount, setOverdueCount] = useState(4);
  const [avgInvoiceEur, setAvgInvoiceEur] = useState(1850);
  const [dormantQuotes, setDormantQuotes] = useState(6);
  const [avgQuoteEur, setAvgQuoteEur] = useState(2400);

  const overdueTotalCents = overdueCount * avgInvoiceEur * 100;
  const quotesTotalCents = dormantQuotes * avgQuoteEur * 100;
  const recoverableCents = Math.round(overdueTotalCents * 0.85 + quotesTotalCents * 0.28);
  const recoveryRate = 92;

  const activeInterval = annualEnabled ? interval : 'month';
  const soloPrice =
    activeInterval === 'year' ? PLAN_LIMITS.SOLO.annualMonthlyHtEur : PLAN_LIMITS.SOLO.monthlyHtEur;
  const proPrice =
    activeInterval === 'year' ? PLAN_LIMITS.PRO.annualMonthlyHtEur : PLAN_LIMITS.PRO.monthlyHtEur;

  const t = {
    fr: {
      navCompatibility: 'Compatibilité',
      navCalculator: 'Calculateur',
      navPricing: 'Tarifs',
      login: 'Connexion',
      ctaStart: `Essai ${TRIAL_DURATION_DAYS}\u00A0j`,
      badge: 'Co-pilote de recouvrement & relances B2B',
      heroTitle: 'Récupérez vos impayés et vos opportunités oubliées — sans changer de logiciel',
      heroSub:
        'Importez vos PDF (ou transférez en BCC) depuis Tiime, Pennylane, Freebe, Indy ou QuickBooks. L’IA Vision extrait les montants et prépare des relances humaines que vous validez en 1 clic.',
      heroPrimary: `Démarrer l’essai (${TRIAL_DURATION_DAYS}\u00A0j)`,
      heroDemo: 'Accéder à la démo interactive',
      heroSecondary: 'Voir le calculateur',
      demoTitle: 'Import PDF → IA Vision → Relances prêtes',
      demoStep1: '1. Déposez PDF ou photo',
      demoStep1Sub: 'Facture FA-2026-042.pdf',
      demoStep2: '2. Extraction IA Vision',
      demoStep2Sub: 'Client, échéance, montant vérifiés',
      demoStep3: '3. File Co-pilote prête',
      demoStep3Sub: 'Validation groupée ou mode Automatique',
      calcTitle: 'Combien dort dans vos factures échues et devis sans réponse\u00A0?',
      calcSub: 'Estimez la trésorerie immobilisée et le gain réaliste récupérable ce trimestre.',
      overdueLabel: 'Factures en retard par mois',
      avgInvLabel: 'Montant moyen d’une facture (€)',
      quotesLabel: 'Devis dormants par mois',
      avgQuoteLabel: 'Montant moyen d’un devis (€)',
      kpiImmobilized: 'Trésorerie bloquée / mois',
      kpiRecoverable: 'Récupérable estimé / mois',
      kpiRate: 'Taux de réponse cible',
      compatTitle: 'Gardez votre logiciel de facturation habituel',
      compatSub:
        'Aucune migration comptable. Vos clients règlent toujours directement sur votre IBAN (virement SEPA / QR code EPC) — aucun fonds ne transite par Avelonn.',
      compatActiveTitle: 'Actif dès maintenant (tous logiciels, dont Freebe & Indy)',
      compatSoonTitle: 'Connecteurs API directs à venir',
      pricingTitle: 'Des tarifs simples, rentabilisés dès la première facture récupérée',
      plans: [
        {
          name: 'Essai gratuit',
          price: '0\u00A0€',
          period: `${TRIAL_DURATION_DAYS}\u00A0jours`,
          desc: `1 seul essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise pour tester IA Vision et le Co-pilote.`,
          features: [
            `${PLAN_LIMITS.TRIAL.maxExtractions} extractions IA Vision incluses`,
            `${PLAN_LIMITS.TRIAL.maxSentEmails} emails réels · ${PLAN_LIMITS.TRIAL.maxActiveDocs} dossiers suivis`,
            `${PLAN_LIMITS.TRIAL.playbooksMax} Playbooks prêts à l’emploi`,
          ],
          cta: 'Commencer l’essai',
          subNote: `1 seul essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise`,
          tier: 'TRIAL' as const,
          highlight: false,
        },
        {
          name: 'Solo',
          price: `${soloPrice}\u00A0€`,
          period: 'HT\u00A0/\u00A0mois',
          desc: 'Idéal pour freelances, consultants et studios qui veulent zéro impayé.',
          features: [
            `${PLAN_LIMITS.SOLO.maxExtractions} extractions IA Vision / mois + CSV illimité`,
            `Jusqu’à ${PLAN_LIMITS.SOLO.dailySendCapTotal} envois / jour (Co-pilote & Auto)`,
            'Transfert email BCC dédié + canal SMTP / domaine',
            'Bilingue FR / EN + IBAN / QR SEPA',
          ],
          cta: 'Choisir Solo',
          subNote: 'Facturé dès aujourd’hui — sans engagement',
          tier: 'SOLO' as const,
          highlight: true,
        },
        {
          name: 'Pro',
          price: `${proPrice}\u00A0€`,
          period: 'HT\u00A0/\u00A0mois',
          desc: 'Pour agences et PME avec gros volumes de devis, leads et réactivation.',
          features: [
            `${PLAN_LIMITS.PRO.maxExtractions} extractions IA Vision / mois`,
            `Cap d’envoi étendu (${PLAN_LIMITS.PRO.dailySendCapTotal} / jour)`,
            'Webhook Make / Zapier inclus',
            'Support prioritaire',
          ],
          cta: 'Choisir Pro',
          subNote: 'Facturé dès aujourd’hui — sans engagement',
          tier: 'PRO' as const,
          highlight: false,
        },
      ],
      sepaNote: 'Paiement annuel par virement SEPA disponible sur demande.',
      footerNote: 'Avelonn Recover — Conçu pour les indépendants, studios et PME.',
    },
    en: {
      navCompatibility: 'Compatibility',
      navCalculator: 'Calculator',
      navPricing: 'Pricing',
      login: 'Log in',
      ctaStart: `${TRIAL_DURATION_DAYS}-day trial`,
      badge: 'B2B collections & follow-up Co-pilot',
      heroTitle: 'Recover unpaid invoices and dormant opportunities — without switching software',
      heroSub:
        'Import PDFs (or BCC emails) from Tiime, Pennylane, Freebe, Indy or QuickBooks. AI Vision extracts amounts and prepares human follow-ups you approve in 1 click.',
      heroPrimary: `Start ${TRIAL_DURATION_DAYS}-day trial`,
      heroDemo: 'Open interactive demo',
      heroSecondary: 'Try calculator',
      demoTitle: 'PDF Import → AI Vision → Ready follow-ups',
      demoStep1: '1. Drop PDF or photo',
      demoStep1Sub: 'Invoice INV-2026-042.pdf',
      demoStep2: '2. AI Vision Extraction',
      demoStep2Sub: 'Client, due date & amount verified',
      demoStep3: '3. Co-pilot Queue Ready',
      demoStep3Sub: 'Batch approval or Automatic mode',
      calcTitle: 'How much cash is sleeping in overdue invoices & silent quotes?',
      calcSub: 'Estimate blocked cashflow and realistic monthly recovery.',
      overdueLabel: 'Overdue invoices per month',
      avgInvLabel: 'Average invoice amount (€)',
      quotesLabel: 'Dormant quotes per month',
      avgQuoteLabel: 'Average quote amount (€)',
      kpiImmobilized: 'Blocked cashflow / mo',
      kpiRecoverable: 'Estimated recovery / mo',
      kpiRate: 'Target response rate',
      compatTitle: 'Keep your current billing software',
      compatSub:
        'Zero accounting migration. Clients always pay directly to your IBAN (SEPA transfer / EPC QR code) — Avelonn never holds client funds.',
      compatActiveTitle: 'Active now (all tools, including Freebe & Indy)',
      compatSoonTitle: 'Direct API connectors coming soon',
      pricingTitle: 'Simple pricing, paid back on your first recovered invoice',
      plans: [
        {
          name: 'Free Trial',
          price: '€0',
          period: `${TRIAL_DURATION_DAYS} days`,
          desc: `1 trial of ${TRIAL_DURATION_DAYS} days per company to test AI Vision and Co-pilot.`,
          features: [
            `${PLAN_LIMITS.TRIAL.maxExtractions} AI Vision extractions included`,
            `${PLAN_LIMITS.TRIAL.maxSentEmails} live emails · ${PLAN_LIMITS.TRIAL.maxActiveDocs} active dossiers`,
            `${PLAN_LIMITS.TRIAL.playbooksMax} built-in Playbooks`,
          ],
          cta: 'Start free trial',
          subNote: `1 trial of ${TRIAL_DURATION_DAYS} days per company`,
          tier: 'TRIAL' as const,
          highlight: false,
        },
        {
          name: 'Solo',
          price: `€${soloPrice}`,
          period: 'excl. VAT / mo',
          desc: 'Built for freelancers, consultants and studios chasing zero overdue.',
          features: [
            `${PLAN_LIMITS.SOLO.maxExtractions} AI Vision extractions / mo + unlimited CSV`,
            `Up to ${PLAN_LIMITS.SOLO.dailySendCapTotal} sends / day (Co-pilot & Auto)`,
            'Dedicated BCC alias + custom SMTP / domain',
            'Bilingual FR / EN + IBAN / SEPA QR',
          ],
          cta: 'Choose Solo',
          subNote: 'Billed today — cancel anytime',
          tier: 'SOLO' as const,
          highlight: true,
        },
        {
          name: 'Pro',
          price: `€${proPrice}`,
          period: 'excl. VAT / mo',
          desc: 'For agencies and SMBs running high-volume quotes, leads & reactivation.',
          features: [
            `${PLAN_LIMITS.PRO.maxExtractions} AI Vision extractions / mo`,
            `Extended daily cap (${PLAN_LIMITS.PRO.dailySendCapTotal} / day)`,
            'Inbound Webhook (Make / Zapier) included',
            'Priority support',
          ],
          cta: 'Choose Pro',
          subNote: 'Billed today — cancel anytime',
          tier: 'PRO' as const,
          highlight: false,
        },
      ],
      sepaNote: 'Annual billing via SEPA wire transfer available on request.',
      footerNote: 'Avelonn Recover — Built for freelancers, studios and SMBs.',
    },
  }[locale];

  return (
    <div className="min-h-screen bg-avelonn-violet p-3 sm:p-5 lg:p-7">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-[28px] bg-surface-card shadow-2xl">
        {/* Top Navbar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle px-6 py-4 sm:px-10">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-avelonn-violet text-white">
              <Zap className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-text-primary">Avelonn Recover</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-text-secondary md:flex">
            <a href="#calculator" className="hover:text-text-primary">{t.navCalculator}</a>
            <a href="#compatibility" className="hover:text-text-primary">{t.navCompatibility}</a>
            <a href="#pricing" className="hover:text-text-primary">{t.navPricing}</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLocale((prev) => (prev === 'fr' ? 'en' : 'fr'))}
              className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
            >
              <Globe className="h-3.5 w-3.5" />
              {locale.toUpperCase()}
            </button>
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-semibold text-text-primary hover:bg-surface-hover"
            >
              {t.login}
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-avelonn-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-avelonn-violet"
            >
              {t.ctaStart}
            </Link>
          </div>
        </header>

        {/* Hero Section */}
        <motion.section
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="px-6 py-12 sm:px-10 lg:py-16"
        >
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <motion.span
                variants={fadeUp}
                className="inline-flex items-center gap-2 rounded-full bg-avelonn-violet-soft px-3.5 py-1 text-xs font-semibold text-avelonn-violet"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t.badge}
              </motion.span>
              <motion.h1
                variants={fadeUp}
                className="mt-4 text-3xl font-extrabold tracking-tight text-text-primary sm:text-5xl sm:leading-[1.12]"
              >
                {t.heroTitle}
              </motion.h1>
              <motion.p
                variants={fadeUp}
                className="mt-5 max-w-2xl text-base leading-relaxed text-text-secondary sm:text-lg"
              >
                {t.heroSub}
              </motion.p>
              <motion.div variants={fadeUp} className="mt-7 flex flex-wrap items-center gap-3">
                <motion.div {...buttonTapProps}>
                  <Link
                    href="/signup"
                    className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-avelonn-violet"
                  >
                    {t.heroPrimary}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full border border-avelonn-violet/35 bg-avelonn-violet-soft/60 px-5 py-3.5 text-sm font-semibold text-avelonn-violet-deep hover:bg-avelonn-violet-soft"
                >
                  <Sparkles className="h-4 w-4" />
                  {t.heroDemo}
                </button>
                <a
                  href="#calculator"
                  className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-white px-5 py-3.5 text-sm font-semibold text-text-primary hover:bg-surface-hover"
                >
                  <Calculator className="h-4 w-4 text-avelonn-violet" />
                  {t.heroSecondary}
                </a>
              </motion.div>
            </div>

            {/* Visual Flow Demo */}
            <motion.div variants={fadeUp} className="lg:col-span-5">
              <div className="rounded-3xl border border-border-subtle bg-surface-frame p-5">
                <div className="mb-3 flex items-center justify-between text-xs font-semibold text-text-secondary">
                  <span>{t.demoTitle}</span>
                  <span className="rounded-full bg-status-paid-bg px-2.5 py-0.5 text-status-paid">
                    {locale === 'fr' ? 'Co-pilote' : 'Co-pilot'}
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-white p-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
                      <FileUp className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-text-primary">{t.demoStep1}</div>
                      <div className="font-mono text-xs text-text-secondary">{t.demoStep1Sub}</div>
                    </div>
                  </div>
                  <div className="relative overflow-hidden rounded-2xl border border-avelonn-violet/30 bg-white p-3.5">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-avelonn-violet to-transparent animate-scanline" />
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-avelonn-amber-soft text-status-warn">
                        <Sparkles className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-text-primary">{t.demoStep2}</div>
                        <div className="text-xs text-text-secondary">{t.demoStep2Sub}</div>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-text-primary">
                        {formatMoney(245000, 'EUR', locale)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-white p-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-paid-bg text-status-paid">
                      <MailCheck className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-text-primary">{t.demoStep3}</div>
                      <div className="text-xs text-text-secondary">{t.demoStep3Sub}</div>
                    </div>
                    <span className="rounded-full bg-avelonn-ink px-3 py-1 text-xs font-semibold text-white">
                      {locale === 'fr' ? 'Approuver' : 'Approve'}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.section>

        {/* Interactive Calculator */}
        <section id="calculator" className="border-t border-border-subtle bg-surface-frame/70 px-6 py-12 sm:px-10">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-2xl font-bold text-text-primary sm:text-3xl">{t.calcTitle}</h2>
            <p className="mt-2 text-sm text-text-secondary">{t.calcSub}</p>

            <div className="mt-8 grid gap-6 rounded-3xl border border-border-subtle bg-white p-6 sm:grid-cols-2 sm:p-8">
              <div className="space-y-5">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-text-secondary">
                    <span>{t.overdueLabel}</span>
                    <span className="font-mono tabular-nums text-text-primary">{overdueCount}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={overdueCount}
                    onChange={(e) => setOverdueCount(Number(e.target.value))}
                    className="mt-2 w-full accent-avelonn-violet"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-text-secondary">
                    <span>{t.avgInvLabel}</span>
                    <span className="font-mono tabular-nums text-text-primary">
                      {formatMoney(avgInvoiceEur * 100, 'EUR', locale)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={200}
                    max={10000}
                    step={50}
                    value={avgInvoiceEur}
                    onChange={(e) => setAvgInvoiceEur(Number(e.target.value))}
                    className="mt-2 w-full accent-avelonn-violet"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-text-secondary">
                    <span>{t.quotesLabel}</span>
                    <span className="font-mono tabular-nums text-text-primary">{dormantQuotes}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={dormantQuotes}
                    onChange={(e) => setDormantQuotes(Number(e.target.value))}
                    className="mt-2 w-full accent-avelonn-violet"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-text-secondary">
                    <span>{t.avgQuoteLabel}</span>
                    <span className="font-mono tabular-nums text-text-primary">
                      {formatMoney(avgQuoteEur * 100, 'EUR', locale)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={300}
                    max={15000}
                    step={100}
                    value={avgQuoteEur}
                    onChange={(e) => setAvgQuoteEur(Number(e.target.value))}
                    className="mt-2 w-full accent-avelonn-violet"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-2xl bg-surface-frame p-5">
                <div className="rounded-2xl border border-border-subtle bg-white p-4">
                  <div className="text-xs font-medium text-text-secondary">{t.kpiImmobilized}</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-status-overdue">
                    {formatMoney(overdueTotalCents + quotesTotalCents, 'EUR', locale)}
                  </div>
                </div>
                <div className="rounded-2xl border border-avelonn-violet/30 bg-avelonn-violet-soft/60 p-4">
                  <div className="text-xs font-semibold text-avelonn-violet">{t.kpiRecoverable}</div>
                  <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-avelonn-violet-deep">
                    {formatMoney(recoverableCents, 'EUR', locale)}
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-white px-4 py-3 text-xs">
                  <span className="font-medium text-text-secondary">{t.kpiRate}</span>
                  <span className="font-mono text-sm font-bold tabular-nums text-status-paid">
                    {formatPercent(recoveryRate, locale)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Compatibility: Clear distinction between Active Now vs Coming Soon */}
        <section id="compatibility" className="border-t border-border-subtle px-6 py-12 sm:px-10">
          <div className="mx-auto max-w-4xl text-center">
            <h2 className="text-2xl font-bold text-text-primary">{t.compatTitle}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-text-secondary">{t.compatSub}</p>

            <div className="mt-8 grid gap-5 text-left md:grid-cols-2">
              <div className="rounded-3xl border border-status-paid/30 bg-status-paid-bg/40 p-5">
                <div className="text-xs font-bold uppercase tracking-wide text-status-paid">
                  {t.compatActiveTitle}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[
                    locale === 'fr' ? 'Import PDF IA Vision' : 'AI Vision PDF Import',
                    locale === 'fr' ? 'Transfert email BCC' : 'BCC Email Forwarding',
                    'Import CSV',
                    'Freebe (PDF / CSV)',
                    'Indy (PDF / CSV)',
                  ].map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-full border border-status-paid/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-text-primary"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-paid" />
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-avelonn-amber/40 bg-avelonn-amber-soft/40 p-5">
                <div className="text-xs font-bold uppercase tracking-wide text-status-warn">
                  {t.compatSoonTitle}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['Tiime', 'Pennylane', 'QuickBooks', 'Stripe (facturation)'].map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-1.5 rounded-full border border-avelonn-amber/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-text-primary"
                    >
                      <Clock className="h-3.5 w-3.5 text-status-warn" />
                      {tool}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-text-secondary">
                  {locale === 'fr'
                    ? 'Connecteur API direct en préparation. En attendant, utilisez l’import PDF IA, le transfert BCC ou le CSV.'
                    : 'Direct API connector in preparation. Meanwhile, use AI PDF import, BCC forwarding, or CSV.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-border-subtle bg-surface-frame/70 px-6 py-12 sm:px-10">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-text-primary sm:text-3xl">{t.pricingTitle}</h2>
            {annualEnabled && (
              <div className="mt-5 inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white p-1">
                <button
                  type="button"
                  onClick={() => setInterval('month')}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    activeInterval === 'month' ? 'bg-avelonn-ink text-white' : 'text-text-secondary'
                  }`}
                >
                  {locale === 'fr' ? 'Mensuel' : 'Monthly'}
                </button>
                <button
                  type="button"
                  onClick={() => setInterval('year')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    activeInterval === 'year' ? 'bg-avelonn-ink text-white' : 'text-text-secondary'
                  }`}
                >
                  {locale === 'fr' ? 'Annuel' : 'Annual'}
                  <span className="rounded-full bg-status-paid-bg px-2 py-0.5 text-[11px] font-bold text-status-paid">
                    -20&nbsp;%
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {t.plans.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-3xl border p-6 ${
                  plan.highlight
                    ? 'border-avelonn-violet bg-white shadow-lg'
                    : 'border-border-subtle bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-text-primary">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="rounded-full bg-avelonn-violet-soft px-2.5 py-0.5 text-xs font-semibold text-avelonn-violet">
                        {locale === 'fr' ? 'Populaire' : 'Popular'}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-bold tabular-nums text-text-primary">
                      {plan.price}
                    </span>
                    <span className="whitespace-nowrap text-xs font-medium text-text-secondary">
                      {plan.period}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-text-secondary">{plan.desc}</p>
                  <ul className="mt-5 space-y-2.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs font-medium text-text-primary">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-paid" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 space-y-1.5">
                  <Link
                    href={plan.tier === 'TRIAL' ? '/signup' : `/checkout?plan=${plan.tier}&interval=${activeInterval}`}
                    className={`flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                      plan.highlight
                        ? 'bg-avelonn-ink text-white hover:bg-avelonn-violet'
                        : 'border border-border-subtle bg-surface-frame text-text-primary hover:bg-avelonn-violet-soft'
                    }`}
                  >
                    {plan.cta}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <p className="text-center text-[11px] text-text-secondary">{plan.subNote}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 text-center text-xs text-text-secondary">{t.sepaNote}</p>
        </section>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle px-6 py-6 text-xs text-text-secondary sm:px-10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-status-paid" />
            <span>{t.footerNote}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/mentions-legales" className="hover:text-text-primary hover:underline">
              Mentions légales
            </Link>
            <Link href="/cgu-cgv" className="hover:text-text-primary hover:underline">
              CGU / CGV
            </Link>
            <Link href="/confidentialite" className="hover:text-text-primary hover:underline">
              Confidentialité
            </Link>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {locale === 'fr' ? 'RGPD / RFC 8058' : 'GDPR / RFC 8058'}
            </span>
            <Link href="/login" className="font-semibold text-text-primary hover:underline">
              {t.login}
            </Link>
          </div>
        </footer>
      </div>

      <DemoLeadModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        source="landing_hero"
      />
    </div>
  );
}
