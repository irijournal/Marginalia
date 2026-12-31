'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePrefs } from '../lib/store';
import type { InkPrefs, ToolChoice } from '../lib/prefs';
import type { Id, Stroke, ToolName } from '../lib/types';
import { IconButton, cx } from '../ui/kit';
import { boxOf, caught, drawStroke, rub, shift, steady, thin, type Box, type V } from './strokes';

/** Some ink and where it sits right now: x, y in this layer's pixels, k pixels to one unit of ink. */
export type Placed = { id: Id; strokes: Stroke[]; x: number; y: number; k: number };
export type Edit = Map<Id, Stroke[]>;
export type Two = { phase: 'start' | 'move' | 'end'; dx: number; dy: number; scale: number; x: number; y: number };
export const colorFor = (ink: InkPrefs, tool: ToolChoice) => ink.colors[tool as ToolName | 'shape'] ?? ({ pencil: '#3B3A44', pen: '#1F3F94', coloured: '#C4281F', crayon: '#E0701E', highlighter: '#F2C230', shape: '#C4281F' } as Record<string, string>)[tool] ?? '#3B3A44';
/** Which real tool a shape is drawn with. */
const HELD: ToolName = 'pencil';

type Props = {
  w: number; h: number; /** on a very long page, the stretch of it that is near the screen */ win?: { y: number; h: number }; items: Placed[]; writing: boolean; tool: ToolChoice; paper: string; dark: boolean; unit: number; pageKey?: string; className?: string; hide?: boolean; printed?: boolean;
  under?: (c: CanvasRenderingContext2D) => void; over?: (c: CanvasRenderingContext2D) => void; children?: ReactNode;
  onStroke: (s: Stroke) => void; onEdit: (e: Edit) => void; onTextAt?: (x: number, y: number) => void; onClip?: (loop: V[]) => void; onTwo?: (t: Two) => void;
};
const NONE: Placed[] = [];
/**
 * Three sheets of tracing paper: highlighter goes beneath the words, everything else above
 * them, and the stroke being drawn at this moment has a sheet to itself so it keeps up with the hand.
 */
export function InkLayer({ w, h, win, items, writing, tool, paper, dark, unit, pageKey, className, hide, printed, under, over, children, onStroke, onEdit, onTextAt, onClip, onTwo }: Props) {
  const ink = usePrefs().ink, lo = useRef<HTMLCanvasElement>(null), hi = useRef<HTMLCanvasElement>(null), wet = useRef<HTMLCanvasElement>(null), shown = hide ? NONE : items;
  const [sel, setSel] = useState<{ ids: Map<Id, Set<number>>; box: Box; dx: number; dy: number } | null>(null), live = useRef<Edit | null>(null);
  const oy = win?.y ?? 0, wh = win?.h ?? h, dpr = typeof devicePixelRatio === 'number' ? Math.min(2, Math.max(1, devicePixelRatio), Math.sqrt((win ? 3.6e6 : 7e6) / Math.max(1, w * wh))) : 1;
  /* A sheet with nothing on it is folded away to no size at all, which keeps small phones light. */
  const ready = (c: HTMLCanvasElement | null, need = true) => { if (!c) return null; const W = need ? Math.round(w * dpr) : 0, H = need ? Math.round(wh * dpr) : 0; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, -oy * dpr); g.clearRect(0, oy, w, wh); return g; }, readyRef = useRef(ready), top = useRef(oy); readyRef.current = ready; top.current = oy;
  const paint = useCallback(() => {
    const has = (soft: boolean) => shown.some((it) => it.strokes.some((s) => (s.tool === 'highlighter') === soft)), a = ready(lo.current, (!hide && !!under) || has(true)), b = ready(hi.current, (!hide && !!over) || has(false)); if (!a || !b) return; if (!hide) under?.(a);
    for (const it of shown) { const list = live.current?.get(it.id) ?? it.strokes, held = sel?.ids.get(it.id); for (const g of [a, b]) { g.save(); g.translate(it.x, it.y); g.scale(it.k, it.k); } list.forEach((s, i) => { const g = s.tool === 'highlighter' ? a : b; if (held?.has(i)) { g.save(); g.translate(sel!.dx / it.k, sel!.dy / it.k); drawStroke(g, s, paper); g.restore(); } else drawStroke(g, s, paper); }); a.restore(); b.restore(); }
    if (!hide) over?.(b);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, under, over, w, oy, wh, dpr, paper, hide, sel]);
  const paintRef = useRef(paint); paintRef.current = paint;
  useLayoutEffect(() => { paint(); ready(wet.current, writing || !!sel); if (sel) outlineSel(); });
  useEffect(() => { setSel(null); live.current = null; }, [pageKey, tool, writing]);

  const outlineSel = (g = ready(wet.current)) => { if (!g || !sel) return; const b = sel.box; g.save(); g.translate(sel.dx, sel.dy); g.setLineDash([6, 5]); g.strokeStyle = dark ? '#f4ecd8' : '#1b1b2a'; g.lineWidth = 1.3; g.strokeRect(b.x0 - 9, b.y0 - 9, b.x1 - b.x0 + 18, b.y1 - b.y0 + 18); g.restore(); };
  const lift = (f: (s: Stroke, k: number) => Stroke | Stroke[] | null) => { if (!sel) return; const e: Edit = new Map(); for (const it of items) { const held = sel.ids.get(it.id); if (held) e.set(it.id, it.strokes.flatMap((s, i) => (held.has(i) ? f(s, it.k) ?? [] : s))); } onEdit(e); };
  const st = useRef({ items: shown, sel, tool, ink, unit, onStroke, onEdit, onTextAt, onClip, onTwo }); st.current = { items: shown, sel, tool, ink, unit, onStroke, onEdit, onTextAt, onClip, onTwo };

  useEffect(() => {
    const c = wet.current; if (!c || !writing) return;
    const fingers = new Map<number, [number, number]>(); let on: { id: number; pts: number[]; from: V; t: number } | null = null, two: { d: number; x: number; y: number } | null = null, lastPen = 0, moved: { x: number; y: number; dx: number; dy: number } | null = null, raf = 0;
    const at = (e: PointerEvent): V => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * c.clientWidth, ((e.clientY - r.top) / r.height) * c.clientHeight + top.current]; };
    /* A stylus knows how hard it is pressed. For a finger or a mouse, a quick line is a light one. */
    let sp = 0.6, spT = 0; const force = (e: PointerEvent, dist = 0) => { if (e.pointerType === 'pen' && e.pressure > 0) return Math.max(0.08, Math.min(1, e.pressure * 1.15 + 0.06)); const dt = Math.max(1, e.timeStamp - spT); spT = e.timeStamp; if (!dist) return (sp = 0.6); sp += (Math.max(0.36, Math.min(0.74, 0.76 - (dist / dt) * 0.26)) - sp) * 0.28; return sp; };
    const g = () => readyRef.current(c)!; const now = () => st.current;
    const mine = (tool: ToolChoice): Stroke => { const { ink, unit } = now(), t = tool === 'shape' ? HELD : (tool as ToolName); return { tool: t, color: colorFor(ink, tool), w: (tool === 'shape' ? 2.1 : ink.widths[t]) * unit, o: ink.opacity[t], pts: on!.pts, ...(tool === 'shape' && { shape: ink.shape }) }; };
    const draw = () => { raf = 0; if (!on) return; const { tool, unit, ink } = now(), k = g(); if (tool === 'lasso' || tool === 'clip') { k.setLineDash([5, 5]); k.lineWidth = 1.6; k.strokeStyle = dark ? '#f4ecd8' : '#1b1b2a'; k.beginPath(); if (tool === 'clip' && ink.clip !== 'lasso') cutter(ink.clip, on.pts).forEach((q, i) => k[i ? 'lineTo' : 'moveTo'](q[0], q[1])); else for (let i = 0; i < on.pts.length; i += 3) k[i ? 'lineTo' : 'moveTo'](on.pts[i], on.pts[i + 1]); if (tool === 'clip') { k.closePath(); k.fillStyle = 'rgba(255,190,80,.16)'; k.fill(); } k.stroke(); } else if (tool === 'eraser') { const p = on.pts; k.beginPath(); k.arc(p[p.length - 3], p[p.length - 2], 9 * Math.max(1, unit), 0, 7); k.lineWidth = 1.4; k.strokeStyle = dark ? '#f4ecd8' : '#1b1b2a'; k.stroke(); } else drawStroke(k, mine(tool), paper, true); };
    const soon = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const erase = (x: number, y: number) => { const { items, unit } = now(); let hit = false; const e: Edit = live.current ?? new Map(); for (const it of items) { const list = e.get(it.id) ?? it.strokes, X = (x - it.x) / it.k, Y = (y - it.y) / it.k, r = (9 * Math.max(1, unit)) / it.k; let any = false; const next = list.flatMap((s) => { const q = rub(s, X, Y, r); if (q) { any = true; return q; } return s; }); if (any) { e.set(it.id, next); hit = true; } } if (hit) { live.current = e; paintRef.current(); } };
    const cancel = () => { on = null; moved = null; g(); };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return; const { tool, sel, ink } = now(); if (e.pointerType === 'pen') lastPen = e.timeStamp; const [x, y] = at(e);
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (fingers.size === 2) { cancel(); live.current = null; paintRef.current(); const [a, b] = [...fingers.values()]; two = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; now().onTwo?.({ phase: 'start', dx: 0, dy: 0, scale: 1, x: two.x, y: two.y }); e.stopPropagation(); return; }
        if (ink.penOnly || e.timeStamp - lastPen < 700) return;
      }
      if (tool === 'hand') return; e.preventDefault(); e.stopPropagation(); c.setPointerCapture(e.pointerId);
      if (sel && tool === 'lasso') { const b = sel.box; if (x > b.x0 - 12 && x < b.x1 + 12 && y > b.y0 - 12 && y < b.y1 + 12) { moved = { x, y, dx: 0, dy: 0 }; on = { id: e.pointerId, pts: [], from: [x, y], t: e.timeStamp }; return; } setSel(null); }
      on = { id: e.pointerId, pts: [x, y, force(e)], from: [x, y], t: e.timeStamp }; if (tool === 'eraser') erase(x, y); if (tool !== 'text') soon();
    };
    const move = (e: PointerEvent) => {
      if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (two && fingers.size >= 2) { const [a, b] = [...fingers.values()], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; now().onTwo?.({ phase: 'move', dx: x - two.x, dy: y - two.y, scale: Math.hypot(a[0] - b[0], a[1] - b[1]) / two.d, x: two.x, y: two.y }); return; } }
      if (!on || e.pointerId !== on.id) return; e.preventDefault(); const { tool } = now(); if (moved) { const [x, y] = at(e); moved.dx = x - moved.x; moved.dy = y - moved.y; setSel((s) => s && { ...s, dx: moved!.dx, dy: moved!.dy }); return; }
      const evs = e.getCoalescedEvents?.() ?? [e]; for (const q of evs.length ? evs : [e]) { const [x, y] = at(q), p = on.pts, n = p.length; if (tool === 'shape' || (tool === 'clip' && now().ink.clip !== 'lasso')) { on.pts = [on.from[0], on.from[1], 0.5, x, y, 0.5]; continue; } const far = Math.hypot(x - p[n - 3], y - p[n - 2]); if (far < 0.7) continue; p.push(x, y, force(q, far)); if (tool === 'eraser') erase(x, y); } soon();
    };
    const up = (e: PointerEvent) => {
      const was = fingers.delete(e.pointerId); if (two && was) { if (fingers.size < 2) { two = null; now().onTwo?.({ phase: 'end', dx: 0, dy: 0, scale: 1, x: e.clientX, y: e.clientY }); } return; }
      if (!on || e.pointerId !== on.id) return; cancelAnimationFrame(raf); raf = 0; const { tool, items, sel, unit } = now(), p = on.pts, [x, y] = at(e), tap = p.length < 6 || Math.hypot(boxW(p), boxH(p)) < 4;
      if (moved) { const { dx, dy } = moved; moved = null; on = null; if (Math.hypot(dx, dy) > 1 && sel) { const ed: Edit = new Map(); for (const it of items) { const held = sel.ids.get(it.id); if (held) ed.set(it.id, it.strokes.map((s, i) => (held.has(i) ? shift(s, dx / it.k, dy / it.k) : s))); } now().onEdit(ed); setSel({ ...sel, dx: 0, dy: 0, box: { x0: sel.box.x0 + dx, x1: sel.box.x1 + dx, y0: sel.box.y0 + dy, y1: sel.box.y1 + dy } }); } return; }
      if (tool === 'text') { on = null; now().onTextAt?.(x, y); return; }
      if (tool === 'eraser') { on = null; g(); const ed = live.current; live.current = null; if (ed?.size) now().onEdit(ed); return; }
      if (tool === 'lasso' || tool === 'clip') {
        on = null; g(); if (tap) return; const loop: V[] = []; for (let i = 0; i < p.length; i += 3) loop.push([p[i], p[i + 1]]); if (tool === 'clip' && now().ink.clip !== 'lasso') { now().onClip?.(cutter(now().ink.clip, p)); return; } if (tool === 'clip') { now().onClip?.(loop); return; }
        const ids = new Map<Id, Set<number>>(); let box: Box | null = null; for (const it of items) { const poly = loop.map(([a, b]): V => [(a - it.x) / it.k, (b - it.y) / it.k]), held = new Set<number>(); it.strokes.forEach((s, i) => { if (caught(s, poly)) held.add(i); }); if (held.size) { ids.set(it.id, held); const q = boxOf(it.strokes.filter((_, i) => held.has(i))), z = { x0: q.x0 * it.k + it.x, x1: q.x1 * it.k + it.x, y0: q.y0 * it.k + it.y, y1: q.y1 * it.k + it.y }; box = box ? { x0: Math.min(box.x0, z.x0), x1: Math.max(box.x1, z.x1), y0: Math.min(box.y0, z.y0), y1: Math.max(box.y1, z.y1) } : z; } }
        setSel(box ? { ids, box, dx: 0, dy: 0 } : null); return;
      }
      if (tool === 'shape') { if (p.length < 6 || Math.hypot(p[3] - p[0], p[4] - p[1]) < 7) { cancel(); return; } }
      const s = mine(tool); s.pts = tool === 'shape' ? p : thin(steady(p), 0.22 * Math.max(1, unit)); on = null; now().onStroke(s);
    };
    const lost = (e: PointerEvent) => { fingers.delete(e.pointerId); if (on?.id === e.pointerId) { if (now().tool === 'eraser' && live.current?.size) { const ed = live.current; live.current = null; now().onEdit(ed); } cancel(); } if (two && fingers.size < 2) { two = null; now().onTwo?.({ phase: 'end', dx: 0, dy: 0, scale: 1, x: 0, y: 0 }); } };
    const stop = (e: Event) => { if (now().tool !== 'hand') e.preventDefault(); };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', lost); c.addEventListener('touchstart', stop, { passive: false }); c.addEventListener('contextmenu', stop);
    return () => { cancelAnimationFrame(raf); c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', lost); c.removeEventListener('touchstart', stop); c.removeEventListener('contextmenu', stop); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writing, paper, dark, w, h]);
  const size = { width: w, height: wh, top: oy };
  return <div className={cx('ink', className)} style={{ width: w, height: h }}>
    <canvas ref={lo} className={cx('ink-under', printed && 'ink-multiply')} style={size} aria-hidden />{children}<canvas ref={hi} className="ink-over" style={size} aria-hidden />
    <canvas ref={wet} className={cx('ink-wet', writing && tool !== 'hand' && 'ink-live', tool === 'eraser' && 'ink-erase')} style={size} aria-label={writing ? 'Writing surface' : undefined} aria-hidden={!writing} />
    {sel && <div className="ink-pick" style={{ left: Math.max(6, Math.min(w - 142, sel.box.x0 + sel.dx - 8)), top: Math.max(4, sel.box.y0 + sel.dy - 62) }}><IconButton icon="drop" label="Use this colour" size={19} onClick={() => lift((s) => ({ ...s, color: colorFor(ink, s.tool === 'highlighter' ? 'highlighter' : 'coloured') }))} /><IconButton icon="layers" label="Duplicate" size={19} onClick={() => lift((s, k) => [s, shift(s, 14 / k, 14 / k)])} /><IconButton icon="trash" label="Delete" size={19} onClick={() => { lift(() => null); setSel(null); }} /></div>}
  </div>;
}
/** The outline of a box or a ring, dragged from one corner to the other. */
function cutter(how: 'rect' | 'circle' | 'lasso', p: number[]): V[] {
  const x0 = Math.min(p[0], p[p.length - 3]), x1 = Math.max(p[0], p[p.length - 3]), y0 = Math.min(p[1], p[p.length - 2]), y1 = Math.max(p[1], p[p.length - 2]);
  if (how === 'circle') return Array.from({ length: 48 }, (_, i): V => { const g = (i / 48) * Math.PI * 2; return [(x0 + x1) / 2 + (Math.cos(g) * (x1 - x0)) / 2, (y0 + y1) / 2 + (Math.sin(g) * (y1 - y0)) / 2]; });
  const side = (a: V, b: V) => Array.from({ length: 12 }, (_, i): V => [a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12]); return [...side([x0, y0], [x1, y0]), ...side([x1, y0], [x1, y1]), ...side([x1, y1], [x0, y1]), ...side([x0, y1], [x0, y0])];
}
const boxW = (p: number[]) => { let a = Infinity, b = -Infinity; for (let i = 0; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };
const boxH = (p: number[]) => { let a = Infinity, b = -Infinity; for (let i = 1; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };
