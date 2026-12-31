'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { drop, get, patch, put, usePrefs } from '../lib/store';
import { fraction, weigh, wordsIn } from '../lib/flow';
import { readingPaper } from '../lib/themes';
import { isPage, type Book, type Flow, type Id, type Mark, type Pos, type RangeStyle, type Stroke } from '../lib/types';
import { note } from '../lib/life';
import { InkLayer, colorFor, type Placed } from '../ink/InkLayer';
import { boxOf, round, shift, type V } from '../ink/strokes';
import { drawRange, isUnder, lines, type R } from '../ink/marks';
import { cx, useKeys, useSize, useTheme } from '../ui/kit';
import { Sheet, cut, geometry, placeOf, wholeWords } from './layout';
import { FlowText } from './FlowText';
import { markColor, savePlace, useDesk, type Engine, type Hit, type Picked } from './desk';
import { Shell } from './Shell';
import { Flags, MarginNotes, offEdge, type NoteSpot } from './Margins';
import { flowLines, type Line } from './voice';
import { paperVars } from './look';
import { place, spotsOf, type Spot } from './place';
import { guess } from './snap';
import { useHands, useTwoFingers } from './hands';

type P = { b: number; o: number };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
let leaf: HTMLElement | null = null;
/**
 * Shows the next page, with a blank sheet sliding off it. Nothing is photographed for this on purpose: Safari kept
 * every picture a view transition took, about 800 MB a page on an iPad, until the whole device gave up.
 */
export function lift(dir: 1 | -1, on: boolean, f: () => void, paper?: HTMLElement | null) {
  flushSync(f); leaf?.remove(); leaf = null; const room = paper?.closest('.stage'); if (!on || !paper || !room || !paper.animate || calm()) return;
  const a = paper.getBoundingClientRect(), b = room.getBoundingClientRect(), x = Math.max(a.left, b.left), y = Math.max(a.top, b.top), w = Math.min(a.right, b.right) - x, h = Math.min(a.bottom, b.bottom) - y; if (w < 40 || h < 40) return;
  const s = (leaf = document.createElement('div')); s.className = 'turning'; s.style.cssText = `left:${x - b.left}px;top:${y - b.top}px;width:${w}px;height:${h}px`; room.append(s);
  const end = () => { s.remove(); if (leaf === s) leaf = null; }; s.animate([{ transform: 'none' }, { transform: `translateX(${dir * -104}%) rotate(${dir * -1.2}deg)` }], { duration: 270, easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'forwards' }).finished.then(end, end);
}

export function FlowReader({ book, flow, jump }: { book: Book; flow: Flow; jump?: string }) {
  const d = useDesk(book), theme = useTheme(), { reading, writing, view } = d, ink = usePrefs().ink, [stage, size] = useSize<HTMLDivElement>(), flowEl = useRef<HTMLDivElement>(null), paperEl = useRef<HTMLDivElement>(null);
  const w8 = useMemo(() => weigh(flow), [flow]), voiceLines = useMemo(() => flowLines(flow), [flow]), look = readingPaper(reading.paper, theme), scroll = reading.flow === 'scroll', long = useRef<HTMLDivElement>(null), [tall, setTall] = useState(0), [win, setWin] = useState({ y: 0, h: 0 }), geo = useMemo(() => geometry(size.w || 390, size.h || 700, reading, writing, scroll ? tall : 0), [size.w, size.h, reading, writing, scroll, tall]);
  const first = useMemo((): { ch: number; b: number; o: number } => { const m = jump && get('marks', jump), a = m ? m.a : jump?.startsWith('p') ? parsePlace(jump) : book.pos; if (!a || isPage(a as Pos)) return { ch: 0, b: 0, o: 0 }; const p = a as { ch: number; b: number; o: number }, ch = Math.min(flow.chapters.length - 1, Math.max(0, p.ch)); return { ch, b: p.b, o: p.o }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [book.id, flow, jump]);
  const [ch, setCh] = useState(first.ch), want = useRef<P | 'end'>(first), high = useRef(jump ? 0.25 : 0), ours = useRef(0), [laid, setLaid] = useState({ page: 0, pages: 1, v: 0 }), [bump, setBump] = useState(0), [spots, setSpots] = useState<Spot[]>([]), [glow, setGlow] = useState<{ from: P; to: P; ch: number; hold?: boolean } | null>(null), [band, setBand] = useState(0), chapter = flow.chapters[ch] ?? flow.chapters[0];
  const marks = useMemo(() => d.marks.filter((m) => 'ch' in m.a && m.a.ch === ch), [d.marks, ch]);
  const sheet = () => new Sheet(flowEl.current!, geo), L = useRef({ laid, ch, geo }); L.current = { laid, ch, geo };
  const again = useCallback(() => setBump((n) => n + 1), []);

  /* ----- laying out ----- */
  useEffect(() => { let off = false; const f = `${reading.size}px "${reading.face}"`; void Promise.all([document.fonts.load(f), document.fonts.load('italic ' + f), document.fonts.load('bold ' + f)]).then(() => { if (!off) again(); }).catch(() => {}); return () => { off = true; }; }, [reading.face, reading.size, again]);
  useLayoutEffect(() => {
    if (!flowEl.current || size.w < 40) return; if (scroll) { const h = Math.ceil(flowEl.current.offsetHeight); if (Math.abs(h - tall) > 1) { setTall(h); return; } seat(); setLaid((l) => ({ page: 0, pages: 1, v: l.v + 1 })); return; }
    const s = sheet(), pages = s.count, w = want.current, page = w === 'end' ? pages - 1 : Math.min(pages - 1, s.pageOf(w.b, w.o)); if (w === 'end') want.current = s.first(page); setLaid((l) => ({ page, pages, v: l.v + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch, geo, reading.face, reading.justify, bump, size.w > 40]);
  useLayoutEffect(() => {
    if (!laid.v || !flowEl.current) return; const s = sheet();
    setSpots(spotsOf(marks, chapter, s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laid.v, marks, chapter]);
  const [here, setHere] = useState<{ a: P; z: P | null }>({ a: first, z: null });

  /* ----- one long page ----- */
  /** How far down the paper the screen begins. */
  const down = () => (long.current?.scrollTop ?? 0) - (paperEl.current?.offsetTop ?? 0);
  const place1 = (y: number, soft = false) => { const r = long.current; if (!r) return; ours.current = Date.now(); r.scrollTo({ top: Math.max(0, y), behavior: soft && !calm() ? 'smooth' : 'auto' }); };
  const seat = () => { const r = long.current, w = want.current; if (!r || !paperEl.current) return; if (w === 'end') place1(r.scrollHeight); else { const c = w.b || w.o ? sheet().char(w.b, w.o) : null, top = paperEl.current.offsetTop; place1(c ? top + geo.top + c.y - 14 - r.clientHeight * high.current : ch ? top : 0); } high.current = 0; frame(true); };
  const frame = (now = false) => { const r = long.current; if (!r) return; const v = r.clientHeight, y = Math.max(0, Math.round(down() - v * 0.35)), h = Math.min(Math.round(v * 1.7), Math.round(L.current.geo.paperH) - y); setWin((w) => (!now && Math.abs(w.y - y) < v * 0.25 ? w : w.y === y && w.h === h ? w : { y, h: Math.max(1, h) })); };
  const lookHere = (): { a: P; z: P | null } => { const s = sheet(), y = down() - geo.top, end = y + (long.current?.clientHeight ?? 0); return { a: s.below(Math.max(0, y + 6)), z: end >= geo.pageH - 4 ? null : s.below(end) }; };
  const been = useRef<{ ch: number; y: number; a: P } | null>(null), idle = useRef<ReturnType<typeof setTimeout>>(undefined), was = useRef(0);
  const rested = () => { if (!flowEl.current || !long.current) return; const h = lookHere(), y = down(), b = been.current; want.current = h.a; setHere(h); if (!b || b.ch !== ch || y < b.y) been.current = { ch, y, a: h.a }; else if (y - b.y > long.current.clientHeight * 0.75) { d.live.current?.turned(wordsIn(cut(chapter.blocks, b.a, h.a))); been.current = { ch, y, a: h.a }; } };
  const rest = useRef(rested); rest.current = rested;
  const onLong = () => { const r = long.current; if (!r) return; if (r.scrollLeft) r.scrollLeft = 0; frame(); d.live.current?.stir(); clearTimeout(idle.current); idle.current = setTimeout(() => rest.current(), 170); if (d.bars && Date.now() - ours.current > 700 && Math.abs(r.scrollTop - was.current) > 10) d.setBars(false); if (!d.bars || Math.abs(r.scrollTop - was.current) > 10) was.current = r.scrollTop; if (d.picked && !geo.phone) d.pick((p) => (p ? { ...p } : p)); };
  useEffect(() => () => clearTimeout(idle.current), []);
  const step = (dir: 1 | -1) => { if (dir > 0 ? ch + 1 >= flow.chapters.length : ch <= 0) { if (dir > 0) d.setPanel('end'); return; } if (dir > 0 && been.current) d.live.current?.turned(wordsIn(cut(chapter.blocks, been.current.a, { b: chapter.blocks.length - 1, o: 1e9 }))); been.current = null; want.current = dir > 0 ? { b: 0, o: 0 } : 'end'; if (!d.writing) d.setSlide('c'); setCh(ch + dir); };
  /* At the very end of a chapter, pulling on a little further opens the next one. */
  const pull = useRef<{ y: number; at: 1 | -1 | 0 } | null>(null), [ripe, setRipe] = useState(0);
  const pulls = { onTouchStart: (e: React.TouchEvent) => { const r = long.current; if (!r || writing || e.touches.length > 1) { pull.current = null; return; } pull.current = { y: e.touches[0].clientY, at: r.scrollTop + r.clientHeight >= r.scrollHeight - 2 ? 1 : r.scrollTop <= 1 && ch > 0 ? -1 : 0 }; }, onTouchMove: (e: React.TouchEvent) => { const p = pull.current; if (!p?.at) return; const far = (p.y - e.touches[0].clientY) * p.at > 110 ? p.at : 0; if (far !== ripe) setRipe(far); }, onTouchEnd: () => { const go = ripe; pull.current = null; setRipe(0); if (go && (go < 0 || ch + 1 < flow.chapters.length)) step(go as 1 | -1); }, onTouchCancel: () => { pull.current = null; setRipe(0); } };

  useLayoutEffect(() => { if (!laid.v || !flowEl.current) return; if (scroll) { setHere(lookHere()); return; } const s = sheet(); setHere({ a: s.first(laid.page), z: laid.page + 1 < laid.pages ? s.first(laid.page + 1) : null }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [laid]);

  /* ----- keeping the place ----- */
  const endFrac = here.z ? fraction(flow, w8, { ch, ...here.z }) : ch + 1 < flow.chapters.length ? w8.before[ch + 1] / w8.total : 1;
  useEffect(() => { if (!laid.v) return; const t = setTimeout(() => { const w = want.current; if (w !== 'end') savePlace(book.id, { ch, b: w.b, o: w.o }, endFrac); }, 350); return () => clearTimeout(t); }, [laid.v, laid.page, ch, endFrac, book.id]);

  /* ----- turning ----- */
  const rows = Math.round(geo.pageH / geo.lh), BAND = 4, bands = Math.ceil(rows / BAND);
  const turn = useCallback((dir: 1 | -1) => {
    const { laid, ch, geo } = L.current, n = laid.page + dir; d.pick(null); getSelection()?.removeAllRanges();
    if (scroll) { const r = long.current; if (!r) return; const room = dir > 0 ? r.scrollHeight - r.clientHeight - r.scrollTop : r.scrollTop; if (room > 6) place1(r.scrollTop + dir * Math.min(room, r.clientHeight - geo.lh * 2.4), true); else step(dir); return; }
    if (reading.ruler && band + dir >= 0 && band + dir < bands) { setBand(band + dir); return; }
    const words = () => (here.z && here.z.b >= here.a.b ? wordsIn(cut(chapter.blocks, here.a, here.z)) : wordsIn(chapter.blocks.slice(here.a.b).map((b) => b.x).join(' ')));
    const go = (f: () => void) => { if (dir > 0) d.live.current?.turned(words()); if (reading.ruler) setBand(dir > 0 ? 0 : bands - 1); if (!d.writing) d.setSlide('c'); lift(dir, reading.turn, () => { if (paperEl.current) paperEl.current.style.translate = ''; f(); }, paperEl.current); };
    if (n >= 0 && n < laid.pages) { want.current = new Sheet(flowEl.current!, geo).first(n); go(() => setLaid((l) => ({ ...l, page: n }))); }
    else if (dir > 0 && ch + 1 < flow.chapters.length) { want.current = { b: 0, o: 0 }; go(() => setCh(ch + 1)); }
    else if (dir < 0 && ch > 0) { want.current = 'end'; go(() => setCh(ch - 1)); }
    else if (dir > 0) d.setPanel('end');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reading.turn, reading.ruler, band, bands, flow, here, chapter, d.writing, scroll]);
  const to = useCallback((p: Pos, end?: P) => {
    if (isPage(p)) return; const c = Math.min(flow.chapters.length - 1, Math.max(0, p.ch)); want.current = { b: p.b, o: p.o }; high.current = 0.25; d.setPanel(null); if (end) { setGlow({ ch: c, from: { b: p.b, o: p.o }, to: end }); }
    lift(1, false, () => { if (c !== L.current.ch) setCh(c); else again(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, again]);
  useEffect(() => { if (!glow || glow.hold) return; const t = setTimeout(() => setGlow(null), 2600); return () => clearTimeout(t); }, [glow]);
  useEffect(() => { if (!jump || !laid.v) return; const m = get('marks', jump); if (m && 'ch' in m.a) setGlow({ ch: m.a.ch, from: m.a, to: m.to ?? { b: m.a.b, o: m.a.o + 1 } }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [jump, laid.v > 0]);

  /* ----- what is on this page ----- */
  const c0 = laid.page * geo.cols, pitch = geo.colW + geo.gap, shown = (c: number) => c >= c0 && c < c0 + geo.cols, onPaper = (r: R & { col: number }): R => ({ x: geo.xs[r.col - c0] + r.x - r.col * pitch, y: geo.top + r.y, w: r.w, h: r.h });
  const { items, ranges, notes } = useMemo(() => place(spots, laid.page, geo), [spots, laid.page, geo]), inView = useMemo(() => items.filter((i) => { if (offEdge(i, geo)) return false; if (!scroll) return true; const b = boxOf(i.strokes); return i.y + b.y1 * i.k > win.y - 20 && i.y + b.y0 * i.k < win.y + win.h + 20; }), [items, geo, scroll, win]), near = useMemo(() => (scroll ? ranges.filter((r) => r.ls.some((l) => l.y + l.h > win.y - 20 && l.y < win.y + win.h + 20)) : ranges), [ranges, scroll, win]);
  const glowing = useMemo(() => { if (!glow || glow.ch !== ch || !laid.v || !flowEl.current) return []; return lines(sheet().range(glow.from, glow.to).filter((r) => shown(r.col)).map(onPaper)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [glow, laid, ch]);
  const under = (g: CanvasRenderingContext2D) => { for (const { m, ls } of near) if (isUnder(m.style)) drawRange(g, 'highlight', ls, markColor(m), m.id, geo.k, look.paper, look.dark); if (glowing.length) drawRange(g, 'highlight', glowing, theme.ui.lamp, 'glow', geo.k, look.paper, look.dark); };
  const over = (g: CanvasRenderingContext2D) => { for (const { m, ls } of near) if (!isUnder(m.style)) drawRange(g, m.style!, ls, markColor(m), m.id, geo.k, look.paper, look.dark); };

  /* ----- handwriting ----- */
  const lastInk = useRef<{ id: Id; t: number; page: string } | null>(null), pageKey = `${ch}.${laid.page}`;
  const anchor = (x0: number, x1: number, y0: number, y1: number): { a: Mark['a']; x: number; y: number } | null => {
    const s = sheet(), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, i = geo.cols === 2 && mx > geo.xs[0] + geo.colW + geo.gap / 2 ? 1 : 0, col = Math.min(c0 + i, laid.pages * geo.cols - 1), Lx = geo.xs[i], Rx = Lx + geo.colW, side = x1 < Lx + 6 ? 'l' : x0 > Rx - 6 ? 'r' : undefined;
    const p = s.at(col, side === 'r' ? 0 : (side ? 0 : mx - Lx) + col * pitch, my - geo.top) ?? (col > c0 ? s.at(c0, 0, my - geo.top) : null); if (!p) return null; const o = side ? s.head({ ...p.line, b: p.b }, col) : p.o, c = s.char(p.b, o); if (!c) return null;
    return { a: { ch, b: p.b, o, ...(side && { side }), ...(chapter.blocks[p.b]?.cfi && { cfi: chapter.blocks[p.b].cfi }) }, x: side === 'l' ? Lx : side === 'r' ? Rx : geo.xs[Math.max(0, c.col - c0)] + c.x - c.col * pitch, y: geo.top + c.y };
  };
  const rangeAt = (ax: number, ay: number, bx: number, by: number): { from: P; to: P } | null => { const s = sheet(), i = geo.cols === 2 && (ax + bx) / 2 > geo.xs[0] + geo.colW + geo.gap / 2 ? 1 : 0, col = c0 + i, X = (x: number) => x - geo.xs[i] + col * pitch, a = s.at(col, X(ax), ay - geo.top), z = s.at(col, X(bx), by - geo.top); if (!a || !z) return null; let from: P = { b: a.b, o: a.o }, to: P = { b: z.b, o: z.o }; if (from.b > to.b || (from.b === to.b && from.o > to.o)) [from, to] = [to, from]; if (from.b === to.b) { const [p, q] = wholeWords(chapter.blocks[from.b].x, from.o, Math.max(from.o + 1, to.o)); from = { b: from.b, o: p }; to = { b: to.b, o: q }; } return { from, to }; };
  const describe = (from: P, to: P): Pick<Picked, 'text' | 'a' | 'to' | 'before' | 'after' | 'where'> => ({ text: cut(chapter.blocks, from, to), a: { ch, b: from.b, o: from.o, ...(chapter.blocks[from.b]?.cfi && { cfi: chapter.blocks[from.b].cfi }) }, to, before: chapter.blocks[from.b]?.x.slice(Math.max(0, from.o - 24), from.o), after: chapter.blocks[to.b]?.x.slice(to.o, to.o + 24), where: chapter.title });
  const onStroke = (s: Stroke) => {
    const snap = ink.snap && guess(s, { lh: geo.lh, near: (x, y) => { const i = geo.cols === 2 && x > geo.xs[0] + geo.colW + geo.gap / 2 ? 1 : 0; if (x < geo.xs[i] - 8 || x > geo.xs[i] + geo.colW + 8) return null; const l = sheet().near(c0 + i, y - geo.top); return l && { x: geo.xs[i] + l.x - (c0 + i) * pitch, y: geo.top + l.y, w: l.w, h: l.h }; } });
    if (snap) { const r = rangeAt(...snap.span); if (r) { const q = describe(r.from, r.to); if (q.text.trim().length > 1) { d.hist.run([], () => put('marks', { book: book.id, kind: 'range', style: snap.style as RangeStyle, color: s.color, ...q, where: undefined } as never)); note('mark', book.id); lastInk.current = null; return; } } }
    const b = boxOf([s]), last = lastInk.current, was = last && last.page === pageKey && Date.now() - last.t < 1600 && items.find((i) => i.id === last.id), m = was && get('marks', was.id);
    if (was && m) { const q = boxOf(was.strokes), gap = geo.lh * 1.6, close = b.x0 < q.x1 * was.k + was.x + gap && b.x1 > q.x0 * was.k + was.x - gap && b.y0 < q.y1 * was.k + was.y + gap && b.y1 > q.y0 * was.k + was.y - gap; if (close) { d.hist.run([m.id], () => patch('marks', m.id, { strokes: [...(m.strokes ?? []), shift(s, -was.x, -was.y, 1 / was.k)] })); last!.t = Date.now(); return; } }
    const at = anchor(b.x0, b.x1, b.y0, b.y1); if (!at) return; const made = d.hist.run([], () => put('marks', { book: book.id, kind: 'ink', a: at.a, strokes: [shift(s, -at.x, -at.y, 1 / geo.k)] })); lastInk.current = { id: made.id, t: Date.now(), page: pageKey }; note('mark', book.id);
  };
  const onEdit = (e: Map<Id, Stroke[]>) => { d.hist.run([...e.keys()], () => e.forEach((strokes, id) => { if (strokes.length) patch('marks', id, { strokes }); else drop('marks', id); })); };
  const onTextAt = (x: number, y: number) => { const at = anchor(x - 1, x + 1, y - 4, y + 4); if (!at) return; const m = d.hist.run([], () => put('marks', { book: book.id, kind: 'note', a: at.a, note: '', noteKind: 'note', spot: [round((x - at.x) / geo.k), round((y - at.y) / geo.k) - 12], size: 17, color: colorFor(ink, 'pencil') })); d.setNoting(m); };
  const scene = () => ({ book, flow, ch, page: laid.page, geo, look, marks: d.marks, el: flowEl.current!, bare: view === 'original' }), printed = () => (scroll ? { ...scene(), geo: geometry(size.w, size.h, { ...reading, flow: 'pages' }, writing), at: here.a } : scene());
  const onClip = async (loop: V[]) => { const { clipFlow } = await import('./clip'), r = await clipFlow(scene(), loop); if (r) d.pick(r); };

  /* ----- fingers, keys, selection ----- */
  const hands = useHands({ d, geo, stage, paper: paperEl, long: scroll ? long : undefined, turn, resize: (k) => d.setReading({ size: Math.round(Math.max(14, Math.min(34, reading.size * k))) }), hit: (x, y) => { for (const { m, ls } of ranges) for (const l of ls) if (x > l.x - 3 && x < l.x + l.w + 3 && y > l.y - 2 && y < l.y + l.h + 4) { d.pick({ mark: m.id, text: m.text ?? '', a: m.a, to: m.to, box: l, where: chapter.title }); return true; } return false; } });
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>; const read = () => {
      const s = getSelection(), f = flowEl.current; if (!f || writing) return; if (!s || s.isCollapsed || !s.rangeCount) { d.pick((p) => (p && !p.mark && !hands.onBar.current && !('clip' in p) ? null : p)); return; }
      const r = s.getRangeAt(0); if (!f.contains(r.startContainer) && !f.contains(r.endContainer)) return; const a = placeOf(r.startContainer, r.startOffset) ?? here.a, z = placeOf(r.endContainer, r.endOffset) ?? { b: chapter.blocks.length - 1, o: chapter.blocks[chapter.blocks.length - 1].x.length }; if (a.b > z.b || (a.b === z.b && a.o >= z.o)) return;
      let from: P = a, to: P = z; const lead = /^\s*/.exec(chapter.blocks[from.b]?.x.slice(from.o) ?? '')![0].length; from = { b: from.b, o: from.o + lead }; if (to.o === 0 && to.b > from.b) to = { b: to.b - 1, o: chapter.blocks[to.b - 1].x.length }; const A = chapter.blocks[from.b].x, Z = chapter.blocks[to.b].x; from = { b: from.b, o: wholeWords(A, from.o, from.b === to.b ? Math.max(from.o + 1, to.o) : A.length)[0] }; to = { b: to.b, o: wholeWords(Z, from.b === to.b ? from.o : 0, to.o)[1] }; const q = describe(from, to); if (!q.text.trim()) return;
      const ls = lines(sheet().range(from, to).filter((x) => shown(x.col)).map(onPaper)); if (!ls.length) return; const x0 = Math.min(...ls.map((l) => l.x)), y0 = Math.min(...ls.map((l) => l.y)), x1 = Math.max(...ls.map((l) => l.x + l.w)), y1 = Math.max(...ls.map((l) => l.y + l.h)); d.pick({ ...q, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } });
    };
    const on = () => { clearTimeout(t); t = setTimeout(read, 140); }; document.addEventListener('selectionchange', on); return () => { clearTimeout(t); document.removeEventListener('selectionchange', on); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter, here, laid, writing, geo]);
  useKeys({ ...(scroll && { ArrowDown: () => { if (long.current) long.current.scrollTop += geo.lh * 3; }, ArrowUp: () => { if (long.current) long.current.scrollTop -= geo.lh * 3; } }), ArrowRight: () => turn(1), ArrowLeft: () => turn(-1), PageDown: () => turn(1), PageUp: () => turn(-1), ' ': (e) => { e.preventDefault(); turn(1); } });

  /* ----- for the bars and the voice ----- */
  const engine: Engine = {
    kind: 'flow', here: { ch, ...here.a }, chapter: chapter.title, folio: scroll ? `${Math.round(endFrac * 100)}%` : `${laid.page + 1} of ${laid.pages}`, folioLong: scroll ? `${chapter.title}, ${Math.round(endFrac * 100)}% of the book` : `Page ${laid.page + 1} of ${laid.pages} in ${chapter.title}`, frac: fraction(flow, w8, { ch, ...here.a }), page: laid.page, pages: laid.pages, atStart: ch === 0 && (scroll ? !here.a.b && !here.a.o : laid.page === 0), atEnd: ch === flow.chapters.length - 1 && (scroll ? !here.z : laid.page === laid.pages - 1),
    turn, to, toFrac: (f) => { let t = f * w8.total, c = 0; while (c < flow.chapters.length - 1 && w8.before[c + 1] <= t) c++; t -= w8.before[c]; let b = 0; const bl = flow.chapters[c].blocks; while (b < bl.length - 1 && t > bl[b].x.length) { t -= bl[b].x.length + 1; b++; } to({ ch: c, b, o: Math.max(0, Math.min(bl[b]?.x.length ?? 0, Math.round(t))) }); },
    fracLabel: (f) => { let c = 0; while (c < flow.chapters.length - 1 && w8.before[c + 1] <= f * w8.total) c++; return flow.chapters[c].title; },
    toc: flow.chapters.map((c, i) => ({ title: c.title, pos: { ch: i, b: 0, o: 0 }, depth: 0 })), tocAt: ch,
    find: async (q) => { const n = q.trim().toLowerCase().replace(/['’]/g, '’'), out: Hit[] = []; if (n.length < 2) return out; for (let i = 0; i < flow.chapters.length && out.length < 200; i++) flow.chapters[i].blocks.forEach((b, j) => { const x = b.x.toLowerCase().replace(/['’]/g, '’'); for (let k = x.indexOf(n); k >= 0 && out.length < 200; k = x.indexOf(n, k + n.length)) { const a = Math.max(0, k - 46); out.push({ text: (a ? '…' : '') + b.x.slice(a, k + n.length + 60), at: k - a + (a ? 1 : 0), len: n.length, where: flow.chapters[i].title, pos: { ch: i, b: j, o: k }, to: { b: j, o: k + n.length } }); } }); return out; },
    passage: async () => ({ text: here.z && (here.z.b > here.a.b || here.z.o > here.a.o) ? cut(chapter.blocks, here.a, here.z) : cut(chapter.blocks, here.a, { b: chapter.blocks.length - 1, o: 1e9 }), where: chapter.title, pos: { ch, ...here.a } }),
    until: here.z ? { ch, ...here.z } : undefined,
    exportAs: async (how, tell) => { const { exportFlow } = await import('./clip'); await exportFlow(how, { ...printed(), bare: false }, tell); },
    reel: { ...voiceLines, first: { ch, ...here.a }, heard: book.heard && !isPage(book.heard) ? book.heard : undefined, keep: (p) => patch('books', book.id, { heard: p }), show: (l: Line | null) => { if (!l) { setGlow(null); return; } setGlow({ ch: l.from.ch, from: l.from, to: l.to, hold: true }); if (scroll) { if (l.from.ch !== L.current.ch) { want.current = { b: l.from.b, o: l.from.o }; high.current = 0.3; setCh(l.from.ch); return; } const r = long.current, at = r && flowEl.current && new Sheet(flowEl.current, L.current.geo).char(l.from.b, l.from.o); if (!r || !at) return; const y = L.current.geo.top + at.y - down(); if (y < r.clientHeight * 0.1 || y > r.clientHeight * 0.6) place1(r.scrollTop + y - r.clientHeight * 0.3, true); return; }
      const { ch: c, laid: q, geo: g } = L.current, s = l.from.ch === c && flowEl.current ? new Sheet(flowEl.current, g) : null; if (!s || s.pageOf(l.from.b, l.from.o) !== q.page) { want.current = { b: l.from.b, o: l.from.o }; lift(1, reading.turn, () => { if (l.from.ch !== c) setCh(l.from.ch); else again(); }); } } },
  };
  const css = { ...paperVars(look, theme), '--fs': geo.font + 'px', '--lh': geo.lh + 'px', '--face': `"${reading.face}"`, '--extra': geo.extra + 'px' } as CSSProperties;
  const slide = geo.phone ? { l: 0, c: -geo.extra, r: -geo.extra * 2 }[d.slide] : 0, winW = geo.cols * geo.colW + (geo.cols - 1) * geo.gap;
  const under1 = near.some((r) => isUnder(r.m.style)) || glowing.length ? under : undefined, over1 = near.some((r) => !isUnder(r.m.style)) ? over : undefined;
  const paper = <div ref={paperEl} className={cx('sheet-paper', geo.phone ? 'full' : 'laid', geo.cols === 2 && 'spread', look.dark && 'night', (geo.openL || d.slide === 'l') && 'open-l', (geo.openR || d.slide === 'r') && 'open-r')} style={{ width: geo.paperW, height: geo.paperH, transform: slide ? `translateX(${slide}px)` : undefined }}>
      <i className="rule-l" style={{ left: geo.xs[0] - geo.font * 0.62 }} aria-hidden /><i className="rule-r" style={{ left: geo.xs[geo.cols - 1] + geo.colW + geo.font * 0.62 }} aria-hidden />
      {size.w > 40 && <InkLayer w={geo.paperW} h={geo.paperH} items={inView} writing={writing} tool={ink.tool} paper={look.paper} dark={look.dark} unit={geo.k} win={scroll ? win : undefined} pageKey={pageKey} hide={view === 'original'} under={under1} over={over1} onStroke={onStroke} onEdit={onEdit} onTextAt={onTextAt} onClip={onClip} onTwo={hands.two}>
        <div className="flow-window" style={{ left: geo.xs[0] - 8, top: geo.top, width: winW + 16, height: geo.pageH + 8 }}>
          <div ref={flowEl} className={cx('flow', reading.justify && 'justify', book.kind === 'poem' && 'poem')} lang={flow.lang} style={scroll ? { width: winW, transform: 'translateX(8px)' } : { width: winW, height: geo.pageH, columnWidth: geo.colW, columnGap: geo.gap, transform: `translateX(${8 - laid.page * geo.step}px)` }}><FlowText chapter={chapter} title={!chapter.title.endsWith(', continued')} onImage={again} /></div>
        </div>
        {view !== 'original' && <MarginNotes notes={notes} items={items} geo={geo} d={d} paper={look.paper} />}
        {reading.ruler && !writing && !scroll && <><i className="dim" style={{ top: 0, height: geo.top + band * BAND * geo.lh - 4 }} /><i className="dim" style={{ top: geo.top + (band + 1) * BAND * geo.lh + 4, bottom: 0 }} /></>}
      </InkLayer>}
      {reading.pageNumbers && !scroll && <><span className="folio folio-l" style={{ left: geo.xs[0], maxWidth: geo.colW * 0.7 }} aria-hidden>{chapter.title}</span><span className="folio folio-r" style={{ right: geo.mr }} aria-hidden>{laid.page + 1} of {laid.pages}</span></>}
      {view !== 'original' && <Flags notes={notes} items={items} geo={geo} d={d} />}
    </div>;
  const next = flow.chapters[ch + 1], prev = flow.chapters[ch - 1]; useTwoFingers(long, scroll);
  return <Shell d={d} e={engine} hands={hands} geo={geo} css={css} stage={stage} dark={look.dark}>
    {!scroll ? paper : <><div ref={long} className="flow-scroll" onScroll={onLong} {...pulls}>
      {prev && <button type="button" data-live className="scroll-on scroll-up" onClick={() => step(-1)}><small>{ripe < 0 ? 'Let go to go back to' : 'Before this'}</small><b>{prev.title}</b></button>}
      {paper}
      <button type="button" data-live className="scroll-on" onClick={() => step(1)}>{next ? <><small>{ripe > 0 ? 'Let go to open' : 'Next'}</small><b>{next.title}</b></> : <b>That was the last page</b>}</button>
    </div>{reading.pageNumbers && geo.phone && <span className="folio-long" aria-hidden>{engine.folio}</span>}</>}
  </Shell>;
}
const parsePlace = (j: string): { ch: number; b: number; o: number } | null => { const m = /^p(\d+)x(\d+)x(\d+)$/.exec(j); return m ? { ch: +m[1], b: +m[2], o: +m[3] } : null; };
