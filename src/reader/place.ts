import { relocate } from '../lib/flow';
import type { Chapter, Mark } from '../lib/types';
import type { Placed } from '../ink/InkLayer';
import { boxOf } from '../ink/strokes';
import { lines, type R } from '../ink/marks';
import type { NoteSpot } from './Margins';
import { cut, type Geo, type Sheet } from './layout';

type P = { b: number; o: number };
export type Spot = { m: Mark; col: number; x: number; y: number; h: number; rects?: (R & { col: number })[] };

/** Finds where every mark in a chapter has ended up now that the chapter has been laid out. */
export function spotsOf(marks: Mark[], chapter: Chapter, s: Sheet): Spot[] {
  return marks.flatMap((m): Spot[] => {
    if (m.kind === 'bookmark' || !('ch' in m.a)) return []; const a = m.a; let from: P = a, to = m.to;
    if (m.kind === 'range' && to && m.text && cut(chapter.blocks, a, to) !== m.text) { const r = relocate(chapter, m.text, a); if (r) { from = { b: r.b, o: r.o }; to = { b: r.b2, o: r.o2 }; } }
    const c = s.char(from.b, from.o); if (!c) return []; return [{ m, col: c.col, x: c.x, y: c.y, h: c.h, rects: m.kind === 'range' && to ? s.range(from, to) : undefined }];
  });
}
/** What belongs on one page: handwriting, marks on words, and notes, each in the paper's own pixels. */
export function place(spots: Spot[], page: number, geo: Geo): { items: Placed[]; ranges: { m: Mark; ls: R[] }[]; notes: NoteSpot[] } {
  const c0 = page * geo.cols, pitch = geo.colW + geo.gap, shown = (c: number) => c >= c0 && c < c0 + geo.cols, onPaper = (r: R & { col: number }): R => ({ x: geo.xs[r.col - c0] + r.x - r.col * pitch, y: geo.top + r.y, w: r.w, h: r.h });
  const items: Placed[] = [], ranges: { m: Mark; ls: R[] }[] = [], notes: NoteSpot[] = [];
  for (const s of spots) {
    const a = s.m.a as { side?: 'l' | 'r' }; if (s.rects) { const ls = lines(s.rects.filter((r) => shown(r.col)).map(onPaper)); if (ls.length) ranges.push({ m: s.m, ls }); }
    if (!shown(s.col)) continue; const i = s.col - c0, y = geo.top + s.y, L = geo.xs[i], RR = L + geo.colW; let x = a.side === 'l' ? L : a.side === 'r' ? RR : L + s.x - s.col * pitch;
    if (s.m.kind === 'ink' && s.m.strokes?.length) {
      /* Between two pages there is only a gutter, so writing from that margin moves to the outer one. */
      if (geo.cols === 2 && a.side) { const b = boxOf(s.m.strokes), inner = i ? 'l' : 'r', wide = (b.x1 - b.x0) * geo.k > geo.gap - 6, off = a.side === 'l' ? b.x1 <= 2 : b.x0 >= -2; if (a.side === inner && wide && off) x = i ? RR + 12 - b.x0 * geo.k : L - 12 - b.x1 * geo.k; }
      items.push({ id: s.m.id, strokes: s.m.strokes, x, y, k: geo.k });
    }
    if (s.m.kind === 'note' || (s.m.kind === 'range' && s.m.note)) { if (s.m.spot) notes.push({ m: s.m, typed: true, x: x + s.m.spot[0] * geo.k, y: y + s.m.spot[1] * geo.k, side: 'l' }); else { const side = geo.cols === 2 ? (i ? 'r' : 'l') : a.side ?? 'r'; notes.push({ m: s.m, x: side === 'l' ? L : RR, y: y + (s.m.dy ?? 0) * geo.k, side }); } }
  }
  return { items, ranges, notes };
}
