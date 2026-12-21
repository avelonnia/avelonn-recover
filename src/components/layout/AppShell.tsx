'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileUp,
  Layers,
  MailCheck,
  Plug,
  FileText,
  Settings,
  Menu,
  X,
  LogOut,
  Zap,
  ShieldCheck,
  CreditCard,
  NotebookPen,
  Bot,
  BookOpen,
  Lock,
  FlaskConical,
  ArrowRight,
} from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import {
  PLAN_LIMITS,
  TRIAL_DURATION_DAYS,
  getTrialDaysRemaining,
  isTrialExpired,
} from '@/config/plans';
import type { WorkspaceRow } from '@/lib/types';

interface AppShellProps {
  workspace: WorkspaceRow;
  userEmail: string;
  isDemoMode?: boolean;
  isDemo?: boolean;
  hasUsedTrialForDemoEmail?: boolean;
  children: React.ReactNode;
}

export function AppShell({
  workspace,
  userEmail,
  isDemoMode = false,
  isDemo = false,
  hasUsedTrialForDemoEmail = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const demoActive = Boolean(isDemoMode || isDemo);
  const locale = workspace.default_locale === 'en' ? 'en' : 'fr';

  const aiLocked = demoActive || !PLAN_LIMITS[workspace.plan_tier]?.aiChatEnabled;

  const navItems = [
    {
      href: '/dashboard',
      label: locale === 'fr' ? 'Tableau de bord' : 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      href: '/import',
      label: locale === 'fr' ? 'Importer (IA Vision)' : 'Import (AI Vision)',
      icon: FileUp,
    },
    {
      href: '/rdv',
      label: locale === 'fr' ? 'Pense-bête RDV' : 'Meeting notes',
      icon: NotebookPen,
    },
    {
      href: '/playbooks',
      label: 'Playbooks',
      icon: Layers,
    },
    {
      href: '/scenarios',
      label: locale === 'fr' ? 'Scénarios emails' : 'Email scenarios',
      icon: MailCheck,
    },
    {
      href: '/integrations',
      label: locale === 'fr' ? 'Intégrations' : 'Integrations',
      icon: Plug,
    },
  ];

  const secondaryItems = [
    {
      href: '/quick-docs',
      label: locale === 'fr' ? 'Devis & Factures' : 'Quotes & Invoices',
      icon: FileText,
      badge: null as string | null,
    },
    {
      href: '/assistant',
      label: locale === 'fr' ? 'Assistant IA' : 'AI Assistant',
      icon: Bot,
      badge: aiLocked ? 'Solo / Pro' : null,
    },
    {
      href: '/aide',
      label: locale === 'fr' ? 'Guide & Vidéos' : 'Guide & Videos',
      icon: BookOpen,
      badge: null as string | null,
    },
    {
      href: '/settings',
      label: locale === 'fr' ? 'Paramètres' : 'Settings',
      icon: Settings,
      badge: null as string | null,
    },
  ];

  const handleSignOut = async () => {
    if (demoActive) {
      await fetch('/api/demo/exit', { method: 'POST' });
    } else if (isSupabaseClientConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push('/login');
    router.refresh();
  };

  const renderSidebarBody = () => (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-4">
      <div>
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="mb-4 flex items-center gap-2.5 px-2 py-1"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-avelonn-violet text-white shadow-sm">
            <Zap className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-text-primary">
              <span>Avelonn Recover</span>
              {demoActive && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                  DÉMO
                </span>
              )}
            </div>
            <div className="max-w-[155px] truncate text-xs text-text-secondary">
              {workspace.company_name}
            </div>
          </div>
        </Link>

        <div className="mb-4 rounded-xl border border-border-subtle bg-surface-frame p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-text-secondary">
              {locale === 'fr' ? 'Relances auto' : 'Auto follow-ups'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                workspace.reminders_global_enabled
                  ? 'bg-status-paid-bg text-status-paid'
                  : 'bg-status-draft-bg text-status-draft'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  workspace.reminders_global_enabled ? 'bg-status-paid' : 'bg-status-draft'
                }`}
              />
              {workspace.reminders_global_enabled ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-avelonn-violet-soft text-avelonn-violet'
                    : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="my-3.5 border-t border-border-subtle" />

        <nav className="space-y-1">
          {secondaryItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-avelonn-violet-soft text-avelonn-violet'
                    : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {item.badge && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-surface-frame px-1.5 py-0.5 text-[9px] font-bold text-text-secondary">
                    <Lock className="h-2.5 w-2.5" />
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-4 space-y-3 border-t border-border-subtle pt-4">
        {demoActive ? (
          <div className="rounded-2xl border border-amber-300/80 bg-amber-50/90 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-amber-900">
              <span>Mode Démo</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-amber-800 border border-amber-200">
                DÉMO
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-amber-900/80">
              Données d’exemple — passez à Solo ou Pro pour vos vraies factures.
            </p>
            <Link
              href="/checkout?plan=SOLO"
              onClick={() => setMobileOpen(false)}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Passer à Solo / Pro
            </Link>
          </div>
        ) : (
          workspace.plan_tier === 'TRIAL' &&
          (() => {
            const daysLeft = getTrialDaysRemaining(workspace.trial_ends_at, workspace.trial_started_at);
            const expired = isTrialExpired({
              plan_tier: workspace.plan_tier,
              stripe_subscription_status: workspace.stripe_subscription_status,
              trial_ends_at: workspace.trial_ends_at,
              trial_started_at: workspace.trial_started_at,
            });
            return (
              <div className="rounded-2xl border border-avelonn-violet/25 bg-avelonn-violet-soft/60 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-avelonn-violet-deep">
                  <span>{expired ? 'Essai terminé' : `Essai gratuit · ${daysLeft}\u00A0j`}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-avelonn-violet">
                    {expired ? 'Expiré' : 'Actif'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-text-secondary">
                  {expired
                    ? 'Choisissez Solo ou Pro pour reprendre vos envois.'
                    : `1 seul essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise.`}
                </p>
                <Link
                  href="/checkout?plan=SOLO"
                  onClick={() => setMobileOpen(false)}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-avelonn-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Choisir Solo / Pro
                </Link>
              </div>
            );
          })()
        )}

        <div className="flex items-center gap-2 px-2 text-xs text-text-secondary">
          <ShieldCheck className="h-4 w-4 shrink-0 text-status-paid" />
          <span className="truncate">{userEmail}</span>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-status-overdue-bg hover:text-status-overdue"
        >
          <LogOut className="h-4 w-4" />
          <span>{demoActive ? 'Quitter la démo' : locale === 'fr' ? 'Déconnexion' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-frame">
      {/* Desktop Sidebar (248px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-border-subtle bg-surface-card md:block">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border-subtle bg-surface-card px-4 py-3 md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-avelonn-violet text-white">
            <Zap className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold text-text-primary">Avelonn Recover</span>
          {demoActive && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
              DÉMO
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Menu"
          className="rounded-lg border border-border-subtle p-2 text-text-primary"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-[260px] bg-surface-card shadow-xl">{renderSidebarBody()}</div>
          <div
            className="flex-1 bg-black/30 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <main className="md:pl-[248px]">
        <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8 space-y-5">
          {/* Permanent Demo Mode Banner — strictly separated from real Trial */}
          {demoActive && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-amber-50/70 to-slate-100 px-4 py-3 text-slate-900 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white">
                  <FlaskConical className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold sm:text-sm">
                    Mode Démo (données fictives)
                  </div>
                  <p className="mt-0.5 text-xs text-slate-700">
                    Vous explorez un espace d’exemple : aucun email réel n’est envoyé et vos modifications ne sont pas enregistrées. Pour utiliser Avelonn Recover avec vos vraies factures, passez à un abonnement Solo ou Pro.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/checkout?plan=SOLO"
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
                >
                  Passer à Solo / Pro
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {!hasUsedTrialForDemoEmail && (
                  <Link
                    href={`/signup?email=${encodeURIComponent(userEmail)}`}
                    className="text-xs font-semibold text-slate-700 underline hover:text-slate-950"
                  >
                    Créer mon espace réel (essai {TRIAL_DURATION_DAYS}&nbsp;j)
                  </Link>
                )}
              </div>
            </div>
          )}

          {children}
        </div>
      </main>
    </div>
  );
}
