'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationRow } from '@/lib/types';

let notifCache: { items: NotificationRow[]; unreadCount: number; fetchedAt: number } | null = null;
const NOTIF_CACHE_TTL_MS = 30_000;

export function NotificationsBell({ isDemoMode = false }: { isDemoMode?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'unread' | 'all'>('unread');
  const [items, setItems] = useState<NotificationRow[]>(() =>
    !isDemoMode && notifCache ? notifCache.items : []
  );
  const [unreadCount, setUnreadCount] = useState(() =>
    !isDemoMode && notifCache ? notifCache.unreadCount : 0
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isDemoMode) return;
    if (notifCache && Date.now() - notifCache.fetchedAt < NOTIF_CACHE_TTL_MS) {
      return;
    }
    let active = true;
    fetch('/api/notifications')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const nextItems = (data.notifications ?? []) as NotificationRow[];
        const nextUnread = Number(data.unreadCount ?? 0);
        notifCache = { items: nextItems, unreadCount: nextUnread, fetchedAt: Date.now() };
        setItems(nextItems);
        setUnreadCount(nextUnread);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isDemoMode]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const markAllRead = async () => {
    const readIso = new Date().toISOString();
    setItems((prev) => {
      const next = prev.map((n) => ({ ...n, read_at: n.read_at ?? readIso }));
      if (!isDemoMode) notifCache = { items: next, unreadCount: 0, fetchedAt: Date.now() };
      return next;
    });
    setUnreadCount(0);
    if (!isDemoMode) {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
    }
  };

  const openNotification = async (n: NotificationRow) => {
    if (!n.read_at) {
      const readIso = new Date().toISOString();
      const nextUnread = Math.max(0, unreadCount - 1);
      setItems((prev) => {
        const next = prev.map((x) => (x.id === n.id ? { ...x, read_at: readIso } : x));
        if (!isDemoMode) notifCache = { items: next, unreadCount: nextUnread, fetchedAt: Date.now() };
        return next;
      });
      setUnreadCount(nextUnread);
      if (!isDemoMode) {
        void fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: n.id }),
        });
      }
    }
    setOpen(false);
    if (n.href) router.push(n.href);
  };

  const visible = filter === 'unread' ? items.filter((n) => !n.read_at) : items;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label="Notifications"
        className="relative flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
      >
        <Bell className="h-4 w-4" strokeWidth={1.6} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-accent)] px-1 text-[10px] font-bold tabular-nums text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-lg">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`rounded px-2 py-0.5 ${
                  filter === 'unread'
                    ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Non lues
              </button>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded px-2 py-0.5 ${
                  filter === 'all'
                    ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Tout
              </button>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-accent-text)] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tout lire
              </button>
            )}
          </div>

          <div className="max-h-72 divide-y divide-[var(--border-hairline)] overflow-y-auto">
            {visible.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--ink-muted)]">
                Aucune notification{filter === 'unread' ? ' non lue' : ''}.
              </div>
            ) : (
              visible.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void openNotification(n)}
                  className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] ${
                    !n.read_at ? 'bg-[var(--brand-accent-soft)]/35' : ''
                  }`}
                >
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      n.read_at ? 'bg-[var(--border-hairline)]' : 'bg-[var(--brand-accent)]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                      {n.title}
                    </div>
                    {n.body && (
                      <div className="mt-0.5 line-clamp-2 text-xs text-[var(--ink-secondary)]">
                        {n.body}
                      </div>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
