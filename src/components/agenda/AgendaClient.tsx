'use client';

import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Link2, Phone, Plus, Save, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import { CopyButton } from '@/components/ui/CopyButton';
import type { CalendarConnectionPublic } from '@/lib/calendar/google';
import type { BookingRow, BookingSettingsRow, ScheduledCallRow } from '@/lib/types';

interface AgendaClientProps {
  initialCalls: ScheduledCallRow[];
  initialBookings: BookingRow[];
  initialSettings: BookingSettingsRow | null;
  initialCalendarConnection?: CalendarConnectionPublic | null;
  appUrl: string;
  isDemoMode?: boolean;
}

export function AgendaClient({
  initialCalls,
  initialBookings,
  initialSettings,
  initialCalendarConnection = null,
  appUrl,
  isDemoMode = false,
}: AgendaClientProps) {
  const [tab, setTab] = useState<'upcoming' | 'availability'>('upcoming');
  const [calls, setCalls] = useState<ScheduledCallRow[]>(initialCalls);
  const [bookings] = useState<BookingRow[]>(initialBookings);
  const [calendarConn, setCalendarConn] = useState<CalendarConnectionPublic | null>(
    initialCalendarConnection
  );
  const [updatingCalendar, setUpdatingCalendar] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('calendar') === 'connected') {
      toast.success('Google Agenda connecté.');
    } else if (params.get('calendar_error')) {
      toast.error('Impossible de connecter Google Agenda pour le moment.');
    }
  }, []);

  const handleToggleCalendarOption = async (
    field: 'sync_busy' | 'create_events',
    value: boolean
  ) => {
    if (!calendarConn || isDemoMode) return;
    setUpdatingCalendar(true);
    try {
      const res = await fetch('/api/calendar-connections', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      if (!res.ok) {
        toast.error('Mise à jour impossible.');
        return;
      }
      const data = await res.json();
      setCalendarConn(data.connection);
      toast.success('Préférence Google Agenda enregistrée.');
    } finally {
      setUpdatingCalendar(false);
    }
  };

  const handleDisconnectCalendar = async () => {
    if (!calendarConn || isDemoMode) return;
    setUpdatingCalendar(true);
    try {
      const res = await fetch('/api/calendar-connections', { method: 'DELETE' });
      if (!res.ok) {
        toast.error('Déconnexion impossible.');
        return;
      }
      setCalendarConn(null);
      toast.success('Google Agenda déconnecté.');
    } finally {
      setUpdatingCalendar(false);
    }
  };

  // New call form
  const [subject, setSubject] = useState('');
  const [phone, setPhone] = useState('');
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date(Date.now() + 3_600_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [durationMin, setDurationMin] = useState(30);
  const [savingCall, setSavingCall] = useState(false);

  // Booking settings
  const [enabled, setEnabled] = useState(initialSettings?.enabled ?? false);
  const [mode, setMode] = useState<'native' | 'external'>(initialSettings?.mode ?? 'native');
  const [slug, setSlug] = useState(initialSettings?.slug ?? 'mon-entreprise');
  const [externalUrl, setExternalUrl] = useState(initialSettings?.external_url ?? '');
  const [defaultDuration, setDefaultDuration] = useState(initialSettings?.default_duration_min ?? 30);
  const [minNotice, setMinNotice] = useState(initialSettings?.min_notice_hours ?? 24);
  const [savingSettings, setSavingSettings] = useState(false);

  const publicLink = `${appUrl.replace(/\/+$/, '')}/rdv/${slug}`;

  const handleCreateCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    if (isDemoMode) {
      const demoCall: ScheduledCallRow = {
        id: `demo-call-${Date.now()}`,
        workspace_id: 'demo',
        contact_id: null,
        receivable_id: null,
        note_id: null,
        phone: phone || null,
        subject: subject.trim(),
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(new Date(startsAt).getTime() + durationMin * 60_000).toISOString(),
        duration_min: durationMin,
        reminder_offset_min: 15,
        status: 'scheduled',
        outcome: null,
        created_at: new Date().toISOString(),
      };
      setCalls((prev) => [...prev, demoCall]);
      setSubject('');
      setPhone('');
      toast.success('Appel planifié (simulé en Mode Démo).');
      return;
    }

    setSavingCall(true);
    try {
      const res = await fetch('/api/scheduled-calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subject.trim(),
          phone: phone.trim() || null,
          starts_at: new Date(startsAt).toISOString(),
          duration_min: durationMin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error('Impossible de planifier cet appel.');
        return;
      }
      setCalls((prev) => [...prev, data.call]);
      setSubject('');
      setPhone('');
      if (data.overlapWarning) {
        toast.warning('Appel planifié (attention : un autre appel existe sur ce créneau).');
      } else {
        toast.success('Appel planifié.');
      }
    } finally {
      setSavingCall(false);
    }
  };

  const handleMarkCallDone = async (id: string) => {
    setCalls((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'completed' } : c)));
    if (!isDemoMode) {
      await fetch('/api/scheduled-calls', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'completed' }),
      });
    }
    toast.success('Appel marqué effectué.');
  };

  const handleSaveBookingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      toast.info('Paramètres simulés en Mode Démo.');
      return;
    }
    setSavingSettings(true);
    try {
      const res = await fetch('/api/booking-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          mode,
          slug: mode === 'native' ? slug : null,
          external_url: mode === 'external' ? externalUrl : null,
          default_duration_min: defaultDuration,
          min_notice_hours: minNotice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Erreur lors de l’enregistrement.');
        return;
      }
      toast.success('Paramètres de rendez-vous enregistrés.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Agenda</h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Appels planifiés et prise de rendez-vous client.
          </p>
        </div>

        <div className="inline-flex rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('upcoming')}
            className={`rounded-[5px] px-3.5 py-1.5 transition-colors ${
              tab === 'upcoming'
                ? 'bg-[var(--brand-accent)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            À venir
          </button>
          <button
            type="button"
            onClick={() => setTab('availability')}
            className={`rounded-[5px] px-3.5 py-1.5 transition-colors ${
              tab === 'availability'
                ? 'bg-[var(--brand-accent)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Disponibilités &amp; Lien
          </button>
        </div>
      </div>

      {tab === 'upcoming' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateCall}
            className="space-y-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-4"
          >
            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
              <Phone className="h-4 w-4 text-[var(--brand-accent-text)]" />
              Planifier un appel
            </h2>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ex. Relance facture FA-2026-042"
              className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Téléphone (optionnel)"
              className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
              />
              <select
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
              >
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={45}>45 min</option>
                <option value={60}>60 min</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={savingCall}
              className="flex w-full items-center justify-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter à l’agenda
            </button>
          </form>

          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
                <Calendar className="h-4 w-4 text-[var(--brand-accent-text)]" />
                Appels &amp; rendez-vous à venir
              </h2>
              {calls.length === 0 && bookings.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                  Aucun appel ni rendez-vous planifié.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {calls.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                          <span>{c.subject}</span>
                          {c.status === 'completed' && (
                            <span className="rounded bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                              Effectué
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs tabular-nums text-[var(--ink-secondary)]">
                          <Clock className="h-3 w-3" />
                          {new Intl.DateTimeFormat('fr-FR', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }).format(new Date(c.starts_at))}
                          {c.phone ? ` · ${c.phone}` : ''}
                        </div>
                      </div>
                      {c.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => void handleMarkCallDone(c.id)}
                          className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#1F7A54]" />
                          Effectué
                        </button>
                      )}
                    </div>
                  ))}
                  {bookings.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                          <span>RDV : {b.guest_name}</span>
                          <span className="rounded bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                            Confirmé
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs tabular-nums text-[var(--ink-secondary)]">
                          {new Intl.DateTimeFormat('fr-FR', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }).format(new Date(b.starts_at))}{' '}
                          · {b.guest_email}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-2xl space-y-5">
          <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Synchronisation Google Agenda
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Bloque automatiquement vos créneaux occupés sur <code>/rdv/…</code> et ajoute les RDV confirmés à votre agenda.
                </p>
              </div>
              {calendarConn?.status === 'connected' ? (
                <button
                  type="button"
                  disabled={updatingCalendar}
                  onClick={() => void handleDisconnectCalendar()}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Déconnecter
                </button>
              ) : isDemoMode ? (
                <span className="rounded-[6px] border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)]">
                  Disponible sur compte réel
                </span>
              ) : (
                <a
                  href="/api/integrations/google/calendar/start?returnTo=/agenda"
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-accent-hover)]"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Connecter Google Agenda
                </a>
              )}
            </div>

            {calendarConn?.status === 'connected' && (
              <div className="mt-4 space-y-2.5 border-t border-[var(--border-hairline)] pt-4 text-xs">
                <div className="flex items-center gap-2 text-[var(--ink-primary)]">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#1F7A54]" />
                  Connecté à <strong>{calendarConn.account_email}</strong>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    disabled={updatingCalendar}
                    checked={calendarConn.sync_busy}
                    onChange={(e) => void handleToggleCalendarOption('sync_busy', e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-accent)]"
                  />
                  Masquer mes créneaux occupés dans Google Agenda
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    disabled={updatingCalendar}
                    checked={calendarConn.create_events}
                    onChange={(e) => void handleToggleCalendarOption('create_events', e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-accent)]"
                  />
                  Créer automatiquement l’événement dans Google Agenda
                </label>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveBookingSettings}
            className="space-y-5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
          >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Lien public de prise de rendez-vous
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Utilisable via la variable <code>{'{{lien_rdv}}'}</code> dans vos emails de relance.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-accent)]"
              />
              Activer
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('native')}
              className={`rounded-[6px] border p-3 text-left text-xs ${
                mode === 'native'
                  ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
              }`}
            >
              <div className="font-bold text-[var(--ink-primary)]">Page native Avelonn</div>
              <div className="mt-0.5 text-[var(--ink-secondary)]">/rdv/{slug}</div>
            </button>
            <button
              type="button"
              onClick={() => setMode('external')}
              className={`rounded-[6px] border p-3 text-left text-xs ${
                mode === 'external'
                  ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
              }`}
            >
              <div className="font-bold text-[var(--ink-primary)]">Lien externe</div>
              <div className="mt-0.5 text-[var(--ink-secondary)]">Calendly, Cal.com, Google…</div>
            </button>
          </div>

          {mode === 'native' ? (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Slug public (/rdv/…)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    className="flex-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                  />
                  <CopyButton value={publicLink} label="Copier" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Durée (min)
                  </label>
                  <select
                    value={defaultDuration}
                    onChange={(e) => setDefaultDuration(Number(e.target.value))}
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                  >
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Délai min (heures)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={168}
                    value={minNotice}
                    onChange={(e) => setMinNotice(Number(e.target.value))}
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                URL de prise de rendez-vous externe
              </label>
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[var(--ink-muted)]" />
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://cal.com/votre-nom"
                  className="flex-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            Enregistrer les disponibilités
          </button>
        </form>
        </div>
      )}
    </div>
  );
}
