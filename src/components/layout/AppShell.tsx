'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutGroup, motion } from 'framer-motion';
import { toast } from 'sonner';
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
  ShieldCheck,
  CreditCard,
  NotebookPen,
  Bot,
  BookOpen,
  Calendar,
  Lock,
  FlaskConical,
  ArrowRight,
  Search,
} from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import {
  TRIAL_DURATION_DAYS,
  getEffectivePlanLimits,
  getTrialDaysRemaining,
  isTrialExpired,
} from '@/config/plans';
import {
  buildWorkspaceThemeVars,
  clearPublishedBrandTheme,
  getBrandThemeSnapshot,
  parseBrandThemeSnapshot,
  subscribeBrandTheme,
} from '@/lib/branding/workspace-theme';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { GlobalPdfDropzone } from '@/components/layout/GlobalPdfDropzone';
import { NotificationsBell } from '@/components/layout/NotificationsBell';
import { BrandMark } from '@/components/ui/BrandLogo';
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
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const demoActive = Boolean(isDemoMode || isDemo);
  const locale = workspace.default_locale === 'en' ? 'en' : 'fr';

  const aiLocked = demoActive || !getEffectivePlanLimits(workspace.plan_tier, userEmail).aiChatEnabled;

  const liveThemeRaw = useSyncExternalStore(
    subscribeBrandTheme,
    () => getBrandThemeSnapshot(demoActive),
    () => null
  );

  const effectiveBrandTheme = useMemo(() => {
    const override = parseBrandThemeSnapshot(liveThemeRaw);
    return {
      brand_primary_color: override?.brand_primary_color ?? workspace.brand_primary_color,
      brand_secondary_color: override?.brand_secondary_color ?? workspace.brand_secondary_color,
      brand_surface_style: override?.brand_surface_style ?? workspace.brand_surface_style,
    };
  }, [liveThemeRaw, workspace.brand_primary_color, workspace.brand_secondary_color, workspace.brand_surface_style]);

  const themeVars = useMemo(() => buildWorkspaceThemeVars(effectiveBrandTheme), [effectiveBrandTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const keys = Object.keys(themeVars);
    Object.entries(themeVars).forEach(([key, value]) => {
      root.style.setProperty(key, value);
    });
    return () => {
      keys.forEach((key) => {
        root.style.removeProperty(key);
      });
    };
  }, [themeVars]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
      href: '/agenda',
      label: 'Agenda',
      icon: Calendar,
      badge: null as string | null,
    },
    {
      href: '/assistant',
      label: locale === 'fr' ? 'Assistant IA' : 'AI Assistant',
      icon: Bot,
      badge: aiLocked ? 'Pro' : null,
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
    clearPublishedBrandTheme(demoActive);
    if (demoActive) {
      await fetch('/api/demo/exit', { method: 'POST' }).catch(() => undefined);
    } else {
      if (isSupabaseClientConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut().catch(() => undefined);
      }
      await fetch('/api/auth/signout', { method: 'POST' }).catch(() => undefined);
    }
    router.push('/connexion');
    router.refresh();
  };

  const renderSidebarBody = () => (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-4">
      <div>
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="mb-3 flex items-center gap-2.5 px-1.5 py-1"
        >
          <BrandMark size={32} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-[var(--ink-primary)]">
              <span>Avelonn Recover</span>
              {demoActive && (
                <span className="rounded-[4px] border border-[#D97706]/30 bg-[#FDF6E9] px-1.5 py-0.5 text-xs font-bold text-[#8A5300]">
                  DÉMO
                </span>
              )}
            </div>
            <div className="max-w-[155px] truncate text-xs text-[var(--ink-secondary)]">
              {workspace.company_name}
            </div>
          </div>
        </Link>

        {/* Discreet Command Palette Trigger + Notifications Bell */}
        <div className="mb-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              setPaletteOpen(true);
            }}
            className="flex flex-1 items-center justify-between gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--ink-muted)] transition-colors hover:border-[var(--brand-accent-border)] hover:text-[var(--ink-primary)]"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Rechercher…</span>
            </span>
            <kbd className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-secondary)]">
              ⌘K
            </kbd>
          </button>
          <NotificationsBell isDemoMode={demoActive} />
        </div>

        {/* Auto-followups live status */}
        <div className="mb-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink-secondary)]">
              {locale === 'fr' ? 'Relances auto' : 'Auto follow-ups'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-xs font-semibold ${
                workspace.reminders_global_enabled
                  ? 'bg-[#ECF6F1] text-[#1F5E42]'
                  : 'bg-[#F2F4F7] text-[var(--ink-secondary)]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  workspace.reminders_global_enabled
                    ? 'animate-pulse-slow bg-[#1F7A54]'
                    : 'bg-[#64748B]'
                }`}
              />
              {workspace.reminders_global_enabled ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>

        <LayoutGroup id="sidebar-active-nav">
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const targetHref = demoActive ? '/demo' : item.href;
              const active =
                pathname === targetHref ||
                pathname.startsWith(`${targetHref}/`) ||
                (demoActive && item.href === '/dashboard' && pathname === '/demo');
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={targetHref}
                  prefetch={!demoActive}
                  onClick={(e) => {
                    setMobileOpen(false);
                    if (demoActive && item.href !== '/dashboard') {
                      e.preventDefault();
                      toast.info(
                        'Cet onglet est disponible dans votre espace réel. Cliquez sur « Passer à Standard / Pro » pour démarrer.'
                      );
                    }
                  }}
                  className={`relative flex items-center gap-2.5 rounded-[6px] px-3 py-2 text-[14px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[#FFFFFF]/80 hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeNav"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      aria-hidden="true"
                      className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px] rounded-r bg-[var(--brand-accent)]"
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--brand-accent-text)]' : 'text-[var(--ink-secondary)]'}`}
                    strokeWidth={1.6}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="my-3.5 border-t border-[var(--border-hairline)]" />

          <nav className="space-y-0.5">
            {secondaryItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={demoActive ? '/demo' : item.href}
                  prefetch={!demoActive}
                  onClick={(e) => {
                    setMobileOpen(false);
                    if (demoActive) {
                      e.preventDefault();
                      toast.info(
                        'Cet onglet est disponible dans votre espace réel. Cliquez sur « Passer à Standard / Pro » pour démarrer.'
                      );
                    }
                  }}
                  className={`relative flex items-center justify-between gap-1.5 rounded-[6px] px-3 py-2 text-[14px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[#FFFFFF]/80 hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeNav"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      aria-hidden="true"
                      className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px] rounded-r bg-[var(--brand-accent)]"
                    />
                  )}
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--brand-accent-text)]' : 'text-[var(--ink-secondary)]'}`}
                      strokeWidth={1.6}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs font-semibold text-[var(--ink-secondary)]">
                      <Lock className="h-2.5 w-2.5" strokeWidth={1.5} />
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>
      </div>

      <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
        {demoActive ? (
          <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-primary)]">
              <span>Espace découverte</span>
              <span className="rounded-[4px] border border-[#D97706]/30 bg-[#FDF6E9] px-1.5 py-0.5 text-xs font-bold text-[#8A5300]">
                DÉMO
              </span>
            </div>
            <Link
              href="/tarifs"
              onClick={() => setMobileOpen(false)}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
            >
              <CreditCard className="h-3.5 w-3.5" strokeWidth={1.5} />
              Passer à Standard / Pro
            </Link>
          </div>
        ) : (
          workspace.plan_tier === 'TRIAL' &&
          (() => {
            const daysLeft = getTrialDaysRemaining(workspace.trial_ends_at, workspace.trial_started_at);
            const expired = isTrialExpired(
              {
                plan_tier: workspace.plan_tier,
                stripe_subscription_status: workspace.stripe_subscription_status,
                trial_ends_at: workspace.trial_ends_at,
                trial_started_at: workspace.trial_started_at,
              },
              Date.now(),
              userEmail
            );
            return (
              <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-primary)]">
                  <span className="tabular-nums">
                    {expired ? 'Essai terminé' : `Essai · ${daysLeft}\u00A0j`}
                  </span>
                  <span
                    className={`rounded-[4px] px-1.5 py-0.5 text-xs font-semibold ${
                      expired
                        ? 'bg-[#FCEEEA] text-[#9B2C2C]'
                        : 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                    }`}
                  >
                    {expired ? 'Expiré' : 'Actif'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-snug text-[var(--ink-secondary)]">
                  {expired
                    ? 'Choisissez Standard ou Pro pour reprendre vos envois.'
                    : `1 essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise.`}
                </p>
                <Link
                  href="/tarifs"
                  onClick={() => setMobileOpen(false)}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
                >
                  <CreditCard className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Choisir Standard / Pro
                </Link>
              </div>
            );
          })()
        )}

        <div className="flex items-center gap-2 px-1.5 text-xs text-[var(--ink-secondary)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#1F5E42]" strokeWidth={1.5} />
          <span className="truncate">{userEmail}</span>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[#FCEEEA] hover:text-[#9B2C2C]"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.5} />
          <span>{demoActive ? 'Quitter la démo' : locale === 'fr' ? 'Déconnexion' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div style={themeVars as React.CSSProperties} className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <GlobalPdfDropzone />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode={demoActive}
      />

      {/* Desktop Sidebar (248px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] md:block">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-4 py-3 md:hidden">
        <Link href={demoActive ? '/demo' : '/dashboard'} className="flex items-center gap-2">
          <BrandMark size={28} />
          <span className="text-sm font-bold text-[var(--ink-primary)]">Avelonn Recover</span>
          {demoActive && (
            <span className="rounded-[4px] border border-[#D97706]/30 bg-[#FDF6E9] px-1.5 py-0.5 text-xs font-bold text-[#8A5300]">
              DÉMO
            </span>
          )}
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Rechercher"
            className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-secondary)]"
          >
            <Search className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Menu"
            className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-primary)]"
          >
            {mobileOpen ? <X className="h-4 w-4" strokeWidth={1.5} /> : <Menu className="h-4 w-4" strokeWidth={1.5} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-[260px] border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)]">{renderSidebarBody()}</div>
          <div
            className="flex-1 bg-[#111018]/35"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <main className="app-ambient min-h-screen md:pl-[248px]">
        <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-8 sm:py-8">
          {/* Permanent Demo Mode Banner — strictly separated from real Trial */}
          {demoActive && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#D97706]/30 border-l-2 border-l-[#D97706] bg-[#FDF6E9] px-4 py-3 text-[var(--ink-primary)]">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-[#D97706] text-white">
                  <FlaskConical className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#8A5300] sm:text-sm">
                    Mode Démo (données fictives)
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                    Vous explorez un espace d’exemple : aucun email réel n’est envoyé et vos modifications ne sont pas enregistrées. Pour utiliser Avelonn Recover avec vos vraies factures, passez à un abonnement Standard ou Pro.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/tarifs"
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
                >
                  Passer à Standard / Pro
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
                <Link
                  href="/tarifs"
                  className="text-xs font-semibold text-[var(--brand-accent-text)] underline hover:text-[var(--ink-primary)]"
                >
                  Voir les tarifs
                </Link>
              </div>
            </div>
          )}

          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}
