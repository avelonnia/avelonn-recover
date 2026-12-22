'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { BrandLockup } from '@/components/ui/BrandLogo';

interface Slot {
  starts_at: string;
  ends_at: string;
}

export function PublicBookingClient({ slug }: { slug: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [timezone, setTimezone] = useState('Europe/Paris');
  const [durationMin, setDurationMin] = useState(30);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [reason, setReason] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<{ message: string; starts_at: string } | null>(null);

  useEffect(() => {
    fetch(`/api/public/booking/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          setError('Cette page de prise de rendez-vous est indisponible.');
          return;
        }
        if (data.mode === 'external' && data.externalUrl) {
          window.location.href = data.externalUrl;
          return;
        }
        setCompanyName(data.companyName || 'Entreprise');
        setTimezone(data.timezone || 'Europe/Paris');
        setDurationMin(data.durationMin || 30);
        setSlots(data.slots || []);
      })
      .catch(() => setError('Impossible de charger les disponibilités.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/booking/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest_name: guestName,
          guest_email: guestEmail,
          guest_phone: guestPhone || null,
          reason: reason || null,
          starts_at: selectedSlot.starts_at,
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Impossible de réserver ce créneau.');
        return;
      }
      setConfirmed({
        message: data.confirmationMessage,
        starts_at: selectedSlot.starts_at,
      });
    } catch {
      setError('Erreur réseau lors de la réservation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-accent)]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLockup className="h-8 w-auto" />
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)]">
            <Clock className="h-3.5 w-3.5" />
            {durationMin}&nbsp;min · {timezone}
          </span>
        </div>

        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          {confirmed ? (
            <div className="space-y-3 text-center py-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold text-[var(--ink-primary)]">Rendez-vous confirmé</h1>
              <p className="text-sm text-[var(--ink-secondary)]">{confirmed.message}</p>
              <div className="inline-block rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
                {new Intl.DateTimeFormat('fr-FR', {
                  dateStyle: 'full',
                  timeStyle: 'short',
                }).format(new Date(confirmed.starts_at))}
              </div>
            </div>
          ) : error && slots.length === 0 ? (
            <p className="text-center text-sm text-[#9B2C2C]">{error}</p>
          ) : (
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-text)]">
                  <CalendarClock className="h-4 w-4" />
                  Prendre rendez-vous
                </div>
                <h1 className="mt-1 text-2xl font-bold text-[var(--ink-primary)]">{companyName}</h1>
              </div>

              <div>
                <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                  1. Choisissez un créneau
                </h2>
                {slots.length === 0 ? (
                  <p className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--ink-muted)]">
                    Aucun créneau disponible sur les 14 prochains jours.
                  </p>
                ) : (
                  <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                    {slots.map((s) => {
                      const active = selectedSlot?.starts_at === s.starts_at;
                      return (
                        <button
                          key={s.starts_at}
                          type="button"
                          onClick={() => setSelectedSlot(s)}
                          className={`rounded-[6px] border px-3 py-2 text-left text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)] text-white'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div>
                            {new Intl.DateTimeFormat('fr-FR', {
                              weekday: 'short',
                              day: '2-digit',
                              month: 'short',
                            }).format(new Date(s.starts_at))}
                          </div>
                          <div className={active ? 'text-white/90' : 'text-[var(--ink-secondary)]'}>
                            {new Intl.DateTimeFormat('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(s.starts_at))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedSlot && (
                <form onSubmit={handleSubmit} className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                    2. Vos coordonnées
                  </h2>
                  <input
                    type="text"
                    name="website"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    className="hidden"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Nom complet"
                      className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                    />
                    <input
                      type="email"
                      required
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="Email professionnel"
                      className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Téléphone (optionnel)"
                      className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                    />
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Objet du rendez-vous (optionnel)"
                      className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                  {error && <p className="text-xs font-medium text-[#9B2C2C]">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Confirmer le rendez-vous
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
