'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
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
import { BrandLockup, BrandMark } from '@/components/ui/BrandLogo';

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
      ctaStart: 'Démarrer l’essai gratuit',
      badge: 'Co-pilote de recouvrement & relances B2B',
      heroTitle: 'Récupérez vos impayés et vos opportunités oubliées — sans changer de logiciel',
      heroSub:
        'Importez vos PDF (ou transférez en BCC) depuis Tiime, Pennylane, Freebe, Indy ou QuickBooks. L’IA Vision extrait les montants et prépare des relances humaines que vous validez en 1 clic.',
      heroPrimary: 'Démarrer l’essai gratuit',
      heroDemo: 'Tester la démo',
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
    <div className="min-h-screen bg-[#F7F6F2] p-3 sm:p-5 lg:p-7">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-[6px] border border-[#E4E2DC] bg-white">
        {/* Top Navbar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E2DC] px-6 py-4 sm:px-10">
          <Link href="/" className="flex items-center gap-2">
            <BrandLockup className="h-10 w-auto" />
            <span className="rounded-[4px] border border-[#E4E2DC] bg-[#F7F6F2] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#526071]">
              Recover
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#526071] md:flex">
            <a href="#calculator" className="transition-colors hover:text-[#0B1320]">{t.navCalculator}</a>
            <a href="#compatibility" className="transition-colors hover:text-[#0B1320]">{t.navCompatibility}</a>
            <a href="#pricing" className="transition-colors hover:text-[#0B1320]">{t.navPricing}</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLocale((prev) => (prev === 'fr' ? 'en' : 'fr'))}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#526071] transition-colors hover:bg-[#F1F0EC]"
            >
              <Globe className="h-3.5 w-3.5" strokeWidth={1.5} />
              {locale.toUpperCase()}
            </button>
            <Link
              href="/login"
              className="rounded-[6px] px-4 py-2 text-sm font-semibold text-[#0B1320] transition-colors hover:bg-[#F1F0EC]"
            >
              {t.login}
            </Link>
            <Link
              href="/signup"
              className="rounded-[6px] bg-[#0B1320] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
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
                className="inline-flex items-center gap-2 rounded-[5px] border border-[#E4E2DC] bg-[#EDF3F8] px-3 py-1 text-xs font-semibold text-[#1E4D7B]"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                {t.badge}
              </motion.span>
              <motion.h1
                variants={fadeUp}
                className="mt-4 text-3xl font-extrabold tracking-tight text-[#0B1320] sm:text-5xl sm:leading-[1.12]"
              >
                {t.heroTitle}
              </motion.h1>
              <motion.p
                variants={fadeUp}
                className="mt-5 max-w-2xl text-base leading-relaxed text-[#526071] sm:text-lg"
              >
                {t.heroSub}
              </motion.p>
              <motion.div variants={fadeUp} className="mt-7 flex flex-wrap items-center gap-3">
                <motion.div {...buttonTapProps}>
                  <Link
                    href="/signup"
                    className="inline-flex items-center gap-2 rounded-[6px] bg-[#0B1320] px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    {t.heroPrimary}
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </Link>
                </motion.div>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-[6px] border border-[#1E4D7B]/40 bg-[#EDF3F8] px-5 py-3 text-sm font-semibold text-[#1E4D7B] transition-colors hover:bg-[#E4E2DC]/60"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                  {t.heroDemo}
                </button>
                <a
                  href="#calculator"
                  className="inline-flex items-center gap-2 rounded-[6px] border border-[#E4E2DC] bg-white px-5 py-3 text-sm font-semibold text-[#0B1320] transition-colors hover:bg-[#F1F0EC]"
                >
                  <Calculator className="h-4 w-4 text-[#1E4D7B]" strokeWidth={1.5} />
                  {t.heroSecondary}
                </a>
              </motion.div>
            </div>

            {/* Visual Flow Demo */}
            <motion.div variants={fadeUp} className="lg:col-span-5">
              <div className="rounded-[6px] border border-[#E4E2DC] bg-[#F7F6F2] p-5">
                <div className="mb-3 flex items-center justify-between text-xs font-semibold text-[#526071]">
                  <span>{t.demoTitle}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-2.5 py-0.5 text-[#1F5E42]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
                    {locale === 'fr' ? 'Co-pilote' : 'Co-pilot'}
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-[6px] border border-[#E4E2DC] bg-white p-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#E4E2DC] bg-[#EDF3F8] text-[#1E4D7B]">
                      <FileUp className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0B1320]">{t.demoStep1}</div>
                      <div className="font-mono text-xs text-[#526071]">{t.demoStep1Sub}</div>
                    </div>
                  </div>
                  <div className="relative overflow-hidden rounded-[6px] border border-[#1E4D7B]/40 border-l-2 border-l-[#1E4D7B] bg-white p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#E4E2DC] bg-[#FDF6E9] text-[#8A5300]">
                        <Sparkles className="h-5 w-5" strokeWidth={1.5} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#0B1320]">{t.demoStep2}</div>
                        <div className="text-xs text-[#526071]">{t.demoStep2Sub}</div>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#0B1320]">
                        {formatMoney(245000, 'EUR', locale)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-[6px] border border-[#E4E2DC] bg-white p-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#E4E2DC] bg-[#ECF6F1] text-[#1F7A54]">
                      <MailCheck className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-[#0B1320]">{t.demoStep3}</div>
                      <div className="text-xs text-[#526071]">{t.demoStep3Sub}</div>
                    </div>
                    <span className="rounded-[5px] bg-[#0B1320] px-3 py-1 text-xs font-semibold text-white">
                      {locale === 'fr' ? 'Approuver' : 'Approve'}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.section>

        {/* Interactive Calculator */}
        <section id="calculator" className="border-t border-[#E4E2DC] bg-[#F7F6F2] px-6 py-12 sm:px-10">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-2xl font-bold text-[#0B1320] sm:text-3xl">{t.calcTitle}</h2>
            <p className="mt-2 text-sm text-[#526071]">{t.calcSub}</p>

            <div className="mt-8 grid gap-6 rounded-[6px] border border-[#E4E2DC] bg-white p-6 sm:grid-cols-2 sm:p-8">
              <div className="space-y-5">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-[#526071]">
                    <span>{t.overdueLabel}</span>
                    <span className="font-mono tabular-nums text-[#0B1320]">{overdueCount}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={overdueCount}
                    onChange={(e) => setOverdueCount(Number(e.target.value))}
                    className="mt-2 w-full accent-[#1E4D7B]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-[#526071]">
                    <span>{t.avgInvLabel}</span>
                    <span className="font-mono tabular-nums text-[#0B1320]">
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
                    className="mt-2 w-full accent-[#1E4D7B]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-[#526071]">
                    <span>{t.quotesLabel}</span>
                    <span className="font-mono tabular-nums text-[#0B1320]">{dormantQuotes}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={dormantQuotes}
                    onChange={(e) => setDormantQuotes(Number(e.target.value))}
                    className="mt-2 w-full accent-[#1E4D7B]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-[#526071]">
                    <span>{t.avgQuoteLabel}</span>
                    <span className="font-mono tabular-nums text-[#0B1320]">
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
                    className="mt-2 w-full accent-[#1E4D7B]"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-[6px] border border-[#E4E2DC] bg-[#F7F6F2] p-5">
                <div className="rounded-[6px] border border-[#E4E2DC] bg-white p-4">
                  <div className="text-xs font-medium text-[#526071]">{t.kpiImmobilized}</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#9B2C2C]">
                    {formatMoney(overdueTotalCents + quotesTotalCents, 'EUR', locale)}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[#E4E2DC] border-l-2 border-l-[#1E4D7B] bg-[#EDF3F8] p-4">
                  <div className="text-xs font-semibold text-[#1E4D7B]">{t.kpiRecoverable}</div>
                  <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#0B1320]">
                    {formatMoney(recoverableCents, 'EUR', locale)}
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-[6px] border border-[#E4E2DC] bg-white px-4 py-3 text-xs">
                  <span className="font-medium text-[#526071]">{t.kpiRate}</span>
                  <span className="font-mono text-sm font-bold tabular-nums text-[#1F5E42]">
                    {formatPercent(recoveryRate, locale)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Compatibility: Clear distinction between Active Now vs Coming Soon */}
        <section id="compatibility" className="border-t border-[#E4E2DC] px-6 py-12 sm:px-10">
          <div className="mx-auto max-w-4xl text-center">
            <h2 className="text-2xl font-bold text-[#0B1320]">{t.compatTitle}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-[#526071]">{t.compatSub}</p>

            <div className="mt-8 grid gap-5 text-left md:grid-cols-2">
              <div className="rounded-[6px] border border-[#E4E2DC] border-l-2 border-l-[#1F7A54] bg-[#ECF6F1]/50 p-5">
                <div className="text-xs font-bold uppercase tracking-wide text-[#1F5E42]">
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
                      className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1320]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1F7A54]" strokeWidth={1.5} />
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-[6px] border border-[#E4E2DC] border-l-2 border-l-[#D97706] bg-[#FDF6E9]/60 p-5">
                <div className="text-xs font-bold uppercase tracking-wide text-[#8A5300]">
                  {t.compatSoonTitle}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['Tiime', 'Pennylane', 'QuickBooks', 'Stripe (facturation)'].map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1320]"
                    >
                      <Clock className="h-3.5 w-3.5 text-[#D97706]" strokeWidth={1.5} />
                      {tool}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-[#526071]">
                  {locale === 'fr'
                    ? 'Connecteur API direct en préparation. En attendant, utilisez l’import PDF IA, le transfert BCC ou le CSV.'
                    : 'Direct API connector in preparation. Meanwhile, use AI PDF import, BCC forwarding, or CSV.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-[#E4E2DC] bg-[#F7F6F2] px-6 py-12 sm:px-10">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-[#0B1320] sm:text-3xl">{t.pricingTitle}</h2>
            {annualEnabled && (
              <div className="mt-5 inline-flex items-center gap-1 rounded-[6px] border border-[#E4E2DC] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setInterval('month')}
                  className={`rounded-[5px] px-4 py-1.5 text-xs font-semibold transition-colors ${
                    activeInterval === 'month' ? 'bg-[#0B1320] text-white' : 'text-[#526071]'
                  }`}
                >
                  {locale === 'fr' ? 'Mensuel' : 'Monthly'}
                </button>
                <button
                  type="button"
                  onClick={() => setInterval('year')}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-4 py-1.5 text-xs font-semibold transition-colors ${
                    activeInterval === 'year' ? 'bg-[#0B1320] text-white' : 'text-[#526071]'
                  }`}
                >
                  {locale === 'fr' ? 'Annuel' : 'Annual'}
                  <span className="rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-[11px] font-bold text-[#1F5E42]">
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
                className={`flex flex-col justify-between rounded-[6px] border bg-white p-6 ${
                  plan.highlight
                    ? 'border-[#1E4D7B] border-l-2'
                    : 'border-[#E4E2DC]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-[#0B1320]">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="rounded-[5px] bg-[#EDF3F8] px-2.5 py-0.5 text-xs font-semibold text-[#1E4D7B]">
                        {locale === 'fr' ? 'Populaire' : 'Popular'}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-bold tabular-nums text-[#0B1320]">
                      {plan.price}
                    </span>
                    <span className="whitespace-nowrap text-xs font-medium text-[#526071]">
                      {plan.period}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[#526071]">{plan.desc}</p>
                  <ul className="mt-5 space-y-2.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs font-medium text-[#0B1320]">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F7A54]" strokeWidth={1.5} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 space-y-1.5">
                  <Link
                    href={plan.tier === 'TRIAL' ? '/signup' : `/checkout?plan=${plan.tier}&interval=${activeInterval}`}
                    className={`flex items-center justify-center gap-2 rounded-[6px] px-5 py-2.5 text-sm font-semibold transition-colors ${
                      plan.highlight
                        ? 'bg-[#0B1320] text-white hover:opacity-90'
                        : 'border border-[#E4E2DC] bg-[#F7F6F2] text-[#0B1320] hover:bg-[#F1F0EC]'
                    }`}
                  >
                    {plan.cta}
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </Link>
                  <p className="text-center text-[11px] text-[#526071]">{plan.subNote}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 text-center text-xs text-[#526071]">{t.sepaNote}</p>
        </section>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E2DC] px-6 py-6 text-xs text-[#526071] sm:px-10">
          <div className="flex items-center gap-2">
            <BrandMark size={20} />
            <ShieldCheck className="h-4 w-4 text-[#1F7A54]" strokeWidth={1.5} />
            <span>{t.footerNote}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/mentions-legales" className="hover:text-[#0B1320] hover:underline">
              Mentions légales
            </Link>
            <Link href="/cgu-cgv" className="hover:text-[#0B1320] hover:underline">
              CGU / CGV
            </Link>
            <Link href="/confidentialite" className="hover:text-[#0B1320] hover:underline">
              Confidentialité
            </Link>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
              {locale === 'fr' ? 'RGPD / RFC 8058' : 'GDPR / RFC 8058'}
            </span>
            <Link href="/login" className="font-semibold text-[#0B1320] hover:underline">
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
