import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';
import { encryptSecret } from '@/lib/security/encryption';
import { verifyScopedCookieValue } from '@/lib/security/reauth';

export async function GET(request: NextRequest) {
  const appUrl = getAppUrl(request).replace(/\/+$/, '');
  const code = request.nextUrl.searchParams.get('code');
  const rawState = request.nextUrl.searchParams.get('state') || '';
  const [signedState, rawReturnTo] = rawState.split('|');
  const returnTo =
    rawReturnTo && rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//')
      ? rawReturnTo
      : '/settings';

  if (!code || !signedState) {
    return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_canceled`);
  }

  const clientId = process.env.MICROSOFT_MAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.MICROSOFT_MAIL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}${returnTo}?email_error=microsoft_validation_pending`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${appUrl}/connexion`);
  }

  const cookieState = request.cookies.get('avelonn_ms_oauth')?.value;
  if (
    !cookieState ||
    cookieState !== signedState ||
    !verifyScopedCookieValue(cookieState, 'microsoft-oauth', user.id)
  ) {
    return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_state_invalid`);
  }

  try {
    const redirectUri = `${appUrl}/api/email-connections/microsoft/callback`;
    const tokenRes = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        scope: 'offline_access User.Read Mail.Send Mail.Read',
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_failed`);
    }

    const tokens = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokens.access_token) {
      return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_failed`);
    }

    const profileRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_failed`);
    }
    const profile = (await profileRes.json()) as {
      mail?: string;
      userPrincipalName?: string;
      displayName?: string;
    };
    const senderEmail = (profile.mail || profile.userPrincipalName || '').trim().toLowerCase();
    if (!senderEmail || !senderEmail.includes('@')) {
      return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_failed`);
    }

    const { data: workspace } = await supabase
      .from('workspaces')
      .select('id, company_name, sender_name')
      .eq('owner_id', user.id)
      .single();
    if (!workspace) {
      return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_failed`);
    }

    const { count: existingCount } = await supabase
      .from('email_connections')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id);

    const { data: existingRow } = await supabase
      .from('email_connections')
      .select('id, oauth_refresh_token_encrypted')
      .eq('workspace_id', workspace.id)
      .eq('channel_type', 'MICROSOFT_OAUTH')
      .eq('sender_email', senderEmail)
      .maybeSingle();

    const payload = {
      workspace_id: workspace.id,
      label: `Outlook · ${senderEmail}`,
      provider: 'MICROSOFT_OAUTH',
      channel_type: 'MICROSOFT_OAUTH',
      sender_email: senderEmail,
      sender_name: profile.displayName?.trim() || workspace.sender_name || workspace.company_name,
      reply_to_email: senderEmail,
      is_default: (existingCount ?? 0) === 0,
      status: 'CONNECTED',
      oauth_access_token_encrypted: encryptSecret(tokens.access_token),
      oauth_refresh_token_encrypted: tokens.refresh_token
        ? encryptSecret(tokens.refresh_token)
        : existingRow?.oauth_refresh_token_encrypted ?? null,
      oauth_expires_at: new Date(Date.now() + (tokens.expires_in ?? 3500) * 1000).toISOString(),
      imap_sync_enabled: true,
      is_active: true,
      last_tested_at: new Date().toISOString(),
      last_error: null,
    };

    if (existingRow) {
      await supabase
        .from('email_connections')
        .update(payload)
        .eq('id', existingRow.id)
        .eq('workspace_id', workspace.id);
    } else {
      await supabase.from('email_connections').insert(payload);
    }

    const res = NextResponse.redirect(`${appUrl}${returnTo}?email_connected=microsoft`);
    res.cookies.delete('avelonn_ms_oauth');
    return res;
  } catch {
    return NextResponse.redirect(`${appUrl}${returnTo}?email_error=oauth_failed`);
  }
}
