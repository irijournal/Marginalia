'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { drop, get, patch, put, usePrefs } from '../lib/store';
import { loadFile } from '../lib/books';
import { openPdf, pdfjs } from '../lib/pdf';
import { wordsIn } from '../lib/flow';
import { note } from '../lib/life';
import { readingPaper } from '../lib/themes';
import { isPage, type Book, type Id, type Mark, type Pos, type RangeStyle, type Stroke } from '../lib/types';
import { InkLayer, colorFor, type Placed } from '../ink/InkLayer';
import { boxOf, round, shift, type V } from '../ink/strokes';
import { drawRange, isUnder, type R } from '../ink/marks';
import { cx, useKeys, useSize, useTheme } from '../ui/kit';
import { Away, Waiting } from './Away';
import { Shell } from './Shell';
import { Flags, MarginNotes, offEdge, type NoteSpot } from './Margins';
import { lift } from './FlowReader';
import { markColor, savePlace, useDesk, type Engine, type Picked } from './desk';
import { useHands, useTwoFingers, type Cam } from './hands';
import { wholeWords } from './layout';
import { paperVars } from './look';
import { Pages, clean, lineNear, offsetAt, rectsOf, type Frame, type Link, type PageText, type Size } from './pages';
import { guess } from './snap';
import type { Line } from './voice';

const MAX = 5;
/** Opens the file itself. Nothing is ever written back into it. */
export function PdfReader({ book, jump }: { book: Book; jump?: string }) {
  const [open, setOpen] = useState<{ pages: Pages; frames: [Frame, Frame] | null; first: number } | null>(null), [err, setErr] = useState('');
  useEffect(() => {
    let off = false, p: Pages | null = null;
    (async () => {
      const doc = await openPdf(await loadFile(book)); p = new Pages(doc, Math.min(innerWidth, innerHeight) < 760); if (off) { p.close(); return; }
      const m = jump ? get('marks', jump) : undefined, at = m && 'page' in m.a ? m.a.page : /^p(\d+)$/.exec(jump ?? '') ? +jump!.slice(1) : isPage(book.pos) ? book.pos.page : 1, first = Math.max(1, Math.min(doc.numPages, at));
      const [frames] = await Promise.all([p.frames().catch(() => null), p.size(first), doc.getPageLabels().then((l) => { p!.labels = l; }).catch(() => {})]); if (!off) setOpen({ pages: p, frames, first });
    })().catch((e) => { if (!off) setErr((e as Error).message || 'This PDF could not be opened.'); });
    return () => { off = true; p?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);
  if (err) return <Away title={`${book.title} could not be opened`} text={err} />;
  return open ? <Printed book={book} jump={jump} {...open} /> : <Waiting book={book} />;
}

/* ---------- where everything sits ---------- */
export type PGeo = { phone: boolean; cols: 1 | 2; shown: number[]; sizes: Size[]; k0: number; k: number; px: number[]; py: number[]; paperW: number; paperH: number; xs: number[]; colW: number; ml: number; mr: number; extra: number; extraR: number; openL: boolean; openR: boolean; font: number; home: number; scroll?: boolean };
const PAD = 11, GAP = 18;
function lay(W: number, H: number, o: { phone: boolean; shown: number[]; sizes: Size[]; frames: [Frame, Frame] | null; trim: boolean; z: number; openL: boolean; openR: boolean; need: { l: number; r: number } }): PGeo {
  const { shown, sizes, z } = o, tall = Math.max(...sizes.map((s) => s.h)), body = shown.map((n, i) => { const f = o.frames?.[n % 2]; return f && Math.abs(f.w - sizes[i].w) < 3 ? { x0: Math.max(0, f.x0 - PAD), x1: Math.min(sizes[i].w, f.x1 + PAD) } : { x0: 0, x1: sizes[i].w }; });
  if (o.phone) {
    const s = sizes[0], { x0, x1 } = o.trim ? body[0] : { x0: 0, x1: s.w }, k0 = W / (x1 - x0), k = k0 * z, EL = Math.max(20 / k0, 124 / k0 - x0, o.need.l + 8), ER = Math.max(20 / k0, 124 / k0 - (s.w - x1), o.need.r + 8), paperH = Math.max(s.h * k, H * z);
    return { phone: true, cols: 1, shown, sizes, k0, k, px: [EL * k], py: [(paperH - s.h * k) * 0.46], paperW: (EL + s.w + ER) * k, paperH, xs: [(EL + x0) * k], colW: (x1 - x0) * k, ml: (EL + x0) * k, mr: (ER + s.w - x1) * k, extra: (EL + x0) * k, extraR: (ER + s.w - x1) * k, openL: false, openR: false, font: 15 * z, home: -(EL + x0) * k };
  }
  const sum = sizes.reduce((n, s) => n + s.w, 0), eL = o.openL ? 158 : 0, eR = o.openR ? 158 : 0, k0 = Math.max(0.2, Math.min((H - 40) / tall, (W - 40 - eL - eR) / sum, 2.6)), k = k0 * z, px: number[] = []; let x = eL * z; for (const s of sizes) { px.push(x); x += s.w * k; } const last = sizes.length - 1, xs = px.map((p, i) => p + body[i].x0 * k), colW = (body[last].x1 - body[last].x0) * k, paperW = x + eR * z;
  return { phone: false, cols: sizes.length === 2 ? 2 : 1, shown, sizes, k0, k, px, py: sizes.map((s) => ((tall - s.h) / 2) * k), paperW, paperH: tall * k, xs, colW, ml: xs[0], mr: paperW - xs[last] - colW, extra: 0, extraR: 0, openL: o.openL, openR: o.openR, font: 15 * z, home: 0 };
}
/** The same pages, one under another on a single long strip. */
type Pile = Omit<PGeo, 'shown' | 'sizes' | 'py'> & { tops: number[]; left: number };
function pile(W: number, H: number, o: { phone: boolean; count: number; ask: (p: number) => Size; w: number; frames: [Frame, Frame] | null; trim: boolean; z: number; openL: boolean; openR: boolean; need: { l: number; r: number } }): Pile {
  const { w, z, phone } = o, fs = phone && o.trim && o.frames?.every((f) => Math.abs(f.w - w) < 3) ? o.frames : null, x0 = fs ? Math.max(0, Math.min(fs[0].x0, fs[1].x0) - PAD) : 0, x1 = fs ? Math.min(w, Math.max(fs[0].x1, fs[1].x1) + PAD) : w, eL = o.openL ? 158 : 0, eR = o.openR ? 158 : 0, k0 = phone ? W / (x1 - x0) : Math.max(0.2, Math.min((W - 60 - eL - eR) / w, 1.6)), k = k0 * z;
  const EL = phone ? Math.max(20 / k0, 124 / k0 - x0, o.need.l + 8) * k : eL * z, ER = phone ? Math.max(20 / k0, 124 / k0 - (w - x1), o.need.r + 8) * k : eR * z, tops: number[] = []; let y = (phone ? 44 : 0) * z; for (let p = 1; p <= o.count; p++) { tops.push(y); y += o.ask(p).h * k + GAP * z; }
  return { scroll: true, phone, cols: 1, k0, k, px: [EL], left: EL, tops, paperW: EL + w * k + ER, paperH: Math.max(y + (phone ? 76 : 0), H), xs: [EL + x0 * k], colW: (x1 - x0) * k, ml: EL + x0 * k, mr: ER + (w - x1) * k, extra: phone ? EL + x0 * k : 0, extraR: phone ? ER + (w - x1) * k : 0, openL: !phone && o.openL, openR: !phone && o.openR, font: 15 * z, home: phone ? -(EL + x0 * k) : 0 };
}
/** What belongs on the pages in view: handwriting, marks on words, and notes. */
export function placePdf(marks: Mark[], geo: Pick<PGeo, 'cols' | 'shown' | 'sizes' | 'k' | 'px' | 'py' | 'xs' | 'colW'>): { items: Placed[]; ranges: { m: Mark; ls: R[] }[]; notes: NoteSpot[] } {
  const items: Placed[] = [], ranges: { m: Mark; ls: R[] }[] = [], notes: NoteSpot[] = [], { k } = geo;
  for (const m of marks) {
    if (m.kind === 'bookmark' || !('page' in m.a)) continue; const i = geo.shown.indexOf(m.a.page); if (i < 0) continue; let x = geo.px[i]; const y = geo.py[i], w = geo.sizes[i].w, ls = (m.rects ?? []).map((r) => ({ x: x + r[0] * k, y: y + r[1] * k, w: r[2] * k, h: r[3] * k }));
    if (m.kind === 'range' && ls.length) ranges.push({ m, ls });
    if (m.kind === 'ink' && m.strokes?.length) { if (geo.cols === 2) { const b = boxOf(m.strokes); if (!i && b.x0 > w - 2) x = geo.px[0] - (b.x1 + 12) * k; else if (i && b.x1 < 2) x = geo.px[1] + (w + 12 - b.x0) * k; } items.push({ id: m.id, strokes: m.strokes, x, y, k }); }
    if (m.kind === 'note' || (m.kind === 'range' && m.note)) { if (m.spot) notes.push({ m, typed: true, x: x + m.spot[0] * k, y: y + m.spot[1] * k, side: 'l' }); else notes.push({ m, x: 0, y: (ls[0]?.y ?? y + 20) + (m.dy ?? 0) * k, side: geo.cols === 2 && !i ? 'l' : 'r' }); }
  }
  return { items, ranges, notes };
}

function Printed({ book, pages, frames, first, jump }: { book: Book; pages: Pages; frames: [Frame, Frame] | null; first: number; jump?: string }) {
  const d = useDesk(book), theme = useTheme(), { reading, writing, view } = d, ink = usePrefs().ink, [stage, size] = useSize<HTMLDivElement>(), paperEl = useRef<HTMLDivElement>(null), W = size.w || 390, H = size.h || 700, phone = W < 760, N = pages.count, look = readingPaper(reading.paper, theme);
  const [n, setN] = useState(first), [seen, setSeen] = useState(0), [texts, setTexts] = useState<Record<number, PageText>>({}), [toc, setToc] = useState<Engine['toc']>([]), [cam, setCam] = useState<{ z: number; x: number | null; y: number | null; raw?: boolean }>({ z: 1, x: null, y: null }), [glow, setGlow] = useState<{ n: number; a?: number; z?: number; rects?: number[][]; hold?: boolean } | null>(null);
  const ask = (p: number) => pages.known(p) ?? pages.known(first) ?? { w: 595, h: 842 }, openL = !phone && (reading.left || writing), openR = !phone && (reading.right || writing);

  /* ----- one page, or two side by side ----- */
  const pair = useCallback((p: number): number[] => { const start = N >= 40 ? (p % 2 ? p - 1 : p) : p % 2 ? p : p - 1; return start < 1 ? [1] : start + 1 > N ? [start] : [start, start + 1]; }, [N]);
  const flow = reading.flow === 'scroll', long = useRef<HTMLDivElement>(null), [win, setWin] = useState({ y: 0, h: 0 }), whole = useMemo(() => { let l = 0, r = 0; if (flow) for (const m of d.marks) if (m.strokes?.length && 'page' in m.a) { const b = boxOf(m.strokes); l = Math.max(l, -b.x0); r = Math.max(r, b.x1 - ask(m.a.page).w); } return { l: Math.min(l, 260), r: Math.min(r, 260) }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [flow, d.marks]);
  const strip = useMemo(() => (flow ? pile(W, H, { phone, count: N, ask, w: ask(first).w, frames, trim: reading.trim !== false, z: cam.z, openL, openR, need: whole }) : null), /* eslint-disable-next-line react-hooks/exhaustive-deps */ [flow, W, H, phone, N, frames, reading.trim, cam.z, openL, openR, whole, seen]);
  const two = useMemo(() => { if (flow || phone || reading.spread === 'one' || N < 2) return false; const s = ask(n), one = Math.min((H - 40) / s.h, (W - 40) / s.w), both = Math.min((H - 40) / s.h, (W - 40) / (s.w * 2)); return reading.spread === 'two' || (both >= one * 0.92 && both >= 0.72); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [flow, phone, reading.spread, N, W, H, seen]);
  const from = strip ? Math.max(1, strip.tops.findLastIndex((t) => t <= win.y) + 1) : 0, till = strip ? Math.min(from + 5, Math.max(from, strip.tops.findLastIndex((t) => t < win.y + win.h) + 1)) : 0, shown = useMemo(() => (from ? Array.from({ length: till - from + 1 }, (_, i) => from + i) : two ? pair(n) : [n]), [from, till, two, n, pair]), key = flow ? 'strip' : shown.join('-'), cur = flow ? n : shown[0], last = flow ? n : shown[shown.length - 1];
  const here = useMemo(() => d.marks.filter((m) => 'page' in m.a && shown.includes(m.a.page)), [d.marks, shown]);
  const need = useMemo(() => { let l = 0, r = 0; for (const m of here) if (m.strokes?.length && 'page' in m.a) { const b = boxOf(m.strokes); l = Math.max(l, -b.x0); r = Math.max(r, b.x1 - ask(m.a.page).w); } return { l: Math.min(l, 260), r: Math.min(r, 260) }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [here, seen]);
  const geo = useMemo((): PGeo => strip ? { ...strip, shown, sizes: shown.map(ask), px: shown.map(() => strip.left), py: shown.map((p) => strip.tops[p - 1]) } : lay(W, H, { phone, shown, sizes: shown.map(ask), frames, trim: reading.trim !== false, z: cam.z, openL, openR, need }), /* eslint-disable-next-line react-hooks/exhaustive-deps */ [strip, W, H, phone, shown, frames, reading.trim, cam.z, openL, openR, need, seen]);
  useEffect(() => { let off = false; const fresh = shown.some((p) => !pages.known(p)); void Promise.all(shown.map((p) => pages.size(p))).then(() => { if (!off && (fresh || !flow)) setSeen((s) => s + 1); }); void Promise.all(shown.map((p) => pages.text(p))).then((ts) => { if (!off) setTexts(Object.fromEntries(ts.map((t) => [t.n, t]))); }).catch(() => {}); return () => { off = true; }; }, [shown, pages, flow]);
  useEffect(() => { let off = false; void pages.outline().then((t) => { if (!off) setToc(t); }); return () => { off = true; }; }, [pages]);
  useEffect(() => { const t = setTimeout(() => savePlace(book.id, { page: cur }, last / N, N), 350); return () => clearTimeout(t); }, [book.id, cur, last, N]);

  /* ----- coming closer and moving about ----- */
  const clampX = (x: number) => (geo.paperW <= W ? (W - geo.paperW) / 2 : Math.min(0, Math.max(W - geo.paperW, x))), clampY = (y: number) => (geo.paperH <= H + 0.5 ? (H - geo.paperH) / 2 : Math.min(0, Math.max(H - geo.paperH, y)));
  const near = cam.z > 1.001, home = phone ? { l: 0, c: geo.home, r: W - geo.paperW }[d.slide] : (W - geo.paperW) / 2, pos = cam.raw ? { x: cam.x!, y: cam.y! } : { x: near ? clampX(cam.x ?? geo.home - (geo.colW - W) / 2) : home, y: clampY(cam.y ?? 0) };
  const at = `translate(${pos.x}px, ${pos.y}px)`, C = useRef({ geo, pos, cam, W, H, d }); C.current = { geo, pos, cam, W, H, d };
  const glideT = useRef<ReturnType<typeof setTimeout>>(undefined), glide = useCallback(() => { const p = paperEl.current; if (!p) return; p.classList.add('glide'); clearTimeout(glideT.current); glideT.current = setTimeout(() => p.classList.remove('glide'), 320); }, []);
  useLayoutEffect(() => { const p = paperEl.current; if (p && !flow) p.style.transform = at; });
  useEffect(() => { if (!cam.raw) return; const r = requestAnimationFrame(() => { glide(); setCam((c) => ({ ...c, raw: false })); }); return () => cancelAnimationFrame(r); }, [cam, glide]);

  /* ----- one long strip ----- */
  const S = useRef({ strip, n, near, texts, slide: d.slide }); S.current = { strip, n, near, texts, slide: d.slide };
  const hold = useRef({ page: first, off: -10 }), pend = useRef<{ x: number; mx: number } | null>(null), ours = useRef(0), was = useRef(0);
  const down = () => (long.current?.scrollTop ?? 0) - (paperEl.current?.offsetTop ?? 0), across = (s: 'l' | 'c' | 'r') => { const r = long.current, q = S.current.strip; return !r || !q ? 0 : s === 'l' ? 0 : s === 'r' ? q.paperW - r.clientWidth : -q.home; };
  const sheetAt = (y: number) => Math.max(1, S.current.strip!.tops.findLastIndex((t) => t <= y) + 1);
  const frame = (now = false) => { const r = long.current, q = S.current.strip; if (!r || !q) return; const v = r.clientHeight, y = Math.max(0, Math.round(down() - v * 0.35)), h = Math.max(1, Math.min(Math.round(v * 1.7), Math.round(q.paperH) - y)); setWin((w) => ((!now && Math.abs(w.y - y) < v * 0.25) || (w.y === y && w.h === h) ? w : { y, h })); };
  const seat = () => { const r = long.current, p = paperEl.current, q = S.current.strip; if (!r || !p || !q) return; p.style.transform = ''; ours.current = Date.now(); r.scrollTop = p.offsetTop + q.tops[hold.current.page - 1] + hold.current.off * q.k; if (pend.current) { r.scrollLeft = p.offsetLeft + pend.current.x * q.k - pend.current.mx; pend.current = null; } else if (!S.current.near) r.scrollLeft = across(S.current.slide); frame(true); };
  useLayoutEffect(() => { if (strip) seat(); else if (paperEl.current) paperEl.current.style.transformOrigin = ''; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [strip]);
  const onLong = () => { const r = long.current, q = S.current.strip; if (!r || !q) return; frame(); d.live.current?.stir(); const y = down(), p = sheetAt(y + r.clientHeight * 0.4), { n, texts } = S.current; hold.current = { page: p, off: (y - q.tops[p - 1]) / q.k }; if (p !== n) { if (p === n + 1 && texts[n]) d.live.current?.turned(wordsIn(texts[n].s)); setN(p); } if (d.bars && Date.now() - ours.current > 700 && Math.abs(r.scrollTop - was.current) > 10) d.setBars(false); if (!d.bars || Math.abs(r.scrollTop - was.current) > 10) was.current = r.scrollTop; if (d.picked && !phone) d.pick((q) => (q ? { ...q } : q)); };
  const roll = (y: number) => { ours.current = Date.now(); long.current?.scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  /** Changes the size while the point under the fingers stays under them. */
  const closer = useCallback((z: number, mx: number, my: number, dx = 0, dy = 0) => {
    const r = long.current, p = paperEl.current, q = S.current.strip, now = C.current.cam.z; if (!r || !p || !q) return; const to = z < 1.05 ? 1 : Math.min(MAX, z), Y = r.scrollTop + my - p.offsetTop, X = r.scrollLeft + mx - p.offsetLeft, page = sheetAt(Y); hold.current = { page, off: (Y - q.tops[page - 1]) / q.k - (my + dy) / (q.k0 * to) }; pend.current = to > 1 ? { x: X / q.k, mx: mx + dx } : null; if (to === now) seat(); else setCam({ z: to, x: null, y: null }); if (S.current.slide !== 'c') { slid.current = 'c'; d.setSlide('c'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const strips = useMemo((): Cam => { let base = { top: 0, left: 0, z: 1 }, live: { z: number; dx: number; dy: number; mx: number; my: number } | null = null, from = 0; return {
    free: () => ({ x: false, y: false }), start() { const r = long.current; base = { top: r?.scrollTop ?? 0, left: r?.scrollLeft ?? 0, z: C.current.cam.z }; live = null; from = 0; },
    move(dx, dy, scale, mx, my) { const r = long.current, p = paperEl.current; if (!r || !p) return; if (!from) { if (Math.abs(scale - 1) < 0.07) { r.scrollTop = base.top - dy; if (base.z > 1.01) r.scrollLeft = base.left - dx; return; } from = scale; r.scrollTop = base.top; r.scrollLeft = base.left; } const z = Math.max(0.86, Math.min(MAX, base.z * (scale / from))), s = z / base.z; live = { z, dx, dy, mx, my }; p.style.transformOrigin = `${base.left + mx - p.offsetLeft}px ${base.top + my - p.offsetTop}px`; p.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`; },
    end() { const l = live; live = null; if (l) closer(l.z, l.mx, l.my, l.dx, l.dy); },
  }; }, [closer]);
  useTwoFingers(long, flow);

  const slid = useRef(d.slide); useLayoutEffect(() => { if (slid.current === d.slide) return; slid.current = d.slide; if (flow) { long.current?.scrollTo({ left: across(d.slide), behavior: 'smooth' }); return; } glide(); if (near) setCam((c) => ({ ...c, x: d.slide === 'l' ? 0 : d.slide === 'r' ? -1e9 : null })); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [d.slide, near, glide, flow]);
  const turnRef = useRef<(dir: 1 | -1) => void>(() => {});
  const camera = useMemo((): Cam => {
    let base = { x: 0, y: 0, z: 1 }, live: typeof base | null = null, pinched = false; const soft = (v: number, lo: number, hi: number) => (v > hi ? hi + (v - hi) * 0.35 : v < lo ? lo + (v - lo) * 0.35 : v), free = () => { const { geo, W, H, cam } = C.current; return { x: cam.z > 1.01 && geo.paperW > W + 1, y: geo.paperH > H + 1 }; };
    return {
      free, start() { base = { ...C.current.pos, z: C.current.cam.z }; live = null; pinched = false; paperEl.current?.classList.remove('glide'); },
      move(dx, dy, scale, mx, my) {
        const { geo, W, H } = C.current, z = Math.max(0.86, Math.min(MAX, base.z * scale)), s = z / base.z, f = free(), solo = scale === 1 && !pinched; if (scale !== 1) pinched = true; let x = mx - (mx - base.x) * s + dx, y = my - (my - base.y) * s + dy; if (solo) { if (!f.x) x = base.x; if (!f.y) y = base.y; }
        const w = geo.paperW * s, h = geo.paperH * s; x = w <= W ? (W - w) / 2 + (x - (W - w) / 2) * 0.35 : soft(x, W - w, 0); y = h <= H + 1 ? (H - h) / 2 + (y - (H - h) / 2) * 0.35 : soft(y, H - h, 0); live = { x, y, z }; if (paperEl.current) paperEl.current.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      },
      end(vx, vy) {
        const l = live, { geo, W, H, d } = C.current; live = null; if (!l) return; const s = l.z / base.z, w = geo.paperW * s;
        if (l.z < 1.05) { let to: 'l' | 'c' | 'r' = 'c'; if (geo.phone && base.z < 1.01) { const spots = [['l', 0], ['c', geo.home], ['r', W - geo.paperW]] as const; to = [...spots].sort((a, b) => Math.abs(a[1] - l.x - vx * 120) - Math.abs(b[1] - l.x - vx * 120))[0][0]; } if (to !== d.slide) d.setSlide(to); glide(); if (base.z < 1.01) { setCam({ z: 1, x: null, y: l.y + vy * 160 }); if (paperEl.current && to === d.slide) paperEl.current.style.transform = `translate(${C.current.pos.x}px, ${l.y}px)`; } else setCam({ z: 1, x: null, y: null }); return; }
        const pull = l.x > 0 ? l.x : l.x < W - w ? l.x - (W - w) : 0; if (!pinched && Math.abs(pull) > 34 && !d.writing) { turnRef.current(pull > 0 ? -1 : 1); return; }
        if (Math.abs(vx) + Math.abs(vy) > 0.12 && !pinched) { glide(); setCam({ z: l.z, x: l.x + vx * 190, y: l.y + vy * 190 }); } else setCam({ z: l.z, x: l.x, y: l.y, raw: true }); if (d.slide !== 'c') { slid.current = 'c'; d.setSlide('c'); } void H;
      },
    };
  }, [glide]);
  const zoomTo = useCallback((z: number, mx?: number, my?: number) => { if (S.current.strip) { closer(z, mx ?? C.current.W / 2, my ?? C.current.H / 2); return; } const { cam, pos, W, H } = C.current, q = Math.max(1, Math.min(MAX, z)), s = q / cam.z, x = mx ?? W / 2, y = my ?? H / 2; if (q < 1.03) setCam({ z: 1, x: null, y: null }); else setCam({ z: q, x: x - (x - pos.x) * s, y: y - (y - pos.y) * s }); }, [closer]);
  useEffect(() => {
    const el = stage.current; if (!el) return; let pull = 0, then = 0; const on = (e: WheelEvent) => { if (S.current.strip && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); const { cam, geo, H, W } = C.current, r = el.getBoundingClientRect(), u = e.deltaMode === 1 ? 18 : 1; if (e.ctrlKey || e.metaKey) { zoomTo(cam.z * Math.exp(-e.deltaY * u * 0.0045), e.clientX - r.left, e.clientY - r.top); return; } const far = geo.paperH > H + 1 || geo.paperW > W + 1; if (far && (cam.z > 1 || geo.paperH > H + 1)) { setCam((c) => ({ ...c, raw: false, x: C.current.pos.x - (e.shiftKey ? e.deltaY : e.deltaX) * u, y: C.current.pos.y - (e.shiftKey ? 0 : e.deltaY) * u })); return; } const t = e.timeStamp; if (t - then < 420) return; pull += e.deltaY * u; if (Math.abs(pull) > 46) { turnRef.current(pull > 0 ? 1 : -1); pull = 0; then = t; } };
    el.addEventListener('wheel', on, { passive: false }); return () => el.removeEventListener('wheel', on);
  }, [stage, zoomTo]);

  /* ----- turning ----- */
  const turn = useCallback((dir: 1 | -1) => {
    if (flow) { const r = long.current; if (!r) return; d.pick(null); getSelection()?.removeAllRanges(); const room = dir > 0 ? r.scrollHeight - r.clientHeight - r.scrollTop : r.scrollTop; if (room > 6) roll(r.scrollTop + dir * Math.min(room, r.clientHeight * 0.86)); else if (dir > 0) d.setPanel('end'); return; }
    const to = dir > 0 ? last + 1 : shown[0] - 1; d.pick(null); getSelection()?.removeAllRanges(); if (to > N) { d.setPanel('end'); if (C.current.cam.z > 1) setCam((c) => ({ ...c })); return; } if (to < 1) { setCam((c) => ({ ...c })); return; }
    if (dir > 0) d.live.current?.turned(shown.reduce((n, p) => n + (texts[p] ? wordsIn(texts[p].s) : 0), 0)); if (!d.writing) { slid.current = 'c'; d.setSlide('c'); } paperEl.current?.classList.remove('glide');
    lift(dir, reading.turn, () => { if (paperEl.current) paperEl.current.style.translate = ''; setN(two ? pair(to)[0] : to); setCam((c) => ({ z: c.z, x: c.z > 1 ? C.current.pos.x : null, y: dir > 0 ? 0 : -1e9 })); }, paperEl.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, last, shown, N, texts, two, pair, reading.turn, d.writing]); turnRef.current = turn;
  const to = useCallback((p: Pos, end?: { b: number; o: number }) => { if (!isPage(p)) return; const q = Math.max(1, Math.min(N, p.page)); d.setPanel(null); setGlow(end ? { n: q, a: end.b, z: end.o } : null); if (flow) { hold.current = { page: q, off: -10 }; pend.current = null; setN(q); seat(); return; } setN(two ? pair(q)[0] : q); setCam((c) => (c.z > 1 ? { ...c, y: 0 } : { z: 1, x: null, y: null })); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [flow, N, two, pair]);
  useEffect(() => { if (!glow || glow.hold) return; const t = setTimeout(() => setGlow(null), 2800); return () => clearTimeout(t); }, [glow]);
  useEffect(() => { const m = jump ? get('marks', jump) : undefined; if (m && 'page' in m.a) setGlow({ n: m.a.page, rects: m.rects }); }, [jump]);

  /* ----- what is on these pages ----- */
  const { items, ranges, notes } = useMemo(() => placePdf(here, geo), [here, geo]), inView = useMemo(() => items.filter((i) => !offEdge(i, geo)), [items, geo]), onPaper = (p: number, r: R): R => { const i = shown.indexOf(p); return { x: geo.px[i] + r.x * geo.k, y: geo.py[i] + r.y * geo.k, w: r.w * geo.k, h: r.h * geo.k }; };
  const glowing = useMemo((): R[] => { if (!glow || !shown.includes(glow.n)) return []; const t = texts[glow.n], rs = glow.rects ? glow.rects.map(([x, y, w, h]) => ({ x, y, w, h })) : t && glow.a !== undefined ? rectsOf(t, glow.a, glow.z!) : []; return rs.map((r) => onPaper(glow.n, r)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [glow, texts, geo]);
  useEffect(() => { if (flow) { const y = (glowing[0]?.y ?? 0) - down(); if (glowing.length && (y < 70 || y > H - 170)) roll((paperEl.current?.offsetTop ?? 0) + glowing[0].y - H * 0.3); return; } if (!glowing.length || geo.paperH <= H + 1) return; const y = glowing[0].y + pos.y; if (y < 60 || y > H - 120) { glide(); setCam((c) => ({ ...c, raw: false, y: H * 0.35 - glowing[0].y })); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [glowing]);
  const under = (g: CanvasRenderingContext2D) => { for (const { m, ls } of ranges) if (isUnder(m.style)) drawRange(g, 'highlight', ls, markColor(m), m.id, geo.k, look.paper, look.dark); if (glowing.length) drawRange(g, 'highlight', glowing, theme.ui.lamp, 'glow', geo.k, look.paper, look.dark); };
  const over = (g: CanvasRenderingContext2D) => { for (const { m, ls } of ranges) if (!isUnder(m.style)) drawRange(g, m.style!, ls, markColor(m), m.id, geo.k, look.paper, look.dark); };

  /* ----- handwriting ----- */
  const lastInk = useRef<{ id: Id; t: number; key: string } | null>(null), side = (x: number, y: number) => (flow ? Math.max(0, geo.py.findLastIndex((t) => t - (GAP / 2) * cam.z <= y)) : geo.cols === 2 && x > geo.px[1] ? 1 : 0), inPage = (i: number, x: number, y: number): V => [(x - geo.px[i]) / geo.k, (y - geo.py[i]) / geo.k], folio = (p: number) => pages.labels?.[p - 1] || String(p);
  const describe = (p: number, a: number, z: number): (Omit<Picked, 'box'> & { rects: number[][] }) | null => { const t = texts[p]; if (!t) return null; const text = clean(t.s.slice(a, z)); if (!text) return null; return { text, a: { page: p }, rects: rectsOf(t, a, z).map((r) => [r.x, r.y, r.w, r.h]), where: `page ${folio(p)}`, folio: folio(p), say: { ch: p, b: 0, o: a }, before: clean(t.s.slice(Math.max(0, a - 24), a)), after: clean(t.s.slice(z, z + 24)) }; };
  const onStroke = (s: Stroke) => {
    const b = boxOf([s]), i = side((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), p = shown[i], t = texts[p], snap = ink.snap && t?.lines.length && guess(s, { lh: t.lh * geo.k, near: (x, y) => { const [X, Y] = inPage(i, x, y), l = lineNear(t, X, Y); return !l || X < l.x - 8 || X > l.x + l.w + 8 ? null : onPaper(p, l); } });
    if (snap) { const [ax, ay, bx, by] = snap.span, a = offsetAt(t, ...inPage(i, ax, ay)), z = offsetAt(t, ...inPage(i, bx, by)); if (a !== null && z !== null) { const [q, r] = wholeWords(t.s, Math.min(a, z), Math.max(a, z, Math.min(a, z) + 1)), it = describe(p, q, r); if (it && it.text.length > 1) { const { text, rects, before, after } = it; d.hist.run([], () => put('marks', { book: book.id, kind: 'range', a: { page: p }, style: snap.style as RangeStyle, color: s.color, text, rects, before, after })); note('mark', book.id); lastInk.current = null; return; } } }
    const was = lastInk.current && lastInk.current.key === key && Date.now() - lastInk.current.t < 1600 ? items.find((x) => x.id === lastInk.current!.id) : undefined, m = was && get('marks', was.id);
    if (was && m) { const q = boxOf(was.strokes), gap = 34 * geo.k; if (b.x0 < q.x1 * was.k + was.x + gap && b.x1 > q.x0 * was.k + was.x - gap && b.y0 < q.y1 * was.k + was.y + gap && b.y1 > q.y0 * was.k + was.y - gap) { d.hist.run([m.id], () => patch('marks', m.id, { strokes: [...(m.strokes ?? []), shift(s, -was.x, -was.y, 1 / was.k)] })); lastInk.current!.t = Date.now(); return; } }
    const made = d.hist.run([], () => put('marks', { book: book.id, kind: 'ink', a: { page: p }, strokes: [shift(s, -geo.px[i], -geo.py[i], 1 / geo.k)] })); lastInk.current = { id: made.id, t: Date.now(), key }; note('mark', book.id);
  };
  const onEdit = (e: Map<Id, Stroke[]>) => { d.hist.run([...e.keys()], () => e.forEach((strokes, id) => { if (strokes.length) patch('marks', id, { strokes }); else drop('marks', id); })); };
  const onTextAt = (x: number, y: number) => { const i = side(x, y), [X, Y] = inPage(i, x, y), m = d.hist.run([], () => put('marks', { book: book.id, kind: 'note', a: { page: shown[i] }, note: '', noteKind: 'note', spot: [round(X), round(Y - 10)], size: 15, color: colorFor(ink, 'pencil') })); d.setNoting(m); };
  const scene = () => ({ book, pages, geo, look, marks: view === 'original' ? [] : d.marks });
  const onClip = async (loop: V[]) => { const { clipPdf } = await import('./pdfclip'), r = await clipPdf(scene(), loop, folio); if (r) d.pick(r); };

  /* ----- fingers, keys, selection ----- */
  const hands = useHands({ d, geo, stage, paper: paperEl, turn, cam: flow ? strips : camera, long: flow ? long : undefined, hit: (x, y) => { if (view === 'original') return false; for (const { m, ls } of ranges) for (const l of ls) if (x > l.x - 3 && x < l.x + l.w + 3 && y > l.y - 2 && y < l.y + l.h + 4) { const p = (m.a as { page: number }).page; d.pick({ mark: m.id, text: m.text ?? '', a: m.a, rects: m.rects, box: l, where: `page ${folio(p)}`, folio: folio(p) }); return true; } return false; } });
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>; const read = () => {
      const s = getSelection(), el = paperEl.current; if (!el || writing) return; if (!s || s.isCollapsed || !s.rangeCount) { d.pick((p) => (p && !p.mark && !hands.onBar.current && !p.clip ? null : p)); return; }
      const r = s.getRangeAt(0); if (!el.contains(r.commonAncestorContainer) && !r.intersectsNode(el)) return;
      for (const box of el.querySelectorAll<HTMLElement>('.pdf-words')) {
        if (!r.intersectsNode(box)) continue; const p = +box.dataset.n!, tx = texts[p]; if (!tx) continue; let a = -1, z = -1; for (const sp of box.querySelectorAll<HTMLElement>('[data-i]')) { if (!r.intersectsNode(sp)) continue; const it = tx.items[+sp.dataset.i!]; if (!it?.str) continue; const from = sp.contains(r.startContainer) ? it.a + (r.startContainer.nodeType === 3 ? r.startOffset : r.startOffset ? it.str.length : 0) : it.a, end = sp.contains(r.endContainer) ? it.a + (r.endContainer.nodeType === 3 ? r.endOffset : r.endOffset ? it.str.length : 0) : it.z; if (end <= from) continue; if (a < 0) a = from; z = end; }
        if (a < 0 || z <= a) continue; const [q, e] = wholeWords(tx.s, a, z), it = describe(p, q, e); if (!it) return; const ls = it.rects.map(([x, y, w, h]) => onPaper(p, { x, y, w, h })); if (!ls.length) return; const x0 = Math.min(...ls.map((l) => l.x)), y0 = Math.min(...ls.map((l) => l.y)), x1 = Math.max(...ls.map((l) => l.x + l.w)), y1 = Math.max(...ls.map((l) => l.y + l.h)); d.pick({ ...it, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }); return;
      }
    };
    const on = () => { clearTimeout(t); t = setTimeout(read, 140); }; document.addEventListener('selectionchange', on); return () => { clearTimeout(t); document.removeEventListener('selectionchange', on); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texts, geo, writing]);
  const nudge = (y: number) => { if (flow) { roll((long.current?.scrollTop ?? 0) - y); return; } if (geo.paperH > H + 1) { glide(); setCam((c) => ({ ...c, raw: false, x: near ? pos.x : null, y: pos.y + y })); } };
  useKeys({ ArrowRight: () => turn(1), ArrowLeft: () => turn(-1), PageDown: () => turn(1), PageUp: () => turn(-1), ArrowDown: () => nudge(-H * 0.3), ArrowUp: () => nudge(H * 0.3), ' ': (e) => { e.preventDefault(); if (!flow && pos.y > H - geo.paperH + 2 && geo.paperH > H + 1) nudge(-H * 0.8); else turn(1); }, '+': () => { glide(); zoomTo(cam.z * 1.25); }, '=': () => { glide(); zoomTo(cam.z * 1.25); }, '-': () => { glide(); zoomTo(cam.z / 1.25); }, '0': () => { glide(); zoomTo(1); } });

  /* ----- for the bars and the voice ----- */
  const tocAt = useMemo(() => { let i = -1; toc.forEach((t, j) => { if ((t.pos as { page: number }).page <= last) i = j; }); return i; }, [toc, last]), chapter = toc[tocAt]?.title ?? book.title, label = flow ? folio(n) : shown.map(folio).join(' and '), plain = !pages.labels || pages.labels.every((l, i) => l === String(i + 1));
  const engine: Engine = {
    kind: 'pdf', here: { page: cur }, until: last < N ? { page: last + 1 } : undefined, chapter, folio: `${label} of ${N}`, folioLong: `Page ${label}${plain ? '' : `, sheet ${cur}`} of ${N}`, frac: N < 2 ? 1 : (last === N ? N - 1 : cur - 1) / (N - 1), page: cur, pages: N, atStart: cur === 1, atEnd: last === N, turn, to,
    toFrac: (f) => to({ page: 1 + Math.round(f * (N - 1)) }), fracLabel: (f) => `Page ${folio(1 + Math.round(f * (N - 1)))}`, toc, tocAt, zoom: { z: cam.z, max: MAX, set: (z) => zoomTo(z) },
    find: async (q, tell, stop) => (await pages.find(q, (n) => tell?.(`Looking through page ${n} of ${N}…`), stop)).map((h) => ({ text: h.text, at: h.at, len: h.len, where: `Page ${folio(h.n)}`, pos: { page: h.n }, to: { b: h.a, o: h.z } })),
    passage: async () => ({ text: (await Promise.all((flow ? [n] : shown).map((p) => pages.prose(p)))).join('\n'), where: `page ${label}`, pos: { page: cur } }),
    exportAs: async (how, tell) => { const { exportPdf } = await import('./pdfclip'); await exportPdf(how, { ...scene(), geo: flow ? { ...geo, shown: [n] } : geo, marks: d.marks }, tell); },
    reel: { line: (p) => pages.line(p), before: (p) => pages.before(p), first: { ch: cur, b: 0, o: 0 }, heard: isPage(book.heard) ? { ch: book.heard.page, b: 0, o: 0 } : undefined, keep: (p) => { if (!isPage(book.heard) || book.heard.page !== p.ch) patch('books', book.id, { heard: { page: p.ch } }); }, show: (l: Line | null) => { if (!l) { setGlow(null); return; } setGlow({ n: l.from.ch, a: l.from.o, z: l.to.o, hold: true }); if (flow) { if (!C.current.geo.shown.includes(l.from.ch)) { hold.current = { page: l.from.ch, off: -10 }; seat(); } return; } if (!C.current.geo.shown.includes(l.from.ch)) lift(1, reading.turn, () => { setN(two ? pair(l.from.ch)[0] : l.from.ch); setCam((c) => ({ ...c, raw: false, y: 0 })); }); } },
  };
  const css = { ...paperVars(look, theme), '--extra': geo.extra + 'px', '--extra-r': geo.extraR + 'px' } as CSSProperties, dense = Math.min(3, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const near2 = flow ? inView.filter((i) => { const b = boxOf(i.strokes); return i.y + b.y1 * i.k > win.y - 20 && i.y + b.y0 * i.k < win.y + win.h + 20; }) : inView, paper = <div key="sheet" ref={paperEl} className={cx('sheet-paper printed', geo.phone ? 'full' : 'laid', geo.cols === 2 && 'spread', near && 'near', (geo.openL || d.slide === 'l') && 'open-l', (geo.openR || d.slide === 'r') && 'open-r')} style={{ width: geo.paperW, height: geo.paperH }}>
      {size.w > 40 && <>
        {shown.map((p, i) => <Print key={flow ? p : i} pages={pages} cap={flow ? (phone ? 9e6 : 15e6) / Math.max(2, shown.length) : phone ? 9e6 : 15e6} wait={flow ? 70 : 0} n={p} k={geo.k} w={geo.sizes[i].w} h={geo.sizes[i].h} x={geo.px[i]} y={geo.py[i]} dense={dense} next={near || flow ? 0 : last + 1 + i} />)}
        {flow && shown.map((p, i) => p < N && <i key={p} className="page-gap" style={{ top: geo.py[i] + geo.sizes[i].h * geo.k + (GAP / 2) * cam.z, left: geo.xs[0], width: geo.colW }} aria-hidden />)}
        <InkLayer w={geo.paperW} h={geo.paperH} win={flow ? win : undefined} items={near2} writing={writing} tool={ink.tool} paper={look.paper} dark={look.dark} unit={geo.k} pageKey={key} hide={view === 'original'} printed under={ranges.some((r) => isUnder(r.m.style)) || glowing.length ? under : undefined} over={ranges.some((r) => !isUnder(r.m.style)) ? over : undefined} onStroke={onStroke} onEdit={onEdit} onTextAt={onTextAt} onClip={onClip} onTwo={hands.two}>
          {shown.map((p, i) => <Words key={p} pages={pages} n={p} k={geo.k} x={geo.px[i]} y={geo.py[i]} w={geo.sizes[i].w} h={geo.sizes[i].h} to={to} live={!writing} wait={flow ? 120 : 0} />)}
          {view !== 'original' && <MarginNotes notes={notes} items={items} geo={geo} d={d} paper={look.paper} />}
        </InkLayer>
      </>}
      {view !== 'original' && !near && <Flags notes={notes} items={items} geo={geo} d={d} />}
    </div>;
  return <Shell d={d} e={engine} hands={hands} geo={geo} css={css} stage={stage} dark={look.dark}>
    {flow ? <div key="strip" ref={long} className={cx('flow-scroll pdf-scroll', near && 'near')} onScroll={onLong}>{paper}</div> : paper}
    {reading.pageNumbers && flow && phone && !near && <span className="folio-long" aria-hidden>{label} of {N}</span>}
    {reading.pageNumbers && !flow && !near && geo.paperH <= H + 1 && <span className="folio folio-pdf" aria-hidden>{label} of {N}</span>}
  </Shell>;
}

/* ---------- the printed page ---------- */
function Print({ pages, n, k, w, h, x, y, dense, next, cap, wait }: { pages: Pages; n: number; k: number; w: number; h: number; x: number; y: number; dense: number; next: number; cap: number; wait: number }) {
  const c = useRef<HTMLCanvasElement>(null), held = useRef(0), [bad, setBad] = useState(false), scale = k * Math.min(dense, Math.sqrt(cap / Math.max(1, w * k * h * k)));
  useLayoutEffect(() => {
    const el = c.current; if (!el) return; const show = (s: HTMLCanvasElement) => { el.width = s.width; el.height = s.height; el.getContext('2d')!.drawImage(s, 0, 0); held.current = n; }, got = pages.ready(n, scale); let off = false, job: ReturnType<Pages['draw']> | null = null, idle: ReturnType<typeof setTimeout> | undefined; setBad(false);
    const ahead = () => { if (next < 1 || next > pages.count) return; idle = setTimeout(() => { job = pages.draw(next, scale); job.done.catch(() => {}); }, 260); };
    if (got) { show(got); ahead(); return () => { off = true; clearTimeout(idle); job?.cancel(); }; }
    const same = held.current === n; if (!same) { el.width = el.height = 1; held.current = 0; }
    const t = setTimeout(() => { job = pages.draw(n, scale, next > 0); job.done.then((s) => { if (!off) { show(s); ahead(); } }, (e) => { if (!off && !/cancel/i.test(`${e?.name}${e?.message}`)) setBad(true); }); }, same ? 110 : wait);
    return () => { off = true; clearTimeout(t); clearTimeout(idle); job?.cancel(); };
  }, [pages, n, scale, next, wait]);
  return <><canvas ref={c} className="print" style={{ left: x, top: y, width: w * k, height: h * k }} role="img" aria-label={`Page ${n}`} />{bad && <p className="print-bad" style={{ left: x, top: y, width: w * k }}>This page could not be drawn. Its words may still be found by searching.</p>}</>;
}
/** The words of the page, laid invisibly over their own picture so they can be chosen, copied and read by a screen reader. */
function Words({ pages, n, k, x, y, w, h, to, live, wait }: { wait: number; pages: Pages; n: number; k: number; x: number; y: number; w: number; h: number; to: (p: Pos) => void; live: boolean }) {
  const box = useRef<HTMLDivElement>(null), [links, setLinks] = useState<Link[]>([]);
  useEffect(() => {
    let off = false; const el = box.current!; void (async () => {
      if (wait) await new Promise((ok) => setTimeout(ok, wait)); if (off) return; const [lib, t, p, l] = await Promise.all([pdfjs(), pages.text(n), pages.page(n), pages.linksOn(n)]); if (off) return; const v = p.getViewport({ scale: 1 }), host = document.createElement('div'); host.className = 'textLayer'; host.style.setProperty('--total-scale-factor', '1'); const layer = new lib.TextLayer({ textContentSource: t.content, container: host, viewport: v }); await layer.render(); if (off) return;
      const raw = v.rawDims as { pageWidth: number; pageHeight: number }; host.style.width = raw.pageWidth + 'px'; host.style.height = raw.pageHeight + 'px'; layer.textDivs.forEach((s, i) => { s.dataset.i = String(i); }); const stop = document.createElement('div'); stop.className = 'endOfContent'; host.append(stop); el.replaceChildren(host); setLinks(l);
    })().catch(() => {}); return () => { off = true; el.replaceChildren(); };
  }, [pages, n, wait]);
  /* Dragging across a gap between lines would choose the whole page, so a wall follows the end of the selection. */
  useEffect(() => {
    const el = box.current!; const on = () => { const s = getSelection(), host = el.firstElementChild, wall = host?.querySelector<HTMLElement>('.endOfContent'); if (!host || !wall) return; const span = (s?.focusNode?.nodeType === 3 ? s.focusNode.parentElement : (s?.focusNode as Element | null))?.closest<HTMLElement>('[data-i]'); if (!s || s.isCollapsed || !span || !host.contains(span)) { if (!s || s.isCollapsed) { host.classList.remove('selecting'); if (wall.parentElement !== host || wall.nextSibling) host.append(wall); } return; } const back = !!s.anchorNode && !!(s.anchorNode.compareDocumentPosition(s.focusNode!) & 2); host.classList.add('selecting'); span.parentElement!.insertBefore(wall, back ? span : span.nextSibling); };
    document.addEventListener('selectionchange', on); return () => document.removeEventListener('selectionchange', on);
  }, []);
  return <><div ref={box} className="pdf-words" data-n={n} style={{ left: x, top: y, width: w, height: h, transform: `scale(${k})` }} />
    {live && links.map((l, i) => { const at = { left: x + l.x * k, top: y + l.y * k, width: l.w * k, height: l.h * k }; return l.url ? <a key={i} data-live className="pdf-link" style={at} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`Link to ${l.url}`} /> : <button key={i} type="button" data-live className="pdf-link" style={at} aria-label="Go to where this points" onClick={() => void pages.where(l.dest).then((page) => { if (page) to({ page }); })} />; })}</>;
}
