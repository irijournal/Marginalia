import type { Prefs } from '../lib/prefs';
import type { R } from '../ink/marks';

/**
 * Where everything sits on the paper. Text is set in columns, one or two to a sheet, and
 * every position is asked of the browser rather than guessed, so a mark made beside a
 * sentence finds that sentence again at any type size, on any screen.
 */
export type Geo = {
  phone: boolean; font: number; lh: number; k: number; cols: 1 | 2; colW: number; gap: number; step: number;
  top: number; pageH: number; xs: number[]; paperW: number; paperH: number; ml: number; mr: number;
  /** on a phone the margins lie just off the screen, this far to each side */
  extra: number; openL: boolean; openR: boolean;
  /** the whole chapter is one long page */
  scroll?: boolean;
};
export function geometry(W: number, H: number, r: Prefs['reading'], writing: boolean, /** how tall the chapter came out, when it scrolls */ tall = 0): Geo {
  if (r.flow === 'scroll') { const g = geometry(W, H, { ...r, flow: 'pages', spread: 'one' }, writing), pageH = Math.max(tall, g.lh * 4), top = g.phone ? 46 : g.top; return { ...g, scroll: true, top, pageH, paperH: Math.max(top + pageH + Math.round(g.lh * 1.6), g.phone ? 0 : H - 150) }; }
  const font = r.size, lh = Math.round(font * r.lead), k = font / 20;
  if (W < 760) {
    const pad = Math.round(Math.max(18, Math.min(28, W * 0.058))), colW = W - pad * 2, extra = Math.max(70, Math.round(font * 7) - pad), top = 34, foot = 60, rows = Math.max(4, Math.floor((H - top - foot) / lh));
    return { phone: true, font, lh, k, cols: 1, colW, gap: pad * 2, step: W, top, pageH: rows * lh, xs: [extra + pad], paperW: W + extra * 2, paperH: H, ml: extra + pad, mr: extra + pad, extra, openL: false, openR: false };
  }
  const desk = 20, open = Math.round(font * 7.6), shut = Math.round(font * 2.8), openL = r.left || writing, openR = r.right || writing, ml = openL ? open : shut, mr = openR ? open : shut, gap = Math.round(font * 4.4), room = W - desk * 2 - ml - mr;
  const cols = r.spread !== 'one' && room >= 2 * (r.spread === 'two' ? 17 : 22) * font + gap ? 2 : 1, colW = Math.floor(Math.min(r.width * font, cols === 2 ? (room - gap) / 2 : room));
  const paperH = H - desk * 2, top = Math.round(Math.max(38, lh * 1.7)), foot = Math.round(Math.max(40, lh * 1.7)), rows = Math.max(4, Math.floor((paperH - top - foot) / lh));
  return { phone: false, font, lh, k, cols, colW, gap, step: cols * (colW + gap), top, pageH: rows * lh, xs: cols === 2 ? [ml, ml + colW + gap] : [ml], paperW: ml + cols * colW + (cols - 1) * gap + mr, paperH, ml, mr, extra: 0, openL, openR };
}

/* ---------- words and places ---------- */
export type Els = ArrayLike<HTMLElement>;
/** The text node holding a character, and where in it. */
export function spot(el: Element, o: number, end = false): [Text, number] | null {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n = w.nextNode() as Text | null, last: Text | null = null, left = Math.max(0, o);
  while (n) { if (end ? left <= n.length : left < n.length) return [n, left]; left -= n.length; last = n; n = w.nextNode() as Text | null; }
  return last ? [last, last.length] : null;
}
/** The character offset of a point in the page's own text, or null when it is not in the text at all. */
export function placeOf(node: Node, offset: number): { b: number; o: number } | null {
  const el = (node.nodeType === 1 ? (node as Element) : node.parentElement)?.closest<HTMLElement>('[data-b]'); if (!el) return null;
  let o = 0; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n = w.nextNode() as Text | null;
  if (node.nodeType === 1) { const stop = node.childNodes[offset] ?? null; while (n) { if (stop ? stop.compareDocumentPosition(n) & 2 || (stop !== n && !(stop.compareDocumentPosition(n) & 4)) : node.contains(n) || node.compareDocumentPosition(n) & 2) o += n.length; else break; n = w.nextNode() as Text | null; } }
  else { while (n && n !== node) { o += n.length; n = w.nextNode() as Text | null; } o += offset; }
  return { b: +el.dataset.b!, o };
}
const one = typeof document === 'undefined' ? null : document.createRange();
export function charRect(els: Els, b: number, o: number): DOMRect | null {
  const el = els[Math.max(0, Math.min(b, els.length - 1))]; if (!el) return null; const s = spot(el, o); if (!s) return el.getClientRects()[0] ?? null;
  const [n, i] = s, r = one ?? document.createRange(), at = Math.min(i, Math.max(0, n.length - 1)); r.setStart(n, at); r.setEnd(n, Math.min(n.length, at + 1));
  const q = r.getClientRects(); for (let j = 0; j < q.length; j++) if (q[j].height > 1 && (q[j].width > 0 || n.data[at] !== '\n')) return q[j];
  /* A line break in verse has no box of its own, so take the letter just before it. */
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); w.currentNode = n; let p = at > 0 ? n : (w.previousNode() as Text | null), k = at > 0 ? at - 1 : (p?.length ?? 1) - 1;
  for (let tries = 0; p && tries < 6; tries++) { if (k >= 0 && p.length) { r.setStart(p, k); r.setEnd(p, k + 1); const z = r.getClientRects(); if (z.length && z[z.length - 1].height > 1) { const c = z[z.length - 1]; return new DOMRect(c.right, c.top, 0.1, c.height); } k--; } if (k < 0) { p = w.previousNode() as Text | null; k = (p?.length ?? 0) - 1; } }
  return el.getClientRects()[0] ?? null;
}
export function rangeRects(els: Els, from: { b: number; o: number }, to: { b: number; o: number }): DOMRect[] {
  const out: DOMRect[] = []; for (let b = from.b; b <= Math.min(to.b, els.length - 1); b++) { const el = els[b]; if (!el) continue; const s = spot(el, b === from.b ? from.o : 0), e = b === to.b ? spot(el, to.o, true) : spot(el, 1e9, true); if (!s || !e) continue; const r = document.createRange(); r.setStart(...s); r.setEnd(...e); out.push(...Array.from(r.getClientRects())); } return out;
}

/** One laid-out chapter: answers questions in coordinates measured from the start of its first column. */
export class Sheet {
  readonly els: Els; private readonly ox: number; private readonly oy: number; private readonly s: number;
  constructor(readonly flow: HTMLElement, readonly geo: Geo) { this.els = flow.querySelectorAll<HTMLElement>('[data-b]'); const r = flow.getBoundingClientRect(); this.s = flow.offsetWidth ? r.width / flow.offsetWidth : 1; this.ox = r.left; this.oy = r.top; }
  own = (r: { left: number; top: number; width: number; height: number }): R => ({ x: (r.left - this.ox) / this.s, y: (r.top - this.oy) / this.s, w: r.width / this.s, h: r.height / this.s });
  col = (x: number) => Math.max(0, Math.floor((x + this.geo.gap / 2) / (this.geo.colW + this.geo.gap)));
  char(b: number, o: number): (R & { col: number }) | null { const r = charRect(this.els, b, o); if (!r) return null; const q = this.own(r); return { ...q, col: this.col(q.x) }; }
  range(from: { b: number; o: number }, to: { b: number; o: number }): (R & { col: number })[] { return rangeRects(this.els, from, to).map((r) => { const q = this.own(r); return { ...q, col: this.col(q.x) }; }); }
  get count(): number { const e = this.flow.querySelector('[data-end]'); const r = e?.getClientRects()[0]; const last = this.els[this.els.length - 1]?.getClientRects(); const c = Math.max(r ? this.col(this.own(r).x) : 0, last?.length ? this.col(this.own(last[last.length - 1]).x) : 0); return Math.floor(c / this.geo.cols) + 1; }
  pageOf(b: number, o: number): number { const c = this.char(b, o); return c ? Math.floor(c.col / this.geo.cols) : 0; }
  private len = (b: number) => this.els[b]?.textContent?.length ?? 0;
  /** The first character that satisfies a test which, once true, stays true to the end of the block. */
  seek(b: number, test: (r: R & { col: number }) => boolean, lo = 0, hi = this.len(b)): number { while (lo < hi) { const m = (lo + hi) >> 1, r = this.char(b, m); if (r && test(r)) hi = m; else lo = m + 1; } return lo; }
  private span(b: number): { a: number; z: number } { const q = this.els[b].getClientRects(); if (!q.length) return { a: 0, z: 0 }; return { a: this.col(this.own(q[0]).x), z: this.col(this.own(q[q.length - 1]).x) }; }
  /** The first block that reaches a column. */
  private from(col: number): number { let lo = 0, hi = this.els.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (this.span(m).z >= col) hi = m; else lo = m + 1; } return lo; }
  first(page: number): { b: number; o: number } { const c = page * this.geo.cols, b = this.from(c); if (this.span(b).a >= c) return { b, o: 0 }; const o = this.seek(b, (r) => r.col >= c); return { b, o: Math.min(o, Math.max(0, this.len(b) - 1)) }; }
  /** On one long page: the first block that ends below a height, and the first letter there. */
  private fromY(y: number): number { let lo = 0, hi = this.els.length - 1; while (lo < hi) { const m = (lo + hi) >> 1, r = this.own(this.els[m].getBoundingClientRect()); if (r.y + r.h > y) hi = m; else lo = m + 1; } return lo; }
  below(y: number): { b: number; o: number } { const b = this.fromY(y); if (this.own(this.els[b].getBoundingClientRect()).y >= y) return { b, o: 0 }; return { b, o: Math.min(this.seek(b, (r) => r.y + r.h / 2 >= y), Math.max(0, this.len(b) - 1)) }; }
  /** Every line of text in a column, top to bottom, or only those near a height. */
  lines(col: number, y0?: number, y1 = Infinity): (R & { b: number })[] {
    const out: (R & { b: number })[] = []; for (let b = y0 === undefined ? this.from(col) : this.fromY(y0); b < this.els.length; b++) { if (y0 === undefined ? this.span(b).a > col : this.own(this.els[b].getBoundingClientRect()).y > y1) break; for (const r of rangeRects(this.els, { b, o: 0 }, { b, o: 1e9 })) { const q = this.own(r); if (q.h < 3 || this.col(q.x) !== col) continue; const l = out[out.length - 1]; if (l && l.b === b && Math.abs(l.y + l.h / 2 - q.y - q.h / 2) < Math.max(l.h, q.h) * 0.45) { const x = Math.min(l.x, q.x), y = Math.min(l.y, q.y); l.w = Math.max(l.x + l.w, q.x + q.w) - x; l.h = Math.max(l.y + l.h, q.y + q.h) - y; l.x = x; l.y = y; } else out.push({ ...q, b }); } } return out;
  }
  near(col: number, y: number): (R & { b: number }) | null { let best: (R & { b: number }) | null = null, d = Infinity; const close = this.geo.scroll ? this.lines(col, y - 240, y + 240) : this.lines(col); for (const l of close.length ? close : this.lines(col, y - 4000, y + 4000)) { const e = Math.max(0, l.y - y, y - l.y - l.h) + Math.abs(l.y + l.h / 2 - y) * 0.01; if (e < d) { d = e; best = l; } } return best; }
  /** The start of a line, and the character nearest a point on it. */
  head(l: R & { b: number }, col: number): number { const mid = l.y + l.h * 0.3; return this.seek(l.b, (r) => r.col > col || (r.col === col && r.y + r.h / 2 >= mid)); }
  at(col: number, x: number, y: number): { b: number; o: number; line: R } | null {
    const l = this.near(col, y); if (!l) return null; const a = this.head(l, col), end = this.seek(l.b, (r) => r.col > col || (r.col === col && r.y + r.h / 2 > l.y + l.h + 1), a), o = this.seek(l.b, (r) => r.x + r.w / 2 >= x || r.col > col || r.y > l.y + l.h, a, end); return { b: l.b, o: Math.max(a, Math.min(o, Math.max(a, end - 1))), line: l };
  }
}

const WORD = /[\p{L}\p{N}\p{M}'’\-]/u;
/** Grows a range so it never cuts a word in half. */
export function wholeWords(text: string, a: number, z: number): [number, number] { while (a > 0 && WORD.test(text[a - 1]) && WORD.test(text[a] ?? ' ')) a--; while (z < text.length && WORD.test(text[z]) && WORD.test(text[z - 1] ?? ' ')) z++; while (a < z && /\s/.test(text[a])) a++; while (z > a && /\s/.test(text[z - 1])) z--; return [a, z]; }
export const cut = (blocks: { x: string }[], from: { b: number; o: number }, to: { b: number; o: number }) => { if (from.b === to.b) return blocks[from.b]?.x.slice(from.o, to.o) ?? ''; const out = [blocks[from.b]?.x.slice(from.o) ?? '']; for (let b = from.b + 1; b < to.b; b++) out.push(blocks[b]?.x ?? ''); out.push(blocks[to.b]?.x.slice(0, to.o) ?? ''); return out.join('\n'); };
