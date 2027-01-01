import { NextRequest, NextResponse } from 'next/server';
import {
  clearOAuthStateCookie,
  constantTimeEqual,
  getGoogleConfig,
  googleApi,
  readGoogleSession,
  readOAuthStateCookie,
  refreshGoogleAccessToken,
  setGoogleSessionCookie,
  type GoogleSession,
} from '@/lib/server/google-calendar';
import { jsonError } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TokenReply = { access_token?: string; refresh_token?: string; error?: string };
type UserInfo = { email?: string; verified_email?: boolean };
type CalendarReply = { id?: string };

export async function GET(request: NextRequest) {
  const config = getGoogleConfig();
  if (!config) return jsonError('Google Calendar has not been configured on the server.', 503, 'GOOGLE_NOT_CONFIGURED');

  const params = request.nextUrl.searchParams;
  if (params.get('error')) {
    const response = NextResponse.redirect(new URL('/', request.url));
    clearOAuthStateCookie(response);
    return response;
  }

  const code = params.get('code');
  const returnedState = params.get('state');
  const savedState = await readOAuthStateCookie();
  const [expectedState, verifier] = (savedState ?? '').split('.');
  if (!code || !returnedState || !expectedState || !verifier || !constantTimeEqual(returnedState, expectedState)) {
    return jsonError('Google sign-in could not be verified. Please start the connection again.', 400, 'OAUTH_STATE_INVALID');
  }

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
      cache: 'no-store',
    });
    const tokens = await tokenResponse.json() as TokenReply;
    if (!tokenResponse.ok || !tokens.access_token) {
      throw new Error('Google did not complete authorisation. Check the OAuth client and redirect URI.');
    }

    const emailResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
      cache: 'no-store',
    });
    const user = await emailResponse.json() as UserInfo;
    if (!emailResponse.ok || !user.email) throw new Error('Google did not return the account email.');

    const previous = await readGoogleSession();
    const refreshToken = tokens.refresh_token ?? (previous?.email === user.email ? previous.refreshToken : undefined);
    if (!refreshToken) throw new Error('Google did not return a refresh token. Remove Marginalia from your Google account permissions and connect again.');

    let calendarId = previous?.email === user.email ? previous.calendarId : '';
    if (!calendarId) {
      const created = await googleApi<CalendarReply>(tokens.access_token, 'calendars', {
        method: 'POST',
        body: JSON.stringify({
          summary: 'Marginalia reading',
          timeZone: 'UTC',
        }),
      });
      if (!created.id) throw new Error('Google did not return the Marginalia calendar ID.');
      calendarId = created.id;
    }

    const session: GoogleSession = { refreshToken, calendarId, email: user.email };
    const response = NextResponse.redirect(new URL('/', request.url));
    setGoogleSessionCookie(response, session);
    clearOAuthStateCookie(response);
    return response;
  } catch (error) {
    const response = NextResponse.json({
      error: error instanceof Error ? error.message : 'Google Calendar connection failed.',
      code: 'GOOGLE_OAUTH_FAILED',
    }, { status: 502 });
    clearOAuthStateCookie(response);
    return response;
  }
}
