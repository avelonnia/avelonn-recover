'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Bot,
  FilePlus2,
  FileText,
  FileUp,
  Layers,
  LayoutDashboard,
  MailCheck,
  NotebookPen,
  PauseCircle,
  PlayCircle,
  Plug,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/Skeleton';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { buildDemoDataset } from '@/lib/demo-data';
import { formatMoney } from '@/lib/billing/money';
import type { WorkspaceRow } from '@/lib/types';

interface CommandItem {
  id: string;
  group: 'Actions rapides' | 'Navigation' | 'Dossiers & Clients';
  label: string;
  meta?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspaceRow;
  userEmail: string;
  isDemoMode: boolean;
}

interface SearchCache {
  clients: Array<{ id: string; name: string; email: string }>;
  receivables: Array<{ id: string; docNumber: string; clientName: string; amountCents: number; currency: string }>;
  quickDocs: Array<{ id: string; docNumber: string; clientName: string; totalTtcCents: number }>;
}

export function CommandPalette({
  open,
  onClose,
  workspace,
  userEmail,
  isDemoMode,
}: CommandPaletteProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [records, setRecords] = useState<SearchCache>({
    clients: [],
    receivables: [],
    quickDocs: [],
  });
  const [loadedOnce, setLoadedOnce] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open || loadedOnce) return;

    let cancelled = false;
    const load = async () => {
      if (isDemoMode) {
        const demo = buildDemoDataset(userEmail, workspace.company_name);
        if (!cancelled) {
          setRecords({
            clients: demo.contacts.map((c) => ({
              id: c.id,
              name: c.display_name,
              email: c.email_primary,
            })),
            receivables: demo.receivables.map((r) => ({
              id: r.id,
              docNumber: r.doc_number,
              clientName: r.contact?.display_name ?? 'Client',
              amountCents: r.balance_due_cents,
              currency: r.currency,
            })),
            quickDocs: demo.quickDocs.map((d) => ({
              id: d.id,
              docNumber: d.doc_number || d.temp_reference || 'Brouillon',
              clientName: d.client_name || 'Client',
              totalTtcCents: d.total_cents,
            })),
          });
          setLoadedOnce(true);
        }
        return;
      }

      if (!isSupabaseClientConfigured()) {
        setLoadedOnce(true);
        return;
      }

      setLoadingRecords(true);
      try {
        const supabase = createClient();
        const [{ data: contacts }, { data: recs }, { data: qdocs }] = await Promise.all([
          supabase
            .from('contacts')
            .select('id, display_name, email_primary')
            .eq('workspace_id', workspace.id)
            .limit(40),
          supabase
            .from('receivables')
            .select('id, doc_number, balance_due_cents, currency, contacts(display_name)')
            .eq('workspace_id', workspace.id)
            .order('due_date', { ascending: true })
            .limit(40),
          supabase
            .from('quick_documents')
            .select('id, doc_number, temp_reference, client_name, total_cents')
            .eq('workspace_id', workspace.id)
            .order('created_at', { ascending: false })
            .limit(30),
        ]);

        if (!cancelled) {
          setRecords({
            clients: (contacts ?? []).map((c) => ({
              id: c.id as string,
              name: (c.display_name as string) || 'Client',
              email: (c.email_primary as string) || '',
            })),
            receivables: (recs ?? []).map((r) => {
              const raw = r.contacts as { display_name?: string } | Array<{ display_name?: string }> | null;
              const cName = Array.isArray(raw) ? raw[0]?.display_name : raw?.display_name;
              return {
                id: r.id as string,
                docNumber: (r.doc_number as string) || '',
                clientName: cName || 'Client',
                amountCents: Number(r.balance_due_cents ?? 0),
                currency: (r.currency as string) || 'EUR',
              };
            }),
            quickDocs: (qdocs ?? []).map((d) => ({
              id: d.id as string,
              docNumber: (d.doc_number as string) || (d.temp_reference as string) || 'Brouillon',
              clientName: (d.client_name as string) || 'Client',
              totalTtcCents: Number(d.total_cents ?? 0),
            })),
          });
          setLoadedOnce(true);
        }
      } finally {
        if (!cancelled) setLoadingRecords(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, loadedOnce, open, userEmail, workspace.company_name, workspace.id]);

  const handleToggleGlobalPause = async () => {
    const nextState = !workspace.reminders_global_enabled;
    onClose();
    if (isDemoMode) {
      toast.info(
        nextState
          ? 'Relances auto activées (Action simulée en mode Démo).'
          : 'Relances auto mises en pause (Action simulée en mode Démo).'
      );
      return;
    }
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminders_global_enabled: nextState }),
      });
      if (res.ok) {
        toast.success(nextState ? 'Relances automatiques réactivées.' : 'Relances automatiques en pause.');
        router.refresh();
      } else {
        toast.error('Impossible de modifier le statut des envois.');
      }
    } catch {
      toast.error('Erreur réseau.');
    }
  };

  const items: CommandItem[] = useMemo(() => {
    const navigate = (href: string) => {
      onClose();
      if (isDemoMode) {
        if (href === '/dashboard' || href === '/demo') return;
        toast.info(
          'Cet onglet est disponible dans votre espace réel. Cliquez sur « Passer à Standard / Pro » pour démarrer.'
        );
        return;
      }
      router.push(href);
    };

    const base: CommandItem[] = [
      {
        id: 'act-new-quote',
        group: 'Actions rapides',
        label: 'Nouveau devis',
        meta: 'Devis & Factures',
        icon: FilePlus2,
        onSelect: () => navigate('/quick-docs'),
      },
      {
        id: 'act-import-pdf',
        group: 'Actions rapides',
        label: 'Importer un PDF',
        meta: 'IA Vision',
        icon: FileUp,
        onSelect: () => navigate('/import'),
      },
      {
        id: 'act-toggle-send',
        group: 'Actions rapides',
        label: workspace.reminders_global_enabled
          ? 'Mettre les envois en pause'
          : 'Reprendre les envois automatiques',
        meta: workspace.reminders_global_enabled ? 'Actuellement ON' : 'Actuellement OFF',
        icon: workspace.reminders_global_enabled ? PauseCircle : PlayCircle,
        onSelect: () => void handleToggleGlobalPause(),
      },
      {
        id: 'act-help',
        group: 'Actions rapides',
        label: 'Aide & Vidéos',
        meta: 'Tutoriels pas-à-pas',
        icon: BookOpen,
        onSelect: () => navigate('/aide'),
      },
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        label: 'Tableau de bord',
        icon: LayoutDashboard,
        onSelect: () => navigate('/dashboard'),
      },
      {
        id: 'nav-rdv',
        group: 'Navigation',
        label: 'Pense-bête RDV',
        icon: NotebookPen,
        onSelect: () => navigate('/rdv'),
      },
      {
        id: 'nav-playbooks',
        group: 'Navigation',
        label: 'Playbooks',
        icon: Layers,
        onSelect: () => navigate('/playbooks'),
      },
      {
        id: 'nav-scenarios',
        group: 'Navigation',
        label: 'Scénarios emails',
        icon: MailCheck,
        onSelect: () => navigate('/scenarios'),
      },
      {
        id: 'nav-integrations',
        group: 'Navigation',
        label: 'Intégrations',
        icon: Plug,
        onSelect: () => navigate('/integrations'),
      },
      {
        id: 'nav-quickdocs',
        group: 'Navigation',
        label: 'Devis & Factures',
        icon: FileText,
        onSelect: () => navigate('/quick-docs'),
      },
      {
        id: 'nav-assistant',
        group: 'Navigation',
        label: 'Assistant IA',
        icon: Bot,
        onSelect: () => navigate('/assistant'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Paramètres',
        icon: Settings,
        onSelect: () => navigate('/settings'),
      },
    ];

    const recordItems: CommandItem[] = [
      ...records.receivables.map((r) => ({
        id: `rec-${r.id}`,
        group: 'Dossiers & Clients' as const,
        label: `${r.docNumber} · ${r.clientName}`,
        meta: formatMoney(r.amountCents, r.currency, 'fr'),
        icon: FileText,
        onSelect: () => navigate(`/dashboard?q=${encodeURIComponent(r.docNumber)}`),
      })),
      ...records.quickDocs.map((d) => ({
        id: `qd-${d.id}`,
        group: 'Dossiers & Clients' as const,
        label: `${d.docNumber} · ${d.clientName}`,
        meta: `${formatMoney(d.totalTtcCents, 'EUR', 'fr')} · Devis/Facture`,
        icon: FileText,
        onSelect: () => navigate('/quick-docs'),
      })),
      ...records.clients.map((c) => ({
        id: `cl-${c.id}`,
        group: 'Dossiers & Clients' as const,
        label: c.name,
        meta: c.email,
        icon: User,
        onSelect: () => navigate(`/dashboard?q=${encodeURIComponent(c.name)}`),
      })),
    ];

    return [...base, ...recordItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, workspace.reminders_global_enabled, isDemoMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return items.slice(0, 14);
    }
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.meta && item.meta.toLowerCase().includes(q)) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [items, query]);

  const safeSelectedIndex =
    filtered.length > 0 ? Math.min(selectedIndex, filtered.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[safeSelectedIndex]) {
        e.preventDefault();
        filtered[safeSelectedIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filtered, onClose, open, safeSelectedIndex]);

  if (!open) return null;

  const grouped = (['Actions rapides', 'Dossiers & Clients', 'Navigation'] as const)
    .map((group) => ({
      group,
      rows: filtered.filter((item) => item.group === group),
    }))
    .filter((g) => g.rows.length > 0);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center bg-[#111018]/35 px-4 pt-16 sm:pt-24"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Rechercher un client, une facture, un écran ou une action…"
            className="w-full bg-transparent text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-[5px] border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
          >
            Échap
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {loadingRecords && (
            <div className="space-y-1.5 p-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-5/6" />
            </div>
          )}

          {grouped.length === 0 && !loadingRecords ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <X className="h-5 w-5 text-[var(--ink-muted)]" strokeWidth={1.5} />
              <p className="mt-2 text-xs text-[var(--ink-secondary)]">Aucun résultat pour « {query} ».</p>
            </div>
          ) : (
            <div className="space-y-3">
              {grouped.map((section) => (
                <div key={section.group}>
                  <div className="px-2.5 py-1 text-xs font-semibold text-[var(--ink-muted)]">
                    {section.group}
                  </div>
                  <div className="space-y-0.5">
                    {section.rows.map((item) => {
                      const idx = filtered.findIndex((f) => f.id === item.id);
                      const active = idx === safeSelectedIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={item.onSelect}
                          className={`flex w-full items-center justify-between gap-3 rounded-[5px] px-2.5 py-2 text-left text-xs transition-colors ${
                            active
                              ? 'bg-[var(--brand-accent-soft)] text-[var(--ink-primary)]'
                              : 'text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--brand-accent-text)]' : 'text-[var(--ink-secondary)]'}`}
                              strokeWidth={1.5}
                            />
                            <span className="truncate font-medium">{item.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {item.meta && (
                              <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                                {item.meta}
                              </span>
                            )}
                            {active && <ArrowRight className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" strokeWidth={1.5} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-xs text-[var(--ink-muted)]">
          <span>↑↓ naviguer · Entrée ouvrir</span>
          <span className="font-mono">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
