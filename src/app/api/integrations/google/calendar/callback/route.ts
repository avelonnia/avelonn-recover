import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';
import { decryptSecret, encryptSecret } from '@/lib/security/encryption';
import { verifyScopedCookieValue } from '@/lib/security/reauth';
import { getGoogleCalendarOAuthConfig } from '@/lib/calendar/google';

export async function GET(request: NextRequest) {
  const appUrl = getAppUrl(request).replace(/\/+$/, '');
  const code = request.nextUrl.searchParams.get('code');
  const rawState = request.nextUrl.searchParams.get('state') || '';
  const [signedState, rawReturnTo] = rawState.split('|');
  const returnTo =
    rawReturnTo && rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//')
      ? rawReturnTo
      : '/agenda';

  if (!code || !signedState) {
    return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_canceled`);
  }

  const { clientId, clientSecret } = getGoogleCalendarOAuthConfig();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=not_configured`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${appUrl}/connexion`);
  }

  const cookieState = request.cookies.get('avelonn_gcal_oauth')?.value;
  if (
    !cookieState ||
    cookieState !== signedState ||
    !verifyScopedCookieValue(cookieState, 'gcal-oauth', user.id)
  ) {
    return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_state_invalid`);
  }

  try {
    const redirectUri = `${appUrl}/api/integrations/google/calendar/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_failed`);
    }

    const tokens = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokens.access_token) {
      return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_failed`);
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_failed`);
    }
    const profile = (await profileRes.json()) as { email?: string };
    const accountEmail = profile.email?.trim().toLowerCase();
    if (!accountEmail) {
      return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_failed`);
    }

    const { data: workspace } = await supabase
      .from('workspaces')
      .select('id')
      .eq('owner_id', user.id)
      .single();
    if (!workspace) {
      return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_failed`);
    }

    const { data: existing } = await supabase
      .from('calendar_connections')
      .select('id, encrypted_credentials')
      .eq('workspace_id', workspace.id)
      .eq('provider', 'google')
      .maybeSingle();

    let previousRefreshToken: string | null = null;
    if (existing?.encrypted_credentials) {
      try {
        const parsed = JSON.parse(decryptSecret(existing.encrypted_credentials)) as {
          refresh_token?: string;
        };
        previousRefreshToken = parsed.refresh_token ?? null;
      } catch {
        previousRefreshToken = null;
      }
    }

    const encryptedCredentials = encryptSecret(
      JSON.stringify({
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token ?? previousRefreshToken,
        expires_at: new Date(Date.now() + (tokens.expires_in ?? 3500) * 1000).toISOString(),
      })
    );

    if (existing) {
      await supabase
        .from('calendar_connections')
        .update({
          account_email: accountEmail,
          status: 'connected',
          encrypted_credentials: encryptedCredentials,
          last_synced_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
    } else {
      await supabase.from('calendar_connections').insert({
        workspace_id: workspace.id,
        provider: 'google',
        account_email: accountEmail,
        status: 'connected',
        encrypted_credentials: encryptedCredentials,
        sync_busy: true,
        create_events: true,
        last_synced_at: new Date().toISOString(),
      });
    }

    const res = NextResponse.redirect(`${appUrl}${returnTo}?calendar=connected`);
    res.cookies.delete('avelonn_gcal_oauth');
    return res;
  } catch (err) {
    console.error('[calendar/google/callback] error:', err);
    return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=oauth_failed`);
  }
}
