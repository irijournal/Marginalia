import { NextRequest, NextResponse } from 'next/server';
import {
  googleApi,
  GoogleCalendarError,
  readGoogleSession,
  refreshGoogleAccessToken,
} from '@/lib/server/google-calendar';
import { finiteNumber, isRecord, jsonError, noStore } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type GoogleEvent = {
  id?: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};
type EventsReply = { items?: GoogleEvent[] };
type EventReply = { id?: string };

function eventTime(value?: { dateTime?: string; date?: string }): number | null {
  if (value?.dateTime) {
    const parsed = Date.parse(value.dateTime);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (value?.date) {
    const parsed = Date.parse(`${value.date}T00:00:00Z`);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

async function listEvents(accessToken: string, calendarId: string, from: number, to: number, mine: boolean) {
  const query = new URLSearchParams({
    timeMin: new Date(from).toISOString(),
    timeMax: new Date(to).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '2500',
  });
  const result = await googleApi<EventsReply>(accessToken, `calendars/${encodeURIComponent(calendarId)}/events?${query}`);
  return (result.items ?? []).flatMap((event) => {
    const start = eventTime(event.start);
    const end = eventTime(event.end);
    if (!event.id || start === null || end === null) return [];
    return [{
      id: event.id,
      title: event.summary || '(Untitled event)',
      start,
      end,
      ...(event.start?.date ? { allDay: true } : {}),
      ...(mine ? { mine: true } : {}),
    }];
  });
}

function apiFailure(error: unknown) {
  if (error instanceof GoogleCalendarError) return jsonError(error.message, error.status, 'GOOGLE_CALENDAR_ERROR');
  return jsonError('Google Calendar request failed. Please try again.', 502, 'GOOGLE_CALENDAR_ERROR');
}

async function authorised() {
  const session = await readGoogleSession();
  if (!session) return null;
  const accessToken = await refreshGoogleAccessToken(session.refreshToken);
  return { session, accessToken };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorised();
    if (!auth) return jsonError('Connect Google Calendar first.', 401, 'GOOGLE_NOT_CONNECTED');
    const fromRaw = request.nextUrl.searchParams.get('from');
    const toRaw = request.nextUrl.searchParams.get('to');
    const from = fromRaw === null ? NaN : Number(fromRaw);
    const to = toRaw === null ? NaN : Number(toRaw);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 370 * 24 * 60 * 60 * 1000) {
      return jsonError('Choose a valid calendar date range of no more than 370 days.', 400, 'INVALID_DATE_RANGE');
    }
    const [primary, own] = await Promise.all([
      listEvents(auth.accessToken, 'primary', from, to, false),
      listEvents(auth.accessToken, auth.session.calendarId, from, to, true),
    ]);
    return NextResponse.json({ events: [...primary, ...own].sort((a, b) => a.start - b.start) }, { headers: noStore });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorised();
    if (!auth) return jsonError('Connect Google Calendar first.', 401, 'GOOGLE_NOT_CONNECTED');
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || body.approved !== true || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200 || !finiteNumber(body.start) || !finiteNumber(body.mins) || body.mins < 5 || body.mins > 1440) {
      return jsonError('The event details are incomplete or invalid.', 400, 'INVALID_EVENT');
    }
    const result = await googleApi<EventReply>(auth.accessToken, `calendars/${encodeURIComponent(auth.session.calendarId)}/events`, {
      method: 'POST',
      body: JSON.stringify({
        summary: body.title.trim(),
        start: { dateTime: new Date(body.start).toISOString() },
        end: { dateTime: new Date(body.start + body.mins * 60_000).toISOString() },
      }),
    });
    if (!result.id) throw new Error('Google did not return an event ID.');
    return NextResponse.json({ id: result.id }, { headers: noStore });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await authorised();
    if (!auth) return jsonError('Connect Google Calendar first.', 401, 'GOOGLE_NOT_CONNECTED');
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || body.approved !== true || typeof body.id !== 'string' || !body.id || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200 || !finiteNumber(body.start) || !finiteNumber(body.mins) || body.mins < 5 || body.mins > 1440) {
      return jsonError('The event details are incomplete or invalid.', 400, 'INVALID_EVENT');
    }
    const result = await googleApi<EventReply>(auth.accessToken, `calendars/${encodeURIComponent(auth.session.calendarId)}/events/${encodeURIComponent(body.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        summary: body.title.trim(),
        start: { dateTime: new Date(body.start).toISOString() },
        end: { dateTime: new Date(body.start + body.mins * 60_000).toISOString() },
      }),
    });
    return NextResponse.json({ id: result?.id ?? body.id }, { headers: noStore });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authorised();
    if (!auth) return jsonError('Connect Google Calendar first.', 401, 'GOOGLE_NOT_CONNECTED');
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || body.approved !== true || typeof body.id !== 'string' || !body.id) {
      return jsonError('Choose a valid Marginalia calendar event to delete.', 400, 'INVALID_EVENT');
    }
    await googleApi<unknown>(auth.accessToken, `calendars/${encodeURIComponent(auth.session.calendarId)}/events/${encodeURIComponent(body.id)}`, { method: 'DELETE' });
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return apiFailure(error);
  }
}
