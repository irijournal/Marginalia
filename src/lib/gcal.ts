'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, useStatus } from './platform';
import type { Appointment } from './types';

/** Google Calendar is only ever reached through our own server, which keeps the keys. */
export type GEvent = { id: string; title: string; start: number; end: number; allDay?: boolean; /** made by Marginalia, in its own calendar */ mine?: boolean };
export function useGoogle(from: number, to: number) {
  const on = useStatus().calendar === 'ready', [events, set] = useState<GEvent[]>([]), [error, setError] = useState<string>(), [busy, setBusy] = useState(false);
  const load = useCallback(async () => { if (!on) { set([]); return; } setBusy(true); try { const r = await api<{ events: GEvent[] }>(`calendar/events?from=${from}&to=${to}`); set(r.events); setError(undefined); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }, [on, from, to]);
  useEffect(() => { void load(); }, [load]); return { on, events, error, busy, load };
}
/* Every one of these is sent only from a button that says exactly what it will do. */
export const createEvent = (a: Appointment) => api<{ id: string }>('calendar/events', { method: 'POST', json: { approved: true, title: a.title, start: a.start, mins: a.mins } });
export const moveEvent = (a: Appointment) => api<{ id: string }>('calendar/events', { method: 'PATCH', json: { approved: true, id: a.ref, title: a.title, start: a.start, mins: a.mins } });
export const deleteEvent = (id: string) => api<{ ok: true }>('calendar/events', { method: 'DELETE', json: { approved: true, id } });
export const disconnect = () => api<{ ok: true }>('calendar/disconnect', { method: 'POST', json: {} });
