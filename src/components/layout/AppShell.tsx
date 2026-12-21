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
} from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import {
  TRIAL_DURATION_DAYS,
  getTrialDaysRemaining,
  isTrialExpired,
} from '@/lib/plans';
import type { WorkspaceRow } from '@/lib/types';

interface AppShellProps {
  workspace: WorkspaceRow;
  userEmail: string;
  isDemo?: boolean;
  children: React.ReactNode;
}

export function AppShell({ workspace, userEmail, isDemo = false, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const locale = workspace.default_locale === 'en' ? 'en' : 'fr';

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
    },
    {
      href: '/settings',
      label: locale === 'fr' ? 'Paramètres' : 'Settings',
      icon: Settings,
    },
  ];

  const handleSignOut = async () => {
    if (isDemo) {
      await fetch('/api/demo/exit', { method: 'POST' });
    } else if (isSupabaseClientConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push('/login');
    router.refresh();
  };

  const renderSidebarBody = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="mb-5 flex items-center gap-2.5 px-2 py-1"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-avelonn-violet text-white shadow-sm">
            <Zap className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-text-primary">
              Avelonn Recover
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
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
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

        <div className="my-4 border-t border-border-subtle" />

        <nav className="space-y-1">
          {secondaryItems.map((item) => {
            const active = pathname === item.href;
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
      </div>

      <div className="space-y-3 border-t border-border-subtle pt-4">
        {(workspace.plan_tier === 'TRIAL' || isDemo) && (() => {
          const daysLeft = getTrialDaysRemaining(workspace.trial_ends_at, workspace.trial_started_at);
          const expired =
            !isDemo &&
            isTrialExpired({
              plan_tier: workspace.plan_tier,
              stripe_subscription_status: workspace.stripe_subscription_status,
              trial_ends_at: workspace.trial_ends_at,
              trial_started_at: workspace.trial_started_at,
            });
          const ctaHref = isDemo
            ? `/signup?email=${encodeURIComponent(userEmail)}`
            : '/checkout?plan=SOLO';
          return (
            <div className="rounded-2xl border border-avelonn-violet/25 bg-avelonn-violet-soft/60 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-avelonn-violet-deep">
                <span>
                  {isDemo
                    ? 'Démo interactive'
                    : expired
                    ? 'Essai terminé'
                    : `Essai gratuit · ${daysLeft}\u00A0j`}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-avelonn-violet">
                  {expired ? 'Expiré' : 'Essai'}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-text-secondary">
                {isDemo
                  ? 'Créez votre espace ou passez directement sur Solo / Pro.'
                  : expired
                  ? 'Choisissez Solo ou Pro pour reprendre vos envois.'
                  : `1 seul essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise.`}
              </p>
              <Link
                href={ctaHref}
                onClick={() => setMobileOpen(false)}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-avelonn-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
              >
                <CreditCard className="h-3.5 w-3.5" />
                {isDemo ? 'Créer mon espace' : 'Choisir Solo / Pro'}
              </Link>
            </div>
          );
        })()}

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
          <span>{isDemo ? 'Quitter la démo' : locale === 'fr' ? 'Déconnexion' : 'Sign out'}</span>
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
        </Link>
        <button
          type="button"
          aria-label="Menu"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg border border-border-subtle p-2 text-text-primary"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-avelonn-ink/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] bg-surface-card shadow-xl">
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-1.5 text-text-secondary hover:bg-surface-hover"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      <main className="md:pl-[248px]">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
