import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const GOOGLE_SESSION_COOKIE = 'marginalia_google_calendar';
export const GOOGLE_STATE_COOKIE = 'marginalia_google_oauth_state';

export type GoogleSession = {
  refreshToken: string;
  calendarId: string;
  email: string;
};

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  encryptionKey: Buffer;
};

export class GoogleCalendarError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = 'GoogleCalendarError';
  }
}

export function getGoogleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  const rawKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  if (!clientId || !clientSecret || !redirectUri || !rawKey) return null;

  let encryptionKey: Buffer;
  try {
    encryptionKey = Buffer.from(rawKey, 'base64url');
  } catch {
    return null;
  }
  if (encryptionKey.length !== 32) return null;
  return { clientId, clientSecret, redirectUri, encryptionKey };
}

function encrypt(value: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}

function decrypt(value: string, key: Buffer): string {
  const [ivText, tagText, ciphertextText] = value.split('.');
  if (!ivText || !tagText || !ciphertextText) throw new Error('Invalid encrypted session.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export async function readGoogleSession(): Promise<GoogleSession | null> {
  const config = getGoogleConfig();
  if (!config) return null;
  try {
    const jar = await cookies();
    const value = jar.get(GOOGLE_SESSION_COOKIE)?.value;
    if (!value) return null;
    const parsed = JSON.parse(decrypt(value, config.encryptionKey)) as Partial<GoogleSession>;
    if (typeof parsed.refreshToken !== 'string' || typeof parsed.calendarId !== 'string' || typeof parsed.email !== 'string') return null;
    return parsed as GoogleSession;
  } catch {
    return null;
  }
}

export function setGoogleSessionCookie(response: Response & { cookies: { set: (...args: any[]) => void } }, session: GoogleSession) {
  const config = getGoogleConfig();
  if (!config) throw new Error('Google Calendar server configuration is incomplete.');
  response.cookies.set(GOOGLE_SESSION_COOKIE, encrypt(JSON.stringify(session), config.encryptionKey), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  });
}

export function clearGoogleSessionCookie(response: Response & { cookies: { set: (...args: any[]) => void } }) {
  response.cookies.set(GOOGLE_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function setOAuthStateCookie(response: Response & { cookies: { set: (...args: any[]) => void } }, value: string) {
  response.cookies.set(GOOGLE_STATE_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 10 * 60,
  });
}

export async function readOAuthStateCookie(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(GOOGLE_STATE_COOKIE)?.value ?? null;
}

export function clearOAuthStateCookie(response: Response & { cookies: { set: (...args: any[]) => void } }) {
  response.cookies.set(GOOGLE_STATE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<string> {
  const config = getGoogleConfig();
  if (!config) throw new GoogleCalendarError('Google Calendar is not configured.', 503);
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
  });
  const result = await response.json().catch(() => null) as { access_token?: string; error?: string } | null;
  if (!response.ok || !result?.access_token) {
    throw new GoogleCalendarError('Google Calendar authorisation expired or was revoked. Please reconnect it.', 401);
  }
  return result.access_token;
}

export async function googleApi<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('authorization', `Bearer ${accessToken}`);
  if (init?.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const response = await fetch(`https://www.googleapis.com/calendar/v3/${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });
  const body = await response.json().catch(() => null) as (T & { error?: { message?: string } }) | null;
  if (!response.ok) {
    const message = response.status === 401
      ? 'Google Calendar authorisation expired. Please reconnect it.'
      : body?.error?.message ?? 'Google Calendar could not complete that request.';
    throw new GoogleCalendarError(message, response.status === 401 ? 401 : 502);
  }
  return body as T;
}
