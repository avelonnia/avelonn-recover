'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Globe,
  MailCheck,
  Palette,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatMoney, formatPercent } from '@/lib/billing/money';
import { PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/lib/plans';
import { buttonTapProps } from '@/lib/motion/presets';
import { AnimatedCounter } from '@/components/ui/AnimatedCounter';
import { DemoLeadModal } from '@/components/marketing/DemoLeadForm';
import { BrandLockup } from '@/components/ui/BrandLogo';

export function LandingPage({ annualEnabled = false }: { annualEnabled?: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  const mockupWrapperRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: mockupWrapperRef,
    offset: ['start end', 'center center'],
  });
  const mockupY = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [18, 0]);
  const mockupScale = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [1, 1] : [0.985, 1]);

  const [locale, setLocale] = useState<'fr' | 'en'>('fr');
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [previewAccent, setPreviewAccent] = useState('#635BFF');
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
      navFeatures: 'Fonctionnalités',
      navCompatibility: 'Compatibilité',
      navCalculator: 'Calculateur',
      navPricing: 'Tarifs',
      login: 'Connexion',
      ctaStart: 'Démarrer l’essai gratuit',
      badge: 'Co-pilote de recouvrement & relances B2B',
      heroTitle: 'Ne laissez plus dormir votre chiffre d’affaires.',
      heroSub: 'Vos devis et factures relancés au bon moment, validés en un clic.',
      heroPrimary: 'Démarrer l’essai gratuit',
      heroDemo: 'Tester la démo',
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
          cta: 'Démarrer l’essai gratuit',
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
      footerTagline:
        'Créez vos devis & factures, suivez vos encaissements et automatisez vos relances clients depuis votre vraie boîte mail.',
    },
    en: {
      navFeatures: 'Features',
      navCompatibility: 'Compatibility',
      navCalculator: 'Calculator',
      navPricing: 'Pricing',
      login: 'Log in',
      ctaStart: 'Start free trial',
      badge: 'B2B collections & follow-up Co-pilot',
      heroTitle: 'Stop letting your revenue sit idle.',
      heroSub: 'Your quotes and invoices chased at the right moment, approved in one click.',
      heroPrimary: 'Start free trial',
      heroDemo: 'Try interactive demo',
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
      footerTagline:
        'Generate branded invoices, track client responses, and automate polite follow-ups from your own company mailbox.',
    },
  }[locale];

  const swatchColors = ['#635BFF', '#1E4D7B', '#167953', '#C24136', '#B45309'];
  const marqueeLogos = ['Tiime', 'Pennylane', 'Freebe', 'Indy', 'QuickBooks', 'Stripe'];
  const heroStagger = {
    hidden: {},
    visible: {
      transition: { staggerChildren: prefersReducedMotion ? 0 : 0.08 },
    },
  };
  const heroItem = {
    hidden: prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const },
    },
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--bg-surface)] text-[var(--ink-primary)]">
      {/* Dark Obsidian Top Hero + Architectural Vertical Grid */}
      <section className="landing-obsidian-grid relative overflow-hidden pb-36 pt-5 sm:pb-48">
        {/* Breathing Indigo/Obsidian Radial Halo */}
        <motion.div
          aria-hidden="true"
          animate={
            prefersReducedMotion
              ? undefined
              : { scale: [1, 1.07, 1], opacity: [0.42, 0.62, 0.42] }
          }
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-24 left-1/2 h-[440px] w-[780px] -translate-x-1/2 rounded-full blur-[110px]"
          style={{
            background:
              'radial-gradient(circle, rgba(99,91,255,0.58) 0%, rgba(30,27,75,0.65) 45%, rgba(17,16,24,0) 76%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 left-1/2 h-[260px] w-[620px] -translate-x-1/2 rounded-full opacity-25 blur-[95px]"
          style={{
            background: 'radial-gradient(circle, rgba(99,91,255,0.65) 0%, rgba(17,16,24,0) 72%)',
          }}
        />

        {/* Top Navbar */}
        <header className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-2 sm:px-8">
          <Link href="/" className="flex items-center">
            <BrandLockup variant="dark" className="h-9 w-auto" />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-white/75 md:flex">
            <a href="#features" className="transition-colors hover:text-white">
              {t.navFeatures}
            </a>
            <a href="#compatibility" className="transition-colors hover:text-white">
              {t.navCompatibility}
            </a>
            <a href="#calculator" className="transition-colors hover:text-white">
              {t.navCalculator}
            </a>
            <a href="#pricing" className="transition-colors hover:text-white">
              {t.navPricing}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLocale((prev) => (prev === 'fr' ? 'en' : 'fr'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10"
            >
              <Globe className="h-3.5 w-3.5" strokeWidth={1.5} />
              {locale.toUpperCase()}
            </button>
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-white/85 transition-colors hover:text-white sm:text-sm"
            >
              {t.login}
            </Link>
            <Link
              href="/signup?intent=trial"
              className="rounded-lg border border-white/25 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 sm:text-sm"
            >
              {t.ctaStart}
            </Link>
          </div>
        </header>

        {/* Centered Hero Headline */}
        <motion.div
          variants={heroStagger}
          initial="hidden"
          animate="visible"
          className="relative z-10 mx-auto mt-12 max-w-4xl px-5 text-center sm:mt-16 sm:px-8"
        >
          <motion.span
            variants={heroItem}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-1 text-xs font-medium text-[#C8BEFF]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#9B87FF]" strokeWidth={1.6} />
            {t.badge}
          </motion.span>
          <motion.h1
            variants={heroItem}
            className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12] lg:text-[54px]"
          >
            {t.heroTitle}
          </motion.h1>
          <motion.p
            variants={heroItem}
            className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base"
          >
            {t.heroSub}
          </motion.p>
          <motion.div variants={heroItem} className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <motion.div {...buttonTapProps}>
              <Link
                href="/signup?intent=trial"
                className="group relative inline-flex items-center gap-2 overflow-hidden rounded-lg bg-gradient-to-b from-[#7870FF] to-[#635BFF] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(99,91,255,0.42)] transition-all hover:brightness-110"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-[420%]"
                />
                <span className="relative">{t.heroPrimary}</span>
                <ArrowRight className="relative h-4 w-4" strokeWidth={1.8} />
              </Link>
            </motion.div>
            <button
              type="button"
              onClick={() => setDemoModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/8 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15"
            >
              <Sparkles className="h-4 w-4 text-[#B7A6FF]" strokeWidth={1.6} />
              {t.heroDemo}
            </button>
          </motion.div>
        </motion.div>
      </section>

      {/* Main Bright Architectural Grid Canvas (White-dominant) */}
      <div className="landing-light-grid relative pb-20">
        {/* Floating Browser Dashboard Mockup straddling Dark Hero -> Light Body */}
        <motion.div
          ref={mockupWrapperRef}
          style={{ y: mockupY, scale: mockupScale }}
          className="relative z-20 mx-auto -mt-28 max-w-6xl px-4 sm:-mt-36 sm:px-8"
        >
          <div className="relative">
            {/* Left Floating KPI Card */}
            <div className="animate-float hidden lg:block absolute -left-4 top-20 z-30 w-44 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
                <span>{locale === 'fr' ? 'Récupéré ce mois' : 'Recovered this month'}</span>
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#1F7A54]" />
              </div>
              <div className="mt-2 font-mono text-xl font-bold tabular-nums text-[var(--ink-primary)]">
                <AnimatedCounter value={2548000} format={(v) => formatMoney(v, 'EUR', locale)} />
              </div>
              <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-[var(--brand-accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-accent-text)]">
                92&nbsp;% · Co-pilote
              </div>
            </div>

            {/* Right Floating Chart Micro-Card */}
            <div className="animate-float hidden lg:block absolute -right-4 top-12 z-30 w-48 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-primary)]">
                <span>{locale === 'fr' ? 'Encaissements' : 'Collections'}</span>
                <span className="rounded-md bg-[var(--brand-accent-soft)] px-1.5 py-0.5 text-xs font-semibold text-[var(--brand-accent-text)]">
                  2026
                </span>
              </div>
              <div className="mt-3 flex h-20 items-end gap-2">
                {[38, 92, 54, 68, 44, 76].map((pct, idx) => (
                  <div key={idx} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <motion.div
                      initial={prefersReducedMotion ? { height: `${pct}%` } : { height: '0%' }}
                      whileInView={{ height: `${pct}%` }}
                      viewport={{ once: true, amount: 0.4 }}
                      transition={{ duration: 0.55, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                      className="w-full rounded-t-[4px]"
                      style={{
                        background:
                          idx === 1
                            ? 'linear-gradient(180deg, #7870FF 0%, #635BFF 100%)'
                            : '#EAE8F4',
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-accent)]" /> Payées
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" /> Relances
                </span>
              </div>
            </div>

            {/* Central Browser Frame */}
            <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_28px_80px_rgba(0,0,0,0.5)] lg:mx-44">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-hairline)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-hairline)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-hairline)]" />
                </div>
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-1 text-xs font-medium text-[var(--ink-muted)]">
                  avelonn-recover.vercel.app/dashboard
                </div>
                <span className="text-xs font-semibold text-[var(--brand-accent-text)]">Co-pilote ON</span>
              </div>

              <div className="grid md:grid-cols-[180px_1fr]">
                {/* Mini Left Sidebar Preview */}
                <div className="hidden border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 md:block">
                  <div className="mb-4 text-xs font-bold text-[var(--ink-primary)]">Atelier Horizon</div>
                  <div className="space-y-1 text-xs">
                    {[
                      { label: 'Tableau de bord', active: true },
                      { label: 'Importer PDF (IA)', active: false },
                      { label: 'Devis & Factures', active: false },
                      { label: 'Playbooks', active: false },
                      { label: 'Boîtes mail', active: false },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className={`rounded-md px-2.5 py-1.5 font-medium ${
                          row.active
                            ? 'bg-[var(--bg-surface)] font-semibold text-[var(--brand-accent-text)] shadow-xs'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {row.label}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mini Table Body */}
                <div className="p-4 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[var(--ink-primary)]">
                        {locale === 'fr' ? 'File d’actions Co-pilote' : 'Co-pilot Action Queue'}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        {locale === 'fr'
                          ? 'Relances prêtes à valider · Réponse client = pause auto'
                          : 'Follow-ups ready for review · Auto pause on reply'}
                      </div>
                    </div>
                    <span className="rounded-md bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-white">
                      {locale === 'fr' ? 'Approuver (3)' : 'Approve (3)'}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs">
                    {[
                      {
                        ref: 'FA-2026-042',
                        client: 'Maison Claire',
                        status: 'Jamais relancé',
                        tone: 'bg-[#FDF6E9] text-[#8A5300]',
                        amount: '4 800,00 €',
                      },
                      {
                        ref: 'DV-2026-019',
                        client: 'Studio Nord',
                        status: 'À approuver',
                        tone: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]',
                        amount: '2 450,00 €',
                      },
                      {
                        ref: 'FA-2026-038',
                        client: 'BatiPlus SARL',
                        status: 'Payée · Récupéré',
                        tone: 'bg-[#ECF6F1] text-[#1F5E42]',
                        amount: '6 120,00 €',
                      },
                      {
                        ref: 'FA-2026-035',
                        client: 'Krea Digital',
                        status: 'Réponse reçue',
                        tone: 'bg-[#FCEEEA] text-[#9B2C2C]',
                        amount: '1 950,00 €',
                      },
                    ].map((row) => (
                      <div
                        key={row.ref}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                            {row.ref}
                          </span>
                          <span className="font-medium text-[var(--ink-secondary)]">{row.client}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${row.tone}`}>
                            {row.status}
                          </span>
                          <span className="w-24 text-right font-mono font-bold tabular-nums text-[var(--ink-primary)]">
                            {row.amount}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Subtle Compatibility Marquee Strip (pauses on hover) */}
        <div className="group mx-auto mt-10 max-w-5xl overflow-hidden border-y border-[var(--border-hairline)] bg-[#FFFFFF]/80 py-3">
          <div className="flex w-max items-center gap-10 animate-marquee-slow">
            {[...marqueeLogos, ...marqueeLogos, ...marqueeLogos].map((brand, idx) => (
              <span
                key={`${brand}-${idx}`}
                className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[var(--ink-secondary)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-accent)]" />
                {brand}
              </span>
            ))}
          </div>
        </div>

        {/* Compatibility Strip */}
        <section id="compatibility" className="mx-auto mt-16 max-w-5xl px-4 sm:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              {t.compatTitle}
            </h2>
            <p className="mx-auto mt-2.5 max-w-2xl text-sm text-[var(--ink-secondary)]">{t.compatSub}</p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5">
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1F5E42]" strokeWidth={1.6} />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5">
              <div className="text-xs font-bold uppercase tracking-wide text-[#8A5300]">
                {t.compatSoonTitle}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {['Tiime', 'Pennylane', 'QuickBooks', 'Stripe (facturation)'].map((tool) => (
                  <span
                    key={tool}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#8A5300]" strokeWidth={1.6} />
                    {tool}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs text-[var(--ink-secondary)]">
                {locale === 'fr'
                  ? 'Connecteur API direct en préparation. En attendant, utilisez l’import PDF IA, le transfert BCC ou le CSV.'
                  : 'Direct API connector in preparation. Meanwhile, use AI PDF import, BCC forwarding, or CSV.'}
              </p>
            </div>
          </div>
        </section>

        {/* Feature Showcases (Dribbble Reference Sections 1, 2, 3, 4) */}
        <section id="features" className="mx-auto mt-16 max-w-5xl space-y-6 px-4 sm:px-8">
          {/* Showcase 1: Create Invoices in Seconds */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xs sm:p-8">
            <div className="grid items-center gap-8 rounded-xl bg-[var(--bg-canvas)] p-6 md:grid-cols-2">
              <div>
                <h3 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                  {locale === 'fr'
                    ? 'Créez vos devis & factures en secondes'
                    : 'Create quotes & invoices in seconds'}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {locale === 'fr'
                    ? 'Numérotation séquentielle sans trou (DV, FA, AV), TVA ventilée, conversion devis → facture en 1 clic et QR code virement SEPA gratuit.'
                    : 'Sequential gapless numbering, VAT breakdown, 1-click quote conversion, and built-in SEPA transfer QR code.'}
                </p>
                <Link
                  href="/signup?intent=trial"
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#7E63FF] to-[#6142F4] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:brightness-110"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {locale === 'fr' ? 'Créer un document' : 'Create invoice'}
                </Link>
              </div>

              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <div className="flex items-start justify-between border-b border-[var(--border-hairline)] pb-3">
                  <div>
                    <div className="text-xs font-bold text-[var(--ink-primary)]">Atelier Horizon SAS</div>
                    <div className="text-xs text-[var(--ink-muted)]">SIRET 892 451 320 · Paris</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-extrabold text-[var(--brand-accent-text)]">FACTURE</div>
                    <div className="font-mono text-xs font-semibold text-[var(--ink-primary)]">FA-2026-001</div>
                  </div>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between rounded-md bg-[var(--bg-canvas)] px-2.5 py-1.5 font-medium text-[var(--ink-primary)]">
                    <span>Refonte identité &amp; UX</span>
                    <span className="font-mono font-bold tabular-nums">3&nbsp;200,00&nbsp;€</span>
                  </div>
                  <div className="flex justify-between px-2.5 text-[var(--ink-secondary)]">
                    <span>TVA (20&nbsp;%)</span>
                    <span className="font-mono tabular-nums">640,00&nbsp;€</span>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border-hairline)] px-2.5 pt-2 font-bold text-[var(--ink-primary)]">
                    <span>Total TTC</span>
                    <span className="font-mono tabular-nums text-[var(--brand-accent-text)]">3&nbsp;840,00&nbsp;€</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-3 text-xs text-[var(--ink-secondary)] sm:grid-cols-3">
              {[
                locale === 'fr' ? 'Devis, Factures & Avoirs conformes FR' : 'Quotes, Invoices & Credit notes',
                locale === 'fr' ? 'QR SEPA EPC direct vers votre IBAN' : 'Direct EPC SEPA QR to your IBAN',
                locale === 'fr' ? 'Suivi automatique dans Recover' : 'Automatic follow-up tracking',
              ].map((bullet) => (
                <div key={bullet} className="flex items-center gap-2">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                    <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                  </span>
                  <span>{bullet}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Showcase 2: Two-column split (Brand Color Customizer + Real-time Tracking) */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Left: Customizable Colors */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
              <div>
                <h3 className="text-xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
                  {locale === 'fr'
                    ? 'Personnalisez aux couleurs de votre entreprise'
                    : 'Customize to match your brand'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                  {locale === 'fr'
                    ? 'Adaptez votre cockpit et vos factures PDF à votre charte graphique en 1 clic depuis Paramètres.'
                    : 'Match your workspace UI and PDF invoices to your brand colors directly in Settings.'}
                </p>
              </div>

              <div className="relative mt-6 rounded-xl bg-[var(--bg-canvas)] p-4">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-xs">
                  <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                    <span className="text-xs font-bold text-[var(--ink-primary)]">Votre Entreprise</span>
                    <span
                      className="rounded px-2 py-0.5 text-xs font-bold text-white"
                      style={{ backgroundColor: previewAccent }}
                    >
                      FACTURE
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-[var(--ink-secondary)]">Accompagnement Q4</span>
                    <span className="font-mono font-bold tabular-nums" style={{ color: previewAccent }}>
                      1&nbsp;950,00&nbsp;€
                    </span>
                  </div>
                </div>

                {/* Floating interactive palette card */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-sm">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                    <Palette className="h-3.5 w-3.5" style={{ color: previewAccent }} />
                    {locale === 'fr' ? 'Tester une couleur' : 'Try a color'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {swatchColors.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Couleur ${hex}`}
                        onClick={() => setPreviewAccent(hex)}
                        className={`h-5 w-5 rounded-full border-2 transition-transform ${
                          previewAccent === hex ? 'scale-110 border-[var(--border-strong)]' : 'border-[var(--bg-surface)]'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <span className="ml-1 font-mono text-xs font-semibold text-[var(--ink-muted)]">
                      {previewAccent}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Real-time Invoice & Follow-up Tracking */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
              <div>
                <h3 className="text-xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
                  {locale === 'fr'
                    ? 'Suivi des statuts & relances en temps réel'
                    : 'Real-time invoice & follow-up tracking'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                  {locale === 'fr'
                    ? 'Sachez exactement ce qui n’a jamais été relancé, ce qui est approuvé et quand un client vous répond.'
                    : 'Know instantly which invoices have never been chased, what is queued, and when a client replies.'}
                </p>
              </div>

              <div className="mt-6 space-y-2.5 rounded-xl bg-[var(--bg-canvas)] p-4">
                {[
                  {
                    icon: FileText,
                    title: 'Facture émise · FA-2026-042',
                    sub: 'Jamais relancé · 1re action prête',
                    date: 'Aujourd’hui',
                    tint: 'bg-[#FDF6E9] text-[#8A5300]',
                  },
                  {
                    icon: Send,
                    title: 'Relance Co-pilote envoyée',
                    sub: 'Depuis compta@entreprise.fr (1/5)',
                    date: 'J+3',
                    tint: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]',
                  },
                  {
                    icon: Eye,
                    title: 'Réponse détectée — Pause auto',
                    sub: 'Virement annoncé · dossier bloqué pour vérif.',
                    date: 'J+5',
                    tint: 'bg-[#ECF6F1] text-[#1F5E42]',
                  },
                ].map((ev) => {
                  const Icon = ev.icon;
                  return (
                    <div
                      key={ev.title}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ev.tint}`}>
                          <Icon className="h-4 w-4" strokeWidth={1.6} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[var(--ink-primary)]">{ev.title}</div>
                          <div className="truncate text-xs text-[var(--ink-muted)]">{ev.sub}</div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-[var(--ink-muted)]">
                        {ev.date}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Showcase 3 & 4: Analytics & Co-pilot Reminders */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-accent-text)]">
                <BarChart3 className="h-4 w-4" />
                {locale === 'fr' ? 'Pilotage trésorerie' : 'Cashflow analytics'}
              </div>
              <h3 className="mt-2 text-xl font-bold text-[var(--ink-primary)]">
                {locale === 'fr'
                  ? 'Priorisez ce qui rapporte du cash vite'
                  : 'Prioritize high-impact cash recovery'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                {locale === 'fr'
                  ? 'To-do list quotidienne priorisée par montant, retard et réponses clients — avec notes post-RDV résumées par l’IA.'
                  : 'Daily prioritized To-do queue sorted by amount, overdue age, and AI-summarized meeting notes.'}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-accent-text)]">
                <BellRing className="h-4 w-4" />
                {locale === 'fr' ? 'Relances Co-pilote & Manuel' : 'Co-pilot & Manual follow-ups'}
              </div>
              <h3 className="mt-2 text-xl font-bold text-[var(--ink-primary)]">
                {locale === 'fr'
                  ? 'Envoyez depuis votre vraie boîte mail pro'
                  : 'Send from your own company mailbox'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                {locale === 'fr'
                  ? 'Gmail, Microsoft 365, SMTP OVH/IONOS ou envoi manuel assisté : vos relances restent humaines et en mode texte sobre.'
                  : 'Gmail, Microsoft 365, custom SMTP or assisted manual sending with human plain-text templates.'}
              </p>
            </div>
          </div>
        </section>

        {/* Interactive ROI Calculator */}
        <section id="calculator" className="mx-auto mt-16 max-w-5xl px-4 sm:px-8">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xs sm:p-10">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
                <Calculator className="h-3.5 w-3.5" strokeWidth={1.6} />
                {t.navCalculator}
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                {t.calcTitle}
              </h2>
              <p className="mt-2 text-sm text-[var(--ink-secondary)]">{t.calcSub}</p>
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-12">
              <div className="grid gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 sm:grid-cols-2 lg:col-span-7">
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[var(--ink-secondary)]">
                    <span>{t.overdueLabel}</span>
                    <span className="font-mono font-bold tabular-nums text-[var(--ink-primary)]">
                      {overdueCount}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={overdueCount}
                    onChange={(e) => setOverdueCount(Number(e.target.value))}
                    className="w-full accent-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                    {t.avgInvLabel}
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={avgInvoiceEur}
                    onChange={(e) => setAvgInvoiceEur(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm font-semibold tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[var(--ink-secondary)]">
                    <span>{t.quotesLabel}</span>
                    <span className="font-mono font-bold tabular-nums text-[var(--ink-primary)]">
                      {dormantQuotes}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={dormantQuotes}
                    onChange={(e) => setDormantQuotes(Number(e.target.value))}
                    className="w-full accent-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                    {t.avgQuoteLabel}
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={avgQuoteEur}
                    onChange={(e) => setAvgQuoteEur(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm font-semibold tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 lg:col-span-5">
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                  <div className="text-xs font-medium text-[var(--ink-secondary)]">{t.kpiImmobilized}</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
                    {formatMoney(overdueTotalCents + quotesTotalCents, 'EUR', locale)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--brand-accent)]/35 bg-[var(--brand-accent-soft)]/70 p-4">
                  <div className="text-xs font-semibold text-[var(--brand-accent-text)]">{t.kpiRecoverable}</div>
                  <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[var(--ink-primary)]">
                    {formatMoney(recoverableCents, 'EUR', locale)}
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
                  <span className="font-medium text-[var(--ink-secondary)]">{t.kpiRate}</span>
                  <span className="font-mono text-sm font-bold tabular-nums text-[#1F5E42]">
                    {formatPercent(recoveryRate, locale)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="mx-auto mt-16 max-w-5xl px-4 sm:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              {t.pricingTitle}
            </h2>
            {annualEnabled && (
              <div className="mt-5 inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
                <button
                  type="button"
                  onClick={() => setInterval('month')}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                    activeInterval === 'month' ? 'bg-[#111018] text-white' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {locale === 'fr' ? 'Mensuel' : 'Monthly'}
                </button>
                <button
                  type="button"
                  onClick={() => setInterval('year')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                    activeInterval === 'year' ? 'bg-[#111018] text-white' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {locale === 'fr' ? 'Annuel' : 'Annual'}
                  <span className="rounded bg-[#ECF6F1] px-2 py-0.5 text-xs font-bold text-[#1F5E42]">
                    2&nbsp;mois offerts
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {t.plans.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-surface)] p-6 ${
                  plan.highlight
                    ? 'border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]/30 shadow-[0_14px_40px_rgba(110,82,245,0.1)]'
                    : 'border-[var(--border-hairline)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-[var(--ink-primary)]">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="rounded-full bg-[var(--brand-accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-accent-text)]">
                        {locale === 'fr' ? 'Populaire' : 'Popular'}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-bold tabular-nums text-[var(--ink-primary)]">
                      {plan.price}
                    </span>
                    <span className="whitespace-nowrap text-xs font-medium text-[var(--ink-secondary)]">
                      {plan.period}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink-secondary)]">{plan.desc}</p>
                  <ul className="mt-5 space-y-2.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs font-medium text-[var(--ink-primary)]">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-accent-text)]" strokeWidth={1.7} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 space-y-1.5">
                  <Link
                    href={plan.tier === 'TRIAL' ? '/signup' : `/checkout?plan=${plan.tier}&interval=${activeInterval}`}
                    className={`flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-all ${
                      plan.highlight
                        ? 'bg-gradient-to-b from-[#7E63FF] to-[#6142F4] text-white shadow-xs hover:brightness-110'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {plan.cta}
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </Link>
                  <p className="text-center text-xs text-[var(--ink-muted)]">{plan.subNote}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 text-center text-xs text-[var(--ink-secondary)]">{t.sepaNote}</p>
        </section>

        {/* Bottom Overlapping CTA Card (bridging Light body into Dark Obsidian Footer) */}
        <div className="relative z-20 mx-auto mt-20 -mb-44 max-w-5xl px-4 sm:px-8">
          <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_24px_70px_rgba(0,0,0,0.5)]">
            <div className="grid items-center md:grid-cols-[0.85fr_1.15fr]">
              {/* Abstract luminous violet wave graphic matching Screenshot 4 */}
              <div className="relative flex h-44 items-center justify-center overflow-hidden bg-[var(--bg-canvas)] md:h-full">
                <svg
                  viewBox="0 0 360 240"
                  className="h-full w-full"
                  aria-hidden="true"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <defs>
                    <linearGradient id="avelonnWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#6E52F5" stopOpacity="0.48" />
                      <stop offset="55%" stopColor="#9B87FF" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M-20,20 C70,40 130,115 245,95 C190,155 100,190 -20,235 Z"
                    fill="url(#avelonnWaveGrad)"
                  />
                  {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                    <path
                      key={idx}
                      d={`M-30,${30 + idx * 14} C80,${55 + idx * 12} 145,${135 - idx * 8} 270,${
                        105 + idx * 6
                      }`}
                      fill="none"
                      stroke="#6E52F5"
                      strokeOpacity={0.18 + idx * 0.04}
                      strokeWidth="1.2"
                    />
                  ))}
                </svg>
              </div>

              <div className="p-7 sm:p-10">
                <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                  {locale === 'fr'
                    ? 'Démarrez avec Avelonn Recover'
                    : 'Get Started with Avelonn Recover'}
                </h2>
                <p className="mt-2.5 max-w-md text-sm text-[var(--ink-secondary)]">
                  {locale === 'fr'
                    ? 'Testez l’import PDF IA Vision, la personnalisation aux couleurs de votre entreprise et le suivi Co-pilote en quelques minutes.'
                    : 'Try AI Vision PDF import, brand color customization, and Co-pilot reminders in minutes.'}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/signup?intent=trial"
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#7E63FF] to-[#6142F4] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-110"
                  >
                    {t.ctaStart}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(true)}
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    {t.heroDemo}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Deep Obsidian Multi-Column Footer */}
      <footer className="landing-obsidian-grid relative pt-36 pb-12 text-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid gap-10 border-b border-white/10 pb-12 md:grid-cols-12">
            <div className="space-y-4 md:col-span-5">
              <div className="flex items-center">
                <BrandLockup variant="dark" className="h-9 w-auto" />
              </div>
              <p className="max-w-sm text-xs leading-relaxed text-[var(--ink-muted)]">{t.footerTagline}</p>
              <div className="flex items-center gap-2.5 pt-1">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-accent)]/20 text-[#B8A9FF]">
                  <MailCheck className="h-4 w-4" />
                </span>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-accent)]/20 text-[#B8A9FF]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span className="text-xs text-[var(--ink-muted)]">
                  {locale === 'fr' ? 'RGPD / RFC 8058 · Hébergement sécurisé' : 'GDPR / RFC 8058'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 text-xs sm:grid-cols-3 md:col-span-7">
              <div className="space-y-2.5">
                <div className="font-semibold text-white">Produit</div>
                <ul className="space-y-2 text-[var(--ink-muted)]">
                  <li>
                    <a href="#features" className="hover:text-white">
                      Devis &amp; Factures
                    </a>
                  </li>
                  <li>
                    <a href="#calculator" className="hover:text-white">
                      Calculateur ROI
                    </a>
                  </li>
                  <li>
                    <Link href="/pricing" className="hover:text-white">
                      Tarifs Solo &amp; Pro
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="font-semibold text-white">Accès</div>
                <ul className="space-y-2 text-[var(--ink-muted)]">
                  <li>
                    <Link href="/signup?intent=trial" className="hover:text-white">
                      Démarrer l’essai gratuit
                    </Link>
                  </li>
                  <li>
                    <Link href="/demo" className="hover:text-white">
                      Tester la démo
                    </Link>
                  </li>
                  <li>
                    <Link href="/login" className="hover:text-white">
                      {t.login}
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="font-semibold text-white">Légal</div>
                <ul className="space-y-2 text-[var(--ink-muted)]">
                  <li>
                    <Link href="/mentions-legales" className="hover:text-white">
                      Mentions légales
                    </Link>
                  </li>
                  <li>
                    <Link href="/cgu-cgv" className="hover:text-white">
                      CGU / CGV
                    </Link>
                  </li>
                  <li>
                    <Link href="/confidentialite" className="hover:text-white">
                      Confidentialité
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
            <span>© {new Date().getFullYear()} Avelonn Recover. Tous droits réservés.</span>
            <span>Paiement SaaS sécurisé Stripe · Zéro commission sur vos factures</span>
          </div>
        </div>
      </footer>

      <DemoLeadModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        source="landing_hero"
      />
    </div>
  );
}
