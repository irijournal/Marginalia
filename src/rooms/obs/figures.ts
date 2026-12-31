'use client';
import { all, get } from '../../lib/store';
import { HOODS, type Book, type EventRec, type Hood, type Id, type Session } from '../../lib/types';
import { poetFold } from './fold';

/** Everything the observatory shows is counted here, from what was actually read and marked. */
export const DAY = 864e5;
export type Span = 'week' | 'month' | 'year';
export const midnight = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const back = (n: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };
export const since = (s: Span) => { if (s === 'week') return back(6); if (s === 'month') return back(27); const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(1); d.setMonth(d.getMonth() - 11); return d.getTime(); };
export const spanWord: Record<Span, string> = { week: 'the last seven days', month: 'the last four weeks', year: 'the last twelve months' };

/* ---------- five moons ---------- */
export type MoonKey = 'reading' | 'curiosity' | 'annotation' | 'connections' | 'research';
type Kind = EventRec['kind'];
export const MOONS: { key: MoonKey; name: string; kinds: Kind[]; holds: string; feed: string }[] = [
  { key: 'reading', name: 'Reading', kinds: [], holds: 'time with a book or a poem open', feed: 'Any few minutes count.' },
  { key: 'curiosity', name: 'Curiosity', kinds: ['question', 'thought', 'poem'], holds: 'questions, parked thoughts and poems', feed: 'Put a question in a margin, or park a thought.' },
  { key: 'annotation', name: 'Annotation', kinds: ['mark', 'note', 'quote'], holds: 'marks, notes and quotations', feed: 'Underline one sentence.' },
  { key: 'connections', name: 'Connections', kinds: ['link', 'sketch', 'recall'], holds: 'ideas joined, sketches and things remembered', feed: 'Join two cards in the idea garden.' },
  { key: 'research', name: 'Research', kinds: ['source', 'cite'], holds: 'sources added and citations copied', feed: 'Add a source, or copy a citation.' },
];
const WORDS: Record<Kind, [string, string]> = { mark: ['mark', 'marks'], note: ['note', 'notes'], quote: ['quotation', 'quotations'], link: ['idea joined', 'ideas joined'], question: ['question', 'questions'], source: ['source', 'sources'], finish: ['book finished', 'books finished'], poem: ['poem', 'poems'], sketch: ['sketch', 'sketches'], thought: ['parked thought', 'parked thoughts'], cite: ['citation', 'citations'], recall: ['thing remembered', 'things remembered'] };
export type MoonNow = { key: MoonKey; name: string; amount: number; most: number; mostEnds?: number; level: number; parts: string[]; holds: string; feed: string };
/** A moon is full at your own fullest four weeks. There is no target anywhere. */
export function moons(): MoonNow[] {
  const ss = all('sessions'), ev = all('events'), today = midnight(Date.now()), at = (t: number) => Math.round((today - midnight(t)) / DAY);
  return MOONS.map((m) => {
    const days = new Map<number, number>(), add = (t: number, n: number) => { const d = at(t); if (d >= 0) days.set(d, (days.get(d) ?? 0) + n); };
    if (m.key === 'reading') ss.forEach((s) => add(s.start, s.secs)); else ev.forEach((e) => { if (m.kinds.includes(e.kind)) add(e.at, 1); });
    const oldest = Math.max(0, ...days.keys()), sum = (from: number) => { let n = 0; for (let d = from; d < from + 28; d++) n += days.get(d) ?? 0; return n; };
    const amount = sum(0); let most = amount, ends = 0; for (let d = 1; d <= oldest; d++) { const n = sum(d); if (n > most) { most = n; ends = d; } }
    const parts = m.key === 'reading' ? [] : m.kinds.map((k) => [k, ev.filter((e) => e.kind === k && at(e.at) >= 0 && at(e.at) < 28).length] as const).filter(([, n]) => n).map(([k, n]) => `${n} ${WORDS[k][n === 1 ? 0 : 1]}`);
    return { key: m.key, name: m.name, amount, most, mostEnds: ends ? today - ends * DAY : undefined, level: most ? amount / most : 0, parts, holds: m.holds, feed: m.feed };
  });
}

/* ---------- time ---------- */
export type Bar = { t: string; long: string; secs: number; what?: string };
const topBook = (ss: Session[]) => { const by = new Map<Id, number>(); for (const s of ss) { const id = s.book ?? s.poem; if (id) by.set(id, (by.get(id) ?? 0) + s.secs); } const id = [...by].sort((a, b) => b[1] - a[1])[0]?.[0]; return id ? get('books', id)?.title ?? get('poems', id)?.title : undefined; };
export function timeBars(span: Span, ss: Session[]): Bar[] {
  const out: Bar[] = [], from = since(span), pick = (a: number, z: number) => ss.filter((s) => s.start >= a && s.start < z);
  if (span === 'year') for (let i = 0; i < 12; i++) { const a = new Date(from); a.setMonth(a.getMonth() + i); const z = new Date(a); z.setMonth(z.getMonth() + 1); const l = pick(a.getTime(), z.getTime()); out.push({ t: a.toLocaleDateString(undefined, { month: 'short' }), long: a.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), secs: l.reduce((n, s) => n + s.secs, 0), what: topBook(l) }); }
  else for (let i = 0; i < (span === 'week' ? 7 : 28); i++) { const a = new Date(from); a.setDate(a.getDate() + i); const z = new Date(a); z.setDate(z.getDate() + 1); const l = pick(a.getTime(), z.getTime()); out.push({ t: span === 'week' ? a.toLocaleDateString(undefined, { weekday: 'short' }) : String(a.getDate()), long: a.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), secs: l.reduce((n, s) => n + s.secs, 0), what: topBook(l) }); }
  return out;
}
/** Round steps for the side of the chart, in minutes. */
export function steps(top: number): number[] { const s = [5, 10, 15, 20, 30, 60, 120, 180, 240, 300, 600, 900, 1200, 1800, 3000, 6000].find((x) => top / x <= 4) ?? Math.ceil(top / 4 / 6000) * 6000, out = [0]; while (out[out.length - 1] < top) out.push(out[out.length - 1] + s); return out.length > 1 ? out : [0, s]; }

/* ---------- places, margins, topics ---------- */
export type Row = { key: string; name: string; n: number; dot?: string };
export function places(ss: Session[]): Row[] {
  const by = new Map<Hood, number>(); for (const s of ss) { const h: Hood | undefined = s.book ? get('books', s.book)?.hood : s.poem ? 'poetry' : undefined; if (h) by.set(h, (by.get(h) ?? 0) + s.secs); }
  return [...by].sort((a, b) => b[1] - a[1]).map(([h, n]) => ({ key: h, name: HOODS[h], n }));
}
export function margins(from: number): Row[] {
  const m = all('marks').filter((x) => x.at >= from), q = all('quotes').filter((x) => x.at >= from), n = (f: (x: (typeof m)[0]) => boolean) => m.filter(f).length;
  return ([['Highlights and lines', n((x) => x.kind === 'range' && !x.note)], ['Handwriting and drawing', n((x) => x.kind === 'ink')], ['Notes', n((x) => !!x.note && x.noteKind !== 'question')], ['Questions', n((x) => x.noteKind === 'question')], ['Bookmarks', n((x) => x.kind === 'bookmark')], ['Quotations kept', q.filter((x) => !x.image).length], ['Pictures clipped', q.filter((x) => x.image).length]] as [string, number][]).filter(([, k]) => k).sort((a, b) => b[1] - a[1]).map(([name, k]) => ({ key: name, name, n: k }));
}
export function meanings(from: number, names: { key: string; name: string; color: string }[]): Row[] {
  const by = new Map<string, number>(); for (const x of [...all('marks'), ...all('quotes').filter((q) => !q.mark)]) if (x.at >= from && x.meaning) by.set(x.meaning, (by.get(x.meaning) ?? 0) + 1);
  return names.filter((m) => by.get(m.key)).map((m) => ({ key: m.key, name: m.name, n: by.get(m.key)!, dot: m.color })).sort((a, b) => b.n - a.n);
}
/** The same subject written three ways ("Whales", "whaling voyages -- Fiction") should not be three topics. */
const tidy = (s: string) => s.split(/\s+--\s+|\s*[/;]\s*/)[0].replace(/,?\s*(fiction|juvenile|early works to \d+|\d{4}-\d{4}|\d{3,4}-).*$/i, '').replace(/\(.*?\)/g, '').trim();
export function topicsOf(b: Book): string[] { const seen = new Set<string>(), out: string[] = []; for (const t of [...b.tags, ...(b.subjects ?? []).map(tidy)]) { const k = t.toLowerCase(); if (t.length < 3 || t.length > 28 || seen.has(k)) continue; seen.add(k); out.push(k); } return out.slice(0, 7); }
export function topics(ss: Session[], from: number): Row[] {
  const by = new Map<string, number>(), add = (t: string) => by.set(t, (by.get(t) ?? 0) + 1);
  for (const s of ss) { const b = s.book && get('books', s.book); if (b) topicsOf(b).forEach(add); if (s.poem) add('poems'); }
  for (const q of all('quotes')) if (q.at >= from) q.tags.forEach((t) => add(t.toLowerCase()));
  return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t, n]) => ({ key: t, name: poetFold(t), n }));
}

/* ---------- constellation ---------- */
export type Star = { id: string; kind: 'book' | 'topic' | 'board'; name: string; ref?: Id; x: number; y: number };
export type Sky = { stars: Star[]; lines: [string, string][]; h: number };
/** Books, and whatever two or more of them share: a topic, or a board they both sit on. */
export function constellation(ss: Session[], from: number, o: { w: number; most: number }): Sky {
  const read = new Map<Id, number>(); for (const s of ss) if (s.book) read.set(s.book, (read.get(s.book) ?? 0) + s.secs); for (const q of all('quotes')) if (q.book && q.at >= from) read.set(q.book, (read.get(q.book) ?? 0) + 60);
  const boards = all('boards'); for (const b of boards) if (b.up >= from || b.at >= from) for (const n of b.nodes) if (n.ref?.type === 'book') read.set(n.ref.id, (read.get(n.ref.id) ?? 0) + 30);
  const books = [...read].sort((a, b) => b[1] - a[1]).map(([id]) => get('books', id)).filter((b): b is Book => !!b).slice(0, o.most * 2);
  const share = new Map<string, Set<Id>>(); for (const b of books) for (const t of topicsOf(b)) (share.get(t) ?? share.set(t, new Set()).get(t)!).add(b.id);
  const ties: { id: string; kind: 'topic' | 'board'; name: string; ref?: Id; of: Id[] }[] = [...share].filter(([, s]) => s.size > 1).map(([t, s]) => ({ id: 't' + t, kind: 'topic' as const, name: poetFold(t), of: [...s] }));
  for (const b of boards) { const of = [...new Set(b.nodes.map((n) => (n.ref?.type === 'book' ? n.ref.id : n.ref?.type === 'quote' ? get('quotes', n.ref.id)?.book : undefined)).filter((x): x is Id => !!x && books.some((k) => k.id === x)))]; if (of.length > 1) ties.push({ id: 'b' + b.id, kind: 'board', name: b.title, ref: b.id, of }); }
  ties.sort((a, b) => b.of.length - a.of.length || (a.kind === 'board' ? -1 : 1));
  /* With little shared so far, the neighbourhoods themselves join the books. */
  if (ties.length < o.most) for (const [h, name] of Object.entries(HOODS)) { const of = books.filter((b) => b.hood === h).map((b) => b.id); if (of.length > 1 && ties.length < o.most) ties.push({ id: 'h' + h, kind: 'topic', name, of }); }
  const kept = ties.slice(0, o.most), used = new Set(kept.flatMap((t) => t.of)), shown = books.filter((b) => used.has(b.id)).slice(0, o.most + 3), ids = new Set(shown.map((b) => b.id));
  const stars: Star[] = [...shown.map((b) => ({ id: b.id, kind: 'book' as const, name: b.title, ref: b.id, x: 0, y: 0 })), ...kept.filter((t) => t.of.filter((x) => ids.has(x)).length > 1).map((t) => ({ id: t.id, kind: t.kind, name: t.name, ref: t.ref, x: 0, y: 0 }))], here = new Set(stars.map((s) => s.id));
  const lines = kept.filter((t) => here.has(t.id)).flatMap((t) => t.of.filter((x) => ids.has(x)).map((x) => [t.id, x] as [string, string]));
  const h = Math.round(Math.max(210, Math.min(o.w < 520 ? 420 : 440, 120 + stars.length * 26))); settle(stars, lines, o.w, h); return { stars, lines, h };
}
/** Springs between what is joined, room around every name. The same reading always settles the same way. */
function settle(s: Star[], lines: [string, string][], W: number, H: number) {
  const n = s.length; if (!n) return; const wide = (q: Star) => Math.min(150, 26 + Math.min(q.name.length, 20) * 6.6) / 2, tall = 27, vx = new Float32Array(n), vy = new Float32Array(n), at = new Map(s.map((q, i) => [q.id, i]));
  s.forEach((q, i) => { const a = i * 2.399, r = Math.sqrt((i + 0.5) / n); q.x = W / 2 + Math.cos(a) * r * W * 0.42; q.y = H / 2 + Math.sin(a) * r * H * 0.42; });
  const want = Math.min(W, H) * 0.3; for (let k = 0; k < 340; k++) {
    const heat = 1 - k / 360; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = s[i].x - s[j].x || 0.1, dy = s[i].y - s[j].y || 0.1, d2 = dx * dx + dy * dy + 40, f = (want * want * 0.42) / d2, ux = dx / Math.sqrt(d2), uy = dy / Math.sqrt(d2); vx[i] += ux * f; vy[i] += uy * f; vx[j] -= ux * f; vy[j] -= uy * f;
      const ox = wide(s[i]) + wide(s[j]) + 6 - Math.abs(dx), oy = tall + 8 - Math.abs(dy); if (ox > 0 && oy > 0) { if (ox < oy * 2.2) { const p = Math.sign(dx) * ox * 0.22; vx[i] += p; vx[j] -= p; } else { const p = Math.sign(dy) * oy * 0.3; vy[i] += p; vy[j] -= p; } }
    }
    for (const [a, b] of lines) { const i = at.get(a)!, j = at.get(b)!, dx = s[j].x - s[i].x, dy = s[j].y - s[i].y, d = Math.hypot(dx, dy) || 1, f = ((d - want * 0.86) / d) * 0.055; vx[i] += dx * f; vy[i] += dy * f; vx[j] -= dx * f; vy[j] -= dy * f; }
    for (let i = 0; i < n; i++) { vx[i] += (W / 2 - s[i].x) * 0.012; vy[i] += (H / 2 - s[i].y) * 0.016; s[i].x += Math.max(-14, Math.min(14, vx[i])) * heat; s[i].y += Math.max(-14, Math.min(14, vy[i])) * heat; vx[i] *= 0.6; vy[i] *= 0.6; const w = wide(s[i]); s[i].x = Math.max(w + 2, Math.min(W - w - 2, s[i].x)); s[i].y = Math.max(16, Math.min(H - 34, s[i].y)); }
  }
}

/* ---------- a sentence or two ---------- */
export function inWords(ss: Session[], from: number): string[] {
  if (!ss.length) return []; const out: string[] = [], what = topBook(ss), parts = [0, 0, 0, 0]; for (const s of ss) { const h = new Date(s.start).getHours(); parts[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3] += s.secs; }
  const i = parts.indexOf(Math.max(...parts)), many = new Set(ss.map((s) => s.book ?? s.poem)).size; if (what) out.push(many > 1 ? `You spent most of it with ${what}.` : `All of it was with ${what}.`);
  if (parts[i] > parts.reduce((a, b) => a + b, 0) * 0.45) out.push(['Mornings suited you.', 'Afternoons suited you.', 'Evenings suited you.', 'You read late, when it was quiet.'][i]);
  const q = all('quotes').filter((x) => x.at >= from && x.text.length > 20 && x.text.length < 130).sort((a, b) => b.at - a.at)[0]; if (q) out.push(`One line you kept: “${q.text.trim()}”`); return out;
}
