'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatChannelOriginPill } from '@/lib/email/providers';
import type { EmailConnectionPublicRow, WorkspaceRow } from '@/lib/types';

export function resolveEffectiveSenderInfo(params: {
  workspace: WorkspaceRow;
  connections: EmailConnectionPublicRow[];
  selectedConnectionId?: string | null;
  senderNameOverride?: string | null;
  replyToOverride?: string | null;
}) {
  const activeList = params.connections.filter((c) => c.is_active);
  const conn =
    (params.selectedConnectionId
      ? activeList.find((c) => c.id === params.selectedConnectionId)
      : undefined) ??
    activeList.find((c) => c.is_default) ??
    activeList.find((c) => c.channel_type !== 'PLATFORM') ??
    activeList[0] ??
    null;

  const senderName =
    params.senderNameOverride?.trim() ||
    conn?.sender_name?.trim() ||
    params.workspace.sender_name?.trim() ||
    params.workspace.company_name;

  const isCustomConnected =
    Boolean(conn) && conn!.channel_type !== 'PLATFORM' && Boolean(conn!.sender_email);

  const senderEmail = isCustomConnected
    ? conn!.sender_email!
    : 'notifications@mail.avelonn.com';

  const replyToEmail =
    params.replyToOverride?.trim() ||
    conn?.reply_to_email?.trim() ||
    params.workspace.response_notification_email?.trim() ||
    params.workspace.reply_to_email;

  const pill = formatChannelOriginPill(conn?.channel_type, conn?.status);

  return {
    connection: conn,
    senderName,
    senderEmail,
    replyToEmail,
    pill,
  };
}

interface SendTransparencyBannerProps {
  workspace: WorkspaceRow;
  connections: EmailConnectionPublicRow[];
  selectedConnectionId?: string | null;
  onChangeConnectionId?: (connectionId: string | null) => void;
  toEmail: string;
  ccEmails?: string[];
  bccEmails?: string[];
  senderNameOverride?: string | null;
  replyToOverride?: string | null;
  isDemoMode?: boolean;
  compact?: boolean;
}

export function SendTransparencyBanner({
  workspace,
  connections,
  selectedConnectionId,
  onChangeConnectionId,
  toEmail,
  ccEmails = [],
  bccEmails = [],
  senderNameOverride,
  replyToOverride,
  isDemoMode = false,
  compact = false,
}: SendTransparencyBannerProps) {
  const info = resolveEffectiveSenderInfo({
    workspace,
    connections,
    selectedConnectionId,
    senderNameOverride,
    replyToOverride,
  });

  const nonPlatformConns = connections.filter((c) => c.channel_type !== 'PLATFORM' && c.id);

  return (
    <div
      className={`rounded-2xl border border-border-subtle bg-surface-frame/80 ${
        compact ? 'p-3 text-[11px]' : 'p-3.5 text-xs'
      } space-y-1.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-text-muted">De :</span>
          <span className="font-semibold text-text-primary">
            {info.senderName} &lt;{info.senderEmail}&gt;
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              info.pill.isPlatform
                ? 'bg-amber-100 text-amber-900'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {info.pill.isPlatform ? (
              <ShieldAlert className="h-2.5 w-2.5" />
            ) : (
              <CheckCircle2 className="h-2.5 w-2.5" />
            )}
            {info.pill.label}
          </span>
          {info.pill.isPlatform && (
            <Link
              href="/settings#boites-mail"
              className="text-[11px] font-semibold text-avelonn-violet underline hover:text-avelonn-violet-deep"
            >
              Lier ma boîte
            </Link>
          )}
          {isDemoMode && (
            <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
              DÉMO
            </span>
          )}
        </div>

        {onChangeConnectionId && nonPlatformConns.length > 0 && (
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-semibold text-text-muted">
              Changer la boîte d’envoi :
            </label>
            <select
              value={selectedConnectionId ?? info.connection?.id ?? ''}
              onChange={(e) => onChangeConnectionId(e.target.value || null)}
              className="rounded-lg border border-border-subtle bg-white px-2 py-1 text-[11px] font-medium text-text-primary"
            >
              {nonPlatformConns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.sender_email || c.label}
                </option>
              ))}
              <option value="">Boîte par défaut</option>
            </select>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-text-secondary">
        <span>
          <strong className="text-text-muted">À :</strong> {toEmail}
        </span>
        {ccEmails.length > 0 && (
          <span>
            <strong className="text-text-muted">CC :</strong> {ccEmails.join(', ')}
          </span>
        )}
        {bccEmails.length > 0 && (
          <span>
            <strong className="text-text-muted">BCC :</strong> {bccEmails.join(', ')}
          </span>
        )}
        <span>
          <strong className="text-text-muted">Réponses vers :</strong> {info.replyToEmail}
        </span>
      </div>
    </div>
  );
}

interface ExternalSendControlsProps {
  toEmail: string;
  ccEmails?: string[];
  subject: string;
  body: string;
  onMarkExternalSent: () => Promise<void> | void;
  busy?: boolean;
  isDemoMode?: boolean;
}

export function ExternalSendControls({
  toEmail,
  ccEmails = [],
  subject,
  body,
  onMarkExternalSent,
  busy = false,
  isDemoMode = false,
}: ExternalSendControlsProps) {
  const [promptConfirm, setPromptConfirm] = useState(false);
  const [copied, setCopied] = useState(false);

  const ccParam = ccEmails.join(',');
  const mailtoUrl = `mailto:${encodeURIComponent(toEmail)}?${new URLSearchParams({
    ...(ccParam ? { cc: ccParam } : {}),
    subject,
    body,
  }).toString()}`;

  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&${new URLSearchParams({
    to: toEmail,
    ...(ccParam ? { cc: ccParam } : {}),
    su: subject,
    body,
  }).toString()}`;

  const outlookUrl = `https://outlook.office.com/mail/deeplink/compose?${new URLSearchParams({
    to: toEmail,
    subject,
    body,
  }).toString()}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`Objet : ${subject}\n\n${body}`);
      setCopied(true);
      setPromptConfirm(true);
      toast.success('Objet et message copiés dans le presse-papiers\u00A0!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Copie impossible — sélectionnez le texte manuellement.');
    }
  };

  return (
    <div className="space-y-2 rounded-2xl border border-dashed border-border-subtle bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-text-secondary">
          Envoyer depuis ma messagerie externe
        </span>
        {isDemoMode && (
          <span className="text-[10px] font-semibold text-amber-800">
            Simulation Démo
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={mailtoUrl}
          onClick={() => setPromptConfirm(true)}
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-frame px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-surface-hover"
        >
          <Mail className="h-3 w-3" />
          Ouvrir dans mon app mail
        </a>

        <a
          href={gmailUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => setPromptConfirm(true)}
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-frame px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-surface-hover"
        >
          <ExternalLink className="h-3 w-3" />
          Gmail
        </a>

        <a
          href={outlookUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => setPromptConfirm(true)}
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-frame px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-surface-hover"
        >
          <ExternalLink className="h-3 w-3" />
          Outlook Web
        </a>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-frame px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-surface-hover"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
          Copier le message
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void onMarkExternalSent()}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
            promptConfirm
              ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          <Send className="h-3 w-3" />
          Marquer comme envoyé manuellement
        </button>
      </div>

      {promptConfirm && (
        <p className="text-[11px] font-medium text-emerald-800">
          Une fois votre email envoyé depuis votre messagerie, cliquez sur{' '}
          <strong>Marquer comme envoyé manuellement</strong> pour enregistrer l’historique et éviter tout doublon.
        </p>
      )}
    </div>
  );
}
