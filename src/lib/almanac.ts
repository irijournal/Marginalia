import { all, get, getPrefs } from './store';
import type { Appointment, Book, Id } from './types';

export const DAY = 864e5;
export const dayOf = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export const dayName = (t: number) => { const n = Math.round((dayOf(t) - dayOf(Date.now())) / DAY), d = new Date(t); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', ...(Math.abs(n) > 6 && { day: 'numeric', month: 'long' }) }); };
export const longDay = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/* ---------- the moon ---------- */
const R = Math.PI / 180;
/** When a principal phase really falls, after Meeus, good to a few minutes. k counts lunations from January 2000; .25 is the first quarter, .5 full, .75 the last quarter. */
export function phaseTime(k: number): number {
  const T = k / 1236.85, q = Math.round((k - Math.floor(k)) * 4) % 4, E = 1 - 0.002516 * T - 0.0000074 * T * T, sin = (d: number) => Math.sin(d * R), cos = (d: number) => Math.cos(d * R);
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T, m = 201.5643 + 385.81693528 * k + 0.0107582 * T * T, F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T, O = 124.7746 - 1.56375588 * k + 0.0020672 * T * T;
  let j = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T;
  if (q === 0 || q === 2) { const c = q ? [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209] : [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208]; j += c[0] * sin(m) + c[1] * E * sin(M) + c[2] * sin(2 * m) + c[3] * sin(2 * F) + c[4] * E * sin(m - M) + c[5] * E * sin(m + M) + c[6] * E * E * sin(2 * M) - 0.00111 * sin(m - 2 * F) - 0.00057 * sin(m + 2 * F) + 0.00056 * E * sin(2 * m + M) - 0.00042 * sin(3 * m) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F) - 0.00024 * E * sin(2 * m - M) - 0.00017 * sin(O); }
  else { const w = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(m) - 0.00002 * cos(m - M) + 0.00002 * cos(m + M) + 0.00002 * cos(2 * F); j += -0.62801 * sin(m) + 0.17172 * E * sin(M) - 0.01183 * E * sin(m + M) + 0.00862 * sin(2 * m) + 0.00804 * sin(2 * F) + 0.00454 * E * sin(m - M) + 0.00204 * E * E * sin(2 * M) - 0.0018 * sin(m - 2 * F) - 0.0007 * sin(m + 2 * F) - 0.0004 * sin(3 * m) - 0.00034 * E * sin(2 * m - M) + 0.00032 * E * sin(M + 2 * F) + 0.00032 * E * sin(M - 2 * F) - 0.00028 * E * E * sin(m + 2 * M) + 0.00027 * E * sin(2 * m + M) + (q === 1 ? w : -w); }
  return (j - 2440587.5) * DAY - 70e3;
}
const known = new Map<number, number>(), phase = (n: number) => { let t = known.get(n); if (t === undefined) { t = phaseTime(n / 4); known.set(n, t); } return t; };
const before = (t: number) => { let n = Math.floor(((t - Date.UTC(2000, 0, 6, 18, 14)) / DAY / 29.530588861) * 4) - 1; while (phase(n + 1) <= t) n++; return n; };
/** How far round the moon is: 0 new, .25 first quarter, .5 full, .75 last quarter. */
export function moonAge(t: number): number { const n = before(t), a = phase(n), z = phase(n + 1), k = (n + (t - a) / (z - a)) / 4; return k - Math.floor(k); }
export const moonLit = (age: number) => (1 - Math.cos(age * 2 * Math.PI)) / 2;
export const PHASES = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
/** The principal phase that falls on this day, if one does. */
export function phaseOn(day: number): number | undefined { const n = before(day) + 1; return phase(n) < addDays(day, 1) ? ((n % 4) + 4) % 4 : undefined; }
export const nextPhase = (t: number, q: number) => { let n = before(t) + 1; while (((n % 4) + 4) % 4 !== q) n++; return phase(n); };
export const moonWord = (t: number) => { const on = phaseOn(dayOf(t)); if (on !== undefined) return PHASES[on]; const a = moonAge(t); return a < 0.25 ? 'Waxing crescent' : a < 0.5 ? 'Waxing gibbous' : a < 0.75 ? 'Waning gibbous' : 'Waning crescent'; };

/* ---------- finding time ---------- */
export type Busy = { start: number; end: number };
/** The times of day you already read at, most used first. Until there are a few sittings to go by, ordinary quiet hours. */
export function usualTimes(): { times: number[]; known: boolean } {
  const ss = all('sessions'), own = ss.filter((s) => !s.demo), from = own.length >= 3 ? own : ss, slots = new Float64Array(48); if (from.length < 3) return { times: [21 * 60, 8 * 60, 17 * 60 + 30], known: false };
  for (const s of from) { const d = new Date(s.start), i = Math.floor((d.getHours() * 60 + d.getMinutes()) / 30), w = Math.min(s.secs, 3600) * (Date.now() - s.start < 30 * DAY ? 2 : 1); slots[i] += w; slots[(i + 1) % 48] += w * 0.35; slots[(i + 47) % 48] += w * 0.35; }
  const out: number[] = []; for (const i of [...slots.keys()].sort((a, b) => slots[b] - slots[a])) { if (slots[i] <= 0 || out.length > 3) break; if (out.every((x) => Math.abs(x / 30 - i) >= 4)) out.push(i * 30); }
  return { times: out, known: own.length >= 3 };
}
export const busyFrom = (list: Appointment[], events: { start: number; end: number; allDay?: boolean }[] = [], skip?: Id): Busy[] => [...list.filter((a) => a.kind === 'session' && !a.done && a.id !== skip).map((a) => ({ start: a.start, end: a.start + a.mins * 60e3 })), ...events.filter((e) => !e.allDay)];
const fits = (t: number, mins: number, busy: Busy[]) => busy.every((b) => t + mins * 60e3 + 5 * 60e3 <= b.start || t >= b.end + 5 * 60e3);
/** A few free moments, near the hours you usually read. */
export function freeTimes(mins: number, busy: Busy[], o: { from?: number; n?: number; soon?: boolean } = {}): number[] {
  const now = Date.now(), from = Math.max(o.from ?? now, now), n = o.n ?? 4, out: number[] = [], { times } = usualTimes(), add = (t: number) => { if (out.length < n && t >= now + 4 * 60e3 && t >= from && fits(t, mins, busy) && out.every((x) => Math.abs(x - t) >= 45 * 60e3)) { out.push(t); return true; } return false; };
  if (o.soon !== false && dayOf(from) === dayOf(now)) { const s = Math.ceil((now + 8 * 60e3) / 3e5) * 3e5, h = new Date(s).getHours(); if (h >= 6) add(s); }
  for (let d = 0; d < 14 && out.length < n; d++) { const day = addDays(dayOf(from), d); for (const m of [...times].sort((a, b) => a - b)) for (const by of [0, 30, -30, 60]) { const x = new Date(day); x.setMinutes(m + by); if (add(x.getTime())) break; } }
  return out.sort((a, b) => a - b);
}

/* ---------- deadlines ---------- */
/** Words a minute, from your own sittings with this book, then with any book, then an ordinary guess. */
export function pace(book?: Id): { wpm: number; own: boolean } {
  const of = (l: { secs: number; words: number }[]) => { const ok = l.filter((s) => s.words > 80 && s.secs > 90), secs = ok.reduce((n, s) => n + s.secs, 0); return secs > 600 ? Math.max(60, Math.min(480, (ok.reduce((n, s) => n + s.words, 0) / secs) * 60)) : 0; }, ss = all('sessions').filter((s) => s.mode === 'read' && !s.demo), w = (book && of(ss.filter((s) => s.book === book))) || of(ss); return w ? { wpm: w, own: true } : { wpm: 210, own: false };
}
export const minutesLeft = (b: Book) => { const words = b.words || (b.pages ?? 0) * 320; return words ? (words * (1 - Math.min(1, b.progress))) / pace(b.id).wpm : 0; };
export type Plan = { left: number; days: number; per: number; len: number; count: number; own: boolean };
export function planFor(book: Book, by: number): Plan | null {
  const left = Math.round(minutesLeft(book)); if (!left) return null; const days = Math.max(1, Math.round((dayOf(by) - dayOf(Date.now())) / DAY) + (new Date().getHours() < 20 ? 1 : 0)), per = Math.ceil(left / days), len = Math.max(10, Math.min(60, Math.ceil(per / 5) * 5)); return { left, days, per, len, count: Math.min(days, Math.ceil(left / len), 21), own: pace(book.id).own };
}
/** Sittings spread evenly up to a date. Only a proposal: nothing is kept until you say so. */
export function spread(count: number, mins: number, by: number, busy: Busy[]): number[] {
  const out: number[] = [], days = Math.max(1, Math.round((dayOf(by) - dayOf(Date.now())) / DAY) + 1), taken = [...busy];
  for (let i = 0; i < count; i++) { const day = addDays(dayOf(Date.now()), Math.min(days - 1, Math.floor((i * days) / count))), t = freeTimes(mins, taken, { from: day, n: 1, soon: false })[0]; if (t && t < addDays(dayOf(by), 1)) { out.push(t); taken.push({ start: t, end: t + mins * 60e3 }); } } return out.sort((a, b) => a - b);
}
export const titleFor = (book?: Id) => { const b = book ? get('books', book) : undefined; return b ? `Read ${b.title}` : 'Read for a while'; };
/** A planned sitting is kept if you read around that time, with that book or, if none was named, with any. Nobody has to tick anything. */
export const keptBy = (a: Appointment) => all('sessions').find((s) => s.start < a.start + a.mins * 60e3 + 2 * 36e5 && s.end > a.start - 45 * 60e3 && (!a.book || s.book === a.book));

/* ---------- into other calendars ---------- */
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''), plainDay = (t: number) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Calendar lines hold at most 75 bytes, and a Hindi letter takes three. */
const fold = (l: string) => { const enc = new TextEncoder(); let out = '', n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
export function ics(list: Appointment[], link: (a: Appointment) => string): string {
  const early = 5, ev = list.flatMap((a) => ['BEGIN:VEVENT', `UID:${a.id}@marginalia`, `DTSTAMP:${stamp(Date.now())}`, `SEQUENCE:${Math.floor(Math.max(0, a.up - a.at) / 1000)}`, ...(a.kind === 'deadline' ? [`DTSTART;VALUE=DATE:${plainDay(a.start)}`, `DTEND;VALUE=DATE:${plainDay(addDays(a.start, 1))}`] : [`DTSTART:${stamp(a.start)}`, `DTEND:${stamp(a.start + a.mins * 60e3)}`]), `SUMMARY:${esc(a.title)}`, `DESCRIPTION:${esc(`${a.kind === 'deadline' ? 'A date from your reading almanac.' : 'A small sitting. Stopping early is fine.'}\n${link(a)}`)}`, `URL:${link(a)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(a.title)}`, a.kind === 'deadline' ? 'TRIGGER:-PT15H' : `TRIGGER:-PT${early}M`, 'END:VALARM', 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marginalia//Reading almanac//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
/** Google's own form, filled in. Nothing is created until it is saved there. */
export const googleForm = (a: Appointment, link: string) => `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: a.title, dates: a.kind === 'deadline' ? `${plainDay(a.start)}/${plainDay(addDays(a.start, 1))}` : `${stamp(a.start)}/${stamp(a.start + a.mins * 60e3)}`, details: `From Marginalia: ${link}` })}`;
export const usualLength = () => getPrefs().session.mins;
