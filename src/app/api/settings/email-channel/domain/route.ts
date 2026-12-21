import dns from 'node:dns/promises';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { hasRecentReauthCookie } from '@/lib/security/reauth';
import type { DnsRecordSpec } from '@/lib/types';

const domainSchema = z.object({
  connectionId: z.string().uuid().optional().nullable(),
  senderEmail: z.string().trim().email(),
  action: z.enum(['GENERATE', 'VERIFY']).default('VERIFY'),
});

function buildDnsRecords(domain: string): DnsRecordSpec[] {
  return [
    {
      type: 'TXT',
      host: domain,
      value: 'v=spf1 include:_spf.resend.com ~all',
      purpose: 'SPF',
      verified: false,
    },
    {
      type: 'CNAME',
      host: `avelonn._domainkey.${domain}`,
      value: 'dkim.mail.avelonn.com',
      purpose: 'DKIM',
      verified: false,
    },
    {
      type: 'TXT',
      host: `_dmarc.${domain}`,
      value: `v=DMARC1; p=none; rua=mailto:postmaster@${domain}`,
      purpose: 'DMARC',
      verified: false,
    },
  ];
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const reauthed = await hasRecentReauthCookie(user.id);
  if (!reauthed) {
    return NextResponse.json({ error: 'REAUTH_REQUIRED' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = domainSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Saisissez une adresse email professionnelle valide.' },
      { status: 400 }
    );
  }

  const senderEmail = parsed.data.senderEmail.toLowerCase();
  const domain = senderEmail.split('@')[1]?.trim();
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    return NextResponse.json({ error: 'INVALID_DOMAIN', message: 'Domaine invalide.' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const records = buildDnsRecords(domain);
  let domainStatus: 'PENDING' | 'VERIFIED' | 'ERROR' = 'PENDING';

  if (parsed.data.action === 'VERIFY') {
    try {
      const spfTxt = await dns.resolveTxt(domain).catch(() => [] as string[][]);
      const spfOk = spfTxt.some((chunks) =>
        chunks.join('').toLowerCase().includes('v=spf1')
      );
      records[0].verified = spfOk;

      const dmarcTxt = await dns.resolveTxt(`_dmarc.${domain}`).catch(() => [] as string[][]);
      const dmarcOk = dmarcTxt.some((chunks) =>
        chunks.join('').toLowerCase().includes('v=dmarc1')
      );
      records[2].verified = dmarcOk;

      const dkimCname = await dns.resolveCname(`avelonn._domainkey.${domain}`).catch(() => [] as string[]);
      const dkimTxt = await dns.resolveTxt(`avelonn._domainkey.${domain}`).catch(() => [] as string[][]);
      const dkimOk =
        dkimCname.some((c) => c.toLowerCase().includes('avelonn')) ||
        dkimTxt.some((chunks) => chunks.join('').toLowerCase().includes('v=dkim1'));
      records[1].verified = dkimOk;

      domainStatus = spfOk && dmarcOk && dkimOk ? 'VERIFIED' : 'PENDING';
    } catch {
      domainStatus = 'PENDING';
    }
  }

  const { count: existingCount } = await supabase
    .from('email_connections')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', workspace.id);

  let targetId = parsed.data.connectionId ?? null;
  if (!targetId) {
    const { data: existingDomain } = await supabase
      .from('email_connections')
      .select('id')
      .eq('workspace_id', workspace.id)
      .eq('channel_type', 'CUSTOM_DOMAIN')
      .maybeSingle();
    targetId = existingDomain?.id ?? null;
  }

  const payload = {
    workspace_id: workspace.id,
    label: `Domaine ${domain}`,
    provider: 'CUSTOM_DOMAIN',
    channel_type: 'CUSTOM_DOMAIN',
    sender_email: senderEmail,
    sender_name: workspace.sender_name || workspace.company_name,
    reply_to_email: workspace.reply_to_email,
    is_default: (existingCount ?? 0) === 0,
    status: domainStatus === 'VERIFIED' ? 'CONNECTED' : 'TEST_REQUIRED',
    custom_domain: domain,
    domain_status: domainStatus,
    dns_records_json: records,
    is_active: true,
    last_error: null,
  };

  const { data: saved, error } = targetId
    ? await supabase
        .from('email_connections')
        .update(payload)
        .eq('id', targetId)
        .eq('workspace_id', workspace.id)
        .select('*')
        .single()
    : await supabase.from('email_connections').insert(payload).select('*').single();

  if (error || !saved) {
    console.error('[email-channel/domain] upsert failed:', error?.message);
    return NextResponse.json({ error: 'SAVE_FAILED', message: 'Impossible de sauvegarder le domaine.' }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    connectionId: saved.id,
    domain,
    domainStatus,
    dnsRecords: records,
  });
}
