import { NextRequest, NextResponse } from 'next/server';
import {
  clearGoogleSessionCookie,
  readGoogleSession,
} from '@/lib/server/google-calendar';
import { jsonError, noStore } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_request: NextRequest) {
  const session = await readGoogleSession();
  if (session) {
    try {
      await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: session.refreshToken }),
        cache: 'no-store',
      });
    } catch {
      // The local credential is still cleared even if Google's revocation endpoint is unavailable.
    }
  }
  const response = NextResponse.json({ ok: true }, { headers: noStore });
  clearGoogleSessionCookie(response);
  return response;
}
