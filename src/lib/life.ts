'use client';
import { all, get, getPrefs, patch, put, uid } from './store';
import type { EventRec, Id, Session } from './types';
import { CARDS } from '../data/club';

/** What happened, and what it earned. Nothing is ever taken away, and nothing here interrupts reading. */
const WORTH: Record<EventRec['kind'], number> = { mark: 1, note: 2, quote: 2, link: 3, question: 3, source: 4, finish: 20, poem: 2, sketch: 3, thought: 1, cite: 2, recall: 4 };
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
export function acorns(n: number) { if (!getPrefs().club.on || n <= 0) return; const id = 'acorn' + dayKey(), old = get('earned', id); if (old) patch('earned', id, { n: (old.n ?? 0) + n }); else put('earned', { id, kind: 'acorn', key: dayKey(), n }); }
export function note(kind: EventRec['kind'], book?: Id, topic?: string) { put('events', { kind, book, topic }); acorns(WORTH[kind]); later(); }

let timer: ReturnType<typeof setTimeout> | undefined; const news: string[] = []; const subs = new Set<() => void>();
const later = () => { clearTimeout(timer); timer = setTimeout(checkCards, 1500); };
export function checkCards() {
  if (!getPrefs().club.on) return; const s = tally(), have = new Set(all('earned').filter((e) => e.kind === 'card').map((e) => e.key));
  for (const c of CARDS) if (!have.has(c.key) && c.need(s) >= 1) { put('earned', { id: 'card' + c.key, kind: 'card', key: c.key }); news.push(c.key); subs.forEach((f) => f()); }
}
export const takeNews = () => news.splice(0);
export const onNews = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export type Tally = ReturnType<typeof tally>;
/** Everything the cards, meters and quests are counted from. Sample days are left out unless asked for. */
export function tally(o: { demo?: boolean; since?: number } = {}) {
  const ok = <T extends { demo?: boolean; at: number }>(l: T[]) => l.filter((x) => (o.demo || !x.demo) && (!o.since || x.at >= o.since));
  const ss = ok(all('sessions')), ev = ok(all('events')), marks = ok(all('marks')), quotes = ok(all('quotes')), boards = ok(all('boards')), books = all('books').filter((b) => o.demo || !b.demo), count = (k: EventRec['kind']) => ev.filter((e) => e.kind === k).length;
  const hoods = new Set(ss.map((x) => (x.book && get('books', x.book)?.hood) || (x.poem ? 'poetry' : '')).filter(Boolean));
  return {
    secs: ss.reduce((n, x) => n + x.secs, 0), sessions: ss.length, days: new Set(ss.map((x) => dayKey(x.start))).size, late: ss.filter((x) => { const h = new Date(x.start).getHours(); return h >= 22 || h < 4; }).length, early: ss.filter((x) => { const h = new Date(x.start).getHours(); return h >= 4 && h < 8; }).length, short: ss.filter((x) => x.secs <= 600).length, listens: ss.filter((x) => x.mode === 'listen').length,
    marks: marks.length, ink: marks.filter((m) => m.kind === 'ink').length, notes: marks.filter((m) => m.kind === 'note').length + count('note'), questions: marks.filter((m) => m.noteKind === 'question' || m.meaning === 'question').length + count('question'), disagrees: marks.filter((m) => m.meaning === 'disagree').length, evidence: marks.filter((m) => m.meaning === 'evidence').length,
    quotes: quotes.length, clips: quotes.filter((q) => q.image).length, links: boards.reduce((n, b) => n + b.edges.length, 0) + count('link'), boards: boards.length, sketches: boards.filter((b) => b.type === 'sketch').length + count('sketch'), finished: books.filter((b) => b.state === 'completed').length, opened: new Set(ss.map((x) => x.book)).size, hoods: hoods.size, sources: count('source'), cites: count('cite'), thoughts: all('parked').length, recalls: count('recall'),
    poems: all('poems').filter((p) => p.last).length, poemFavs: all('poems').filter((p) => p.fav).length, history: ss.filter((x) => x.book && get('books', x.book)?.hood === 'history').length, mystery: ss.filter((x) => x.book && get('books', x.book)?.hood === 'mystery').length, projects: boards.filter((b) => b.type === 'project').length,
  };
}
export const totalAcorns = () => all('earned').filter((e) => e.kind === 'acorn' || e.kind === 'unlock').reduce((n, e) => n + (e.n ?? 0), 0);

/* ---------- reading time ---------- */
/** Counts only the time you are actually here: it pauses when the tab is hidden or nothing has moved for a while. */
export function startSession(o: { book?: Id; poem?: Id; mode: Session['mode']; planned?: number }) {
  const id = uid(), start = Date.now(); let secs = 0, pages = 0, words = 0, last = Date.now(), stopped = false, saved = false;
  const save = () => { if (secs < 15) return; const r = { ...o, id, at: start, start, end: Date.now(), secs, pages, words }; if (saved) patch('sessions', id, r); else { put('sessions', r); saved = true; } };
  const t = setInterval(() => { if (document.hidden || Date.now() - last > (o.mode === 'listen' ? 36e5 : 150000)) return; secs++; if (secs % 20 === 0) save(); if (secs % 300 === 0) acorns(2); }, 1000);
  const stir = () => { last = Date.now(); }; addEventListener('pointermove', stir, { passive: true }); addEventListener('keydown', stir); addEventListener('pointerdown', stir);
  return { id, get secs() { return secs; }, get pages() { return pages; }, stir, turned(w = 0) { pages++; words += w; stir(); }, end() { if (stopped) return { secs, pages }; stopped = true; clearInterval(t); removeEventListener('pointermove', stir); removeEventListener('keydown', stir); removeEventListener('pointerdown', stir); save(); later(); return { secs, pages }; } };
}
export type LiveSession = ReturnType<typeof startSession>;
