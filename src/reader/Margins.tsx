'use client';
import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { Mark } from '../lib/types';
import type { Placed } from '../ink/InkLayer';
import { boxOf, inkOn } from '../ink/strokes';
import { Icon } from '../ui/icons';
import { cx } from '../ui/kit';
import { markColor, type Desk } from './desk';

export type NoteSpot = { m: Mark; x: number; y: number; side: 'l' | 'r'; typed?: boolean };
type G = { phone: boolean; ml: number; mr: number; extra: number; /** when the two sides differ */ extraR?: number; paperW: number; xs: number[]; colW: number; cols: number; font: number; openL: boolean; openR: boolean; k: number };

/** Where there is already handwriting in a margin, so that typed notes can keep out of its way. */
export function inkIn(side: 'l' | 'r', items: Placed[], geo: Pick<G, 'xs' | 'colW' | 'cols'>): [number, number][] {
  const edge = side === 'l' ? geo.xs[0] : geo.xs[geo.cols - 1] + geo.colW; return items.flatMap((it): [number, number][] => { const b = boxOf(it.strokes), x0 = it.x + b.x0 * it.k, x1 = it.x + b.x1 * it.k; return (side === 'l' ? (x0 + x1) / 2 < edge : (x0 + x1) / 2 > edge) ? [[it.y + b.y0 * it.k - 4, it.y + b.y1 * it.k + 6]] : []; }).sort((a, b) => a[0] - b[0]);
}
export function clear(y: number, h: number, taken: [number, number][]): number { for (const [a, z] of taken) if (y < z && y + h > a) y = z; return y; }
/** Notes in your own words, set beside the line they belong to and nudged apart when two want the same spot. */
export function MarginNotes({ notes, items, geo, d, paper = '#fff' }: { notes: NoteSpot[]; items: Placed[]; geo: G; d: Desk; paper?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { for (const side of ['l', 'r'] as const) { let floor = 0; const taken = inkIn(side, items, geo); box.current?.querySelectorAll<HTMLElement>(`[data-side="${side}"]`).forEach((n) => { const y = clear(Math.max(+n.dataset.y!, floor), n.offsetHeight, taken); n.style.top = y + 'px'; floor = y + n.offsetHeight + 5; }); } });
  const sorted = useMemo(() => [...notes].sort((a, b) => a.y - b.y), [notes]);
  return <div ref={box} className="contents">{sorted.map((n) => {
    if (n.typed) return <button key={n.m.id} type="button" data-live data-note={n.m.id} className="typed" style={{ left: n.x, top: n.y, fontSize: (n.m.size ?? 17) * geo.k, color: inkOn(n.m.color ?? '#3B3A44', paper), maxWidth: Math.max(120, geo.paperW - n.x - 10) }} onClick={() => d.setNoting(n.m)}>{n.m.note || '…'}</button>;
    const open = geo.phone || (n.side === 'l' ? geo.openL : geo.openR), style: CSSProperties = n.side === 'l' ? { left: geo.phone ? 10 : 14, width: geo.ml - geo.font * 0.9 - (geo.phone ? 10 : 14) } : { left: geo.xs[geo.cols - 1] + geo.colW + geo.font * 0.95, width: geo.mr - geo.font * 0.95 - (geo.phone ? 10 : 14) };
    return open && <button key={n.m.id} type="button" data-live data-side={n.side} data-y={n.y} data-note={n.m.id} className={cx('margin-note', n.m.noteKind && 'is-' + n.m.noteKind)} style={{ ...style, top: n.y, fontSize: geo.font * 0.98, '--c': markColor(n.m) } as CSSProperties} onClick={() => d.setNoting(n.m)}>{n.m.noteKind === 'question' && <b aria-hidden>? </b>}{n.m.note}</button>;
  })}</div>;
}

/** Handwriting that would hang off the edge of the paper while its margin is shut. */
export const offEdge = (it: Placed, geo: Pick<G, 'phone' | 'paperW'>) => { if (geo.phone) return false; const b = boxOf(it.strokes); return it.x + b.x0 * it.k < 2 || it.x + b.x1 * it.k > geo.paperW - 2; };
/** Small page flags where something has been written just out of sight. Tapping one slides the paper over. */
export function Flags({ notes, items, geo, d }: { notes: NoteSpot[]; items: Placed[]; geo: G; d: Desk }) {
  const list = useMemo(() => {
    const all: { side: 'l' | 'r'; y: number; c: string }[] = [], L = geo.phone ? geo.extra + 12 : 0, R = geo.phone ? geo.paperW - (geo.extraR ?? geo.extra) - 12 : 0;
    if (geo.phone) for (const it of items) { const b = boxOf(it.strokes), x0 = it.x + b.x0 * it.k, x1 = it.x + b.x1 * it.k, y = it.y + ((b.y0 + b.y1) / 2) * it.k, c = it.strokes[0].color; if (x1 < L + 14) all.push({ side: 'l', y, c }); else if (x0 > R - 14) all.push({ side: 'r', y, c }); }
    else for (const it of items) if (offEdge(it, geo)) { const b = boxOf(it.strokes); all.push({ side: it.x + b.x0 * it.k < 2 ? 'l' : 'r', y: it.y + ((b.y0 + b.y1) / 2) * it.k, c: it.strokes[0].color }); }
    for (const n of notes) if (!n.typed && (geo.phone || !(n.side === 'l' ? geo.openL : geo.openR))) all.push({ side: n.side, y: n.y + geo.font * 0.7, c: markColor(n.m) });
    const out: typeof all = []; for (const f of all.sort((a, b) => a.y - b.y)) if (!out.some((o) => o.side === f.side && Math.abs(o.y - f.y) < 40)) out.push(f); return out;
  }, [notes, items, geo]);
  const open = (side: 'l' | 'r') => { if (geo.phone) d.setSlide(d.slide === side ? 'c' : side); else d.setReading(side === 'l' ? { left: true } : { right: true }); };
  return <>{list.map((f, i) => <button key={i} type="button" data-live className={cx('flag', 'flag-' + f.side)} style={{ top: f.y - 22, '--c': f.c } as CSSProperties} aria-label={`See what is written in the ${f.side === 'l' ? 'left' : 'right'} margin`} onClick={() => open(f.side)}><i /></button>)}</>;
}
void Icon;
