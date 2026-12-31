'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { all, get, getPrefs, patch, put, setPrefs, useAll, usePrefs } from '../lib/store';
import type { Prefs } from '../lib/prefs';
import { note, startSession, type LiveSession } from '../lib/life';
import type { Anchor, Book, Id, Mark, Meaning, Pos, Quote, RangeStyle } from '../lib/types';
import { isPage } from '../lib/types';
import { useHistory } from '../ink/history';
import type { Reel } from './voice';

export type Hit = { text: string; at: number; len: number; where: string; pos: Pos; to?: { b: number; o: number } };
export type Passage = { text: string; where: string; pos: Pos };
/** What the bars, sheets and voice need to know about whatever kind of book is open. */
export type Engine = {
  kind: 'flow' | 'pdf'; here: Pos; chapter: string; folio: string; folioLong: string; frac: number; page: number; pages: number; atStart: boolean; atEnd: boolean;
  /** the first place that is no longer on this page */
  until?: Pos;
  turn: (d: 1 | -1) => void; to: (p: Pos, flash?: { b: number; o: number }) => void; toFrac: (f: number) => void; fracLabel: (f: number) => string;
  toc: { title: string; pos: Pos; depth: number }[]; tocAt: number; find: (q: string, tell?: (s: string) => void, stop?: () => boolean) => Promise<Hit[]>; passage: () => Promise<Passage>;
  /** how close a printed page is held */
  zoom?: { z: number; max: number; set: (z: number) => void };
  /** a picture of this page, or every page that carries a mark */
  exportAs: (how: 'png' | 'pdf' | 'all', tell: (s: string) => void) => Promise<void>; reel: Reel;
};
export type Picked = { mark?: Id; text: string; /** the page number as it is printed */ folio?: string; /** where a voice would begin */ say?: { ch: number; b: number; o: number }; a: Anchor; to?: { b: number; o: number }; rects?: number[][]; box: { x: number; y: number; w: number; h: number }; where: string; before?: string; after?: string; clip?: Clipping };
export type Clipping = { src: string; w: number; h: number };
export type Panel = 'contents' | 'find' | 'type' | 'notebook' | 'session' | 'end' | 'export' | null;

export type Desk = ReturnType<typeof useDesk>;
/** Everything that belongs to sitting down with one book, whatever its format. */
export function useDesk(book: Book) {
  const prefs = usePrefs(), [view, show] = useState<Prefs['reading']['view']>(() => (getPrefs().reading.view === 'writing' ? 'annotated' : getPrefs().reading.view)), [bars, setBars] = useState(true), [slide, setSlide] = useState<'l' | 'c' | 'r'>('c'), [panel, setPanel] = useState<Panel>(null), [picked, pick] = useState<Picked | null>(null), [noting, setNoting] = useState<Mark | { fresh: Picked } | null>(null);
  const hist = useHistory('marks'), everyMark = useAll('marks'), marks = useMemo(() => everyMark.filter((m) => m.book === book.id), [everyMark, book.id]);
  const live = useRef<LiveSession | null>(null), [plan, setPlan] = useState<{ mins: number; from: number } | null>(null);
  const setView = useCallback((v: Prefs['reading']['view']) => { show(v); setPrefs((p) => ({ reading: { ...p.reading, view: v } }), true); if (v === 'writing') { setBars(false); pick(null); getSelection()?.removeAllRanges(); } else setSlide('c'); }, []);
  const setReading = useCallback((p: Partial<Prefs['reading']>) => setPrefs((q) => ({ reading: { ...q.reading, ...p } })), []);
  useEffect(() => { let mins = 0; try { mins = +(sessionStorage.getItem('candle') ?? 0); sessionStorage.removeItem('candle'); } catch { /* private browsing */ } if (mins > 0) setPlan({ mins, from: 0 }); live.current = startSession({ book: book.id, mode: 'read', planned: mins || undefined }); return () => { live.current?.end(); live.current = null; }; }, [book.id]);
  return { book, prefs, reading: prefs.reading, setReading, view, setView, writing: view === 'writing', bars, setBars, slide, setSlide, panel, setPanel, picked, pick, noting, setNoting, hist, marks, live, plan, setPlan };
}

/* ---------- keeping things ---------- */
export const colorOf = (meaning?: Meaning, fallback = '#F2C230') => getPrefs().meanings.find((m) => m.key === meaning)?.color ?? fallback;
export const markColor = (m: Pick<Mark, 'color' | 'meaning' | 'kind' | 'noteKind' | 'strokes'>) => m.color || (m.meaning ? colorOf(m.meaning) : m.kind === 'ink' ? m.strokes?.[0]?.color ?? '#3B3A44' : m.kind === 'note' ? (m.noteKind === 'question' ? colorOf('question') : m.noteKind === 'reference' ? colorOf('evidence') : '#8E93B5') : colorOf());
export function addRange(d: Desk, p: Picked, style: RangeStyle, meaning?: Meaning, color?: string): Mark { const m = d.hist.run([], () => put('marks', { book: d.book.id, kind: 'range', a: p.a, to: p.to, rects: p.rects, style, meaning, color, text: p.text, before: p.before, after: p.after })); note('mark', d.book.id); if (meaning === 'question') note('question', d.book.id); return m; }
export function addNote(d: Desk, a: Anchor, text: string, kind: Mark['noteKind'] = 'note', extra: Partial<Mark> = {}): Mark { const m = d.hist.run([], () => put('marks', { book: d.book.id, kind: 'note', a, note: text, noteKind: kind, ...extra })); note(kind === 'question' ? 'question' : 'note', d.book.id); return m; }
export function keepQuote(book: Book, p: Pick<Picked, 'text' | 'a' | 'where' | 'folio'> & { mark?: Id; meaning?: Meaning; image?: string; iw?: number; ih?: number }): Quote {
  const same = !p.image && all('quotes').find((q) => q.book === book.id && q.text === p.text.trim()); if (same) return same;
  const pos: Pos = isPage(p.a as Pos) ? { page: (p.a as { page: number }).page } : (({ ch, b, o }) => ({ ch, b, o }))(p.a as { ch: number; b: number; o: number });
  const q = put('quotes', { book: book.id, text: p.text.trim(), title: book.title, author: book.author, year: book.year, where: isPage(pos) ? (p.folio && !/^\d+$/.test(p.folio) ? p.folio : undefined) : p.where, page: !isPage(pos) || (p.folio && !/^\d+$/.test(p.folio)) ? undefined : p.folio ? +p.folio : pos.page, pos, tags: [], lists: [], color: '', meaning: p.meaning, mark: p.mark, image: p.image, iw: p.iw, ih: p.ih, url: book.source.url }); note('quote', book.id); return q;
}
export const bookmarkAt = (marks: Mark[], here: Pos, last?: Pos) => marks.find((m) => { if (m.kind !== 'bookmark') return false; if (isPage(here)) return 'page' in m.a && m.a.page === here.page; if ('page' in m.a || m.a.ch !== here.ch) return false; const k = m.a.b * 1e6 + m.a.o, z = last && !isPage(last) && last.ch === here.ch ? last.b * 1e6 + last.o : Infinity; return k >= here.b * 1e6 + here.o && k < z; });
/** Remembers the place, and how far the book has been read. */
export function savePlace(id: Id, pos: Pos, frac: number, pages?: number) { const b = get('books', id); if (!b) return; const fr = Math.min(1, Math.max(0, frac)); patch('books', id, { pos, progress: b.state === 'completed' ? 1 : fr, furthest: Math.max(b.furthest ?? 0, fr), openedAt: Date.now(), state: b.state === 'completed' ? b.state : 'reading', ...(pages && { pages }) }); }
