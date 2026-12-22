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
      className={`space-y-1.5 rounded-[6px] border border-[#E4E2DC] bg-[#F7F6F2] ${
        compact ? 'p-2.5 text-[11px]' : 'p-3.5 text-xs'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-[#7B8794]">De :</span>
          <span className="font-semibold text-[#0B1320]">
            {info.senderName} &lt;{info.senderEmail}&gt;
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-[10px] font-semibold ${
              info.pill.isPlatform
                ? 'bg-[#FDF6E9] text-[#8A5300]'
                : 'border border-[#E4E2DC] bg-[#ECF6F1] text-[#1F5E42]'
            }`}
          >
            {info.pill.isPlatform ? (
              <ShieldAlert className="h-3 w-3 text-[#D97706]" strokeWidth={1.5} />
            ) : (
              <CheckCircle2 className="h-3 w-3 text-[#1F7A54]" strokeWidth={1.5} />
            )}
            {info.pill.label}
          </span>
          {info.pill.isPlatform && (
            <Link
              href="/settings#boites-mail"
              className="text-[11px] font-semibold text-[#1E4D7B] underline hover:text-[#0B1320]"
            >
              Lier ma boîte
            </Link>
          )}
          {isDemoMode && (
            <span className="rounded-[4px] border border-[#D97706]/30 bg-[#FDF6E9] px-1.5 py-0.5 text-[10px] font-bold text-[#8A5300]">
              DÉMO
            </span>
          )}
        </div>

        {onChangeConnectionId && nonPlatformConns.length > 0 && (
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-semibold text-[#7B8794]">
              Boîte d’envoi :
            </label>
            <select
              value={selectedConnectionId ?? info.connection?.id ?? ''}
              onChange={(e) => onChangeConnectionId(e.target.value || null)}
              className="rounded-[5px] border border-[#E4E2DC] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#0B1320]"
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#526071]">
        <span>
          <strong className="font-semibold text-[#7B8794]">À :</strong> {toEmail}
        </span>
        {ccEmails.length > 0 && (
          <span>
            <strong className="font-semibold text-[#7B8794]">CC :</strong> {ccEmails.join(', ')}
          </span>
        )}
        {bccEmails.length > 0 && (
          <span>
            <strong className="font-semibold text-[#7B8794]">BCC :</strong> {bccEmails.join(', ')}
          </span>
        )}
        <span>
          <strong className="font-semibold text-[#7B8794]">Réponses vers :</strong> {info.replyToEmail}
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
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked silently
    }
  };

  return (
    <div className="space-y-2 rounded-[6px] border border-dashed border-[#E4E2DC] bg-[#FFFFFF] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#526071]">
          Envoyer depuis ma messagerie externe
        </span>
        {isDemoMode && (
          <span className="text-[10px] font-semibold text-[#8A5300]">
            Simulation Démo
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={mailtoUrl}
          onClick={() => setPromptConfirm(true)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E4E2DC] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-medium text-[#0B1320] hover:bg-[#F1F0EC]"
        >
          <Mail className="h-3.5 w-3.5 text-[#526071]" strokeWidth={1.5} />
          Ouvrir dans mon app mail
        </a>

        <a
          href={gmailUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => setPromptConfirm(true)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E4E2DC] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-medium text-[#0B1320] hover:bg-[#F1F0EC]"
        >
          <ExternalLink className="h-3.5 w-3.5 text-[#526071]" strokeWidth={1.5} />
          Gmail
        </a>

        <a
          href={outlookUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => setPromptConfirm(true)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#E4E2DC] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-medium text-[#0B1320] hover:bg-[#F1F0EC]"
        >
          <ExternalLink className="h-3.5 w-3.5 text-[#526071]" strokeWidth={1.5} />
          Outlook Web
        </a>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className={`inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-150 ${
            copied
              ? 'border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42]'
              : 'border-[#E4E2DC] bg-[#FFFFFF] text-[#0B1320] hover:bg-[#F1F0EC]'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#1F7A54]" strokeWidth={1.75} />
              <span>Copié</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#526071]" strokeWidth={1.5} />
              <span>Copier le message</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void onMarkExternalSent()}
          className={`inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
            promptConfirm
              ? 'border-[#1F7A54] bg-[#1F7A54] text-[#FFFFFF] hover:bg-[#1F5E42]'
              : 'border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42] hover:bg-[#ECF6F1]/70'
          }`}
        >
          <Send className="h-3 w-3" strokeWidth={1.5} />
          Marquer comme envoyé manuellement
        </button>
      </div>

      {promptConfirm && (
        <p className="text-[11px] font-medium text-[#1F5E42]">
          Une fois envoyé depuis votre messagerie, cliquez sur{' '}
          <strong>Marquer comme envoyé manuellement</strong> pour enregistrer l’historique.
        </p>
      )}
    </div>
  );
}
