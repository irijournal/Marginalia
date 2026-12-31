'use client';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { Book, Chapter, Flow, Mark, Pos } from '../lib/types';
import { saveFile } from '../lib/platform';
import { drawStroke, inkOn, inside, type V } from '../ink/strokes';
import { drawRange, isUnder, type R } from '../ink/marks';
import { Sheet, cut, type Geo } from './layout';
import { place, spotsOf } from './place';
import { FlowText } from './FlowText';
import { clear, inkIn, type NoteSpot } from './Margins';
import type { Placed } from '../ink/InkLayer';
import { markColor, type Picked } from './desk';

/**
 * Draws a page onto a canvas exactly as it stands on the screen, words and handwriting
 * together, so a clipping or an exported page is the page itself and not a guess at it.
 */
export type Look = { paper: string; ink: string; soft: string; rule: string; dark: boolean };
export type Scene = { book: Book; flow: Flow; ch: number; page: number; geo: Geo; look: Look; marks: Mark[]; el: HTMLElement; bare?: boolean; /** only words between these heights matter */ only?: [number, number]; /** where the reader is, when the page on screen is not a page that could be printed */ at?: { b: number; o: number } };
type Word = { x: string; r: R; b: number; o: number };

function words(s: Scene, sheet: Sheet, each: (w: string, at: R & { col: number }, by: HTMLElement, b: number, o: number) => void, picture: (i: HTMLImageElement, at: R & { col: number }) => void, rule: (at: R & { col: number }) => void) {
  const c0 = s.page * s.geo.cols, here = (c: number) => c >= c0 && c < c0 + s.geo.cols, r = document.createRange();
  for (const el of Array.from(s.el.children) as HTMLElement[]) {
    if (s.only) { const q = sheet.own(el.getBoundingClientRect()); if (q.y + q.h < s.only[0] || q.y > s.only[1]) continue; }
    const box = Array.from(el.getClientRects()).map((q) => { const o = sheet.own(q); return { ...o, col: sheet.col(o.x) }; }); if (!box.length || !box.some((q) => here(q.col)) && !(box[0].col < c0 && box[box.length - 1].col >= c0)) continue;
    if (el instanceof HTMLImageElement) { picture(el, box[0]); continue; } if (el.classList.contains('t-hr')) { rule(box[0]); continue; }
    const b = el.dataset.b === undefined ? -1 : +el.dataset.b, walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let at = 0;
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      for (const m of n.data.matchAll(/\S+/g)) {
        r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length); const qs = r.getClientRects(); if (!qs.length) continue;
        if (qs.length === 1) { const o = sheet.own(qs[0]), col = sheet.col(o.x); if (here(col)) each(m[0], { ...o, col }, n.parentElement!, b, at + m.index!); continue; }
        /* a word broken over two lines */
        let part = '', from = 0, last: (R & { col: number }) | null = null; for (let i = 0; i <= m[0].length; i++) { let q: (R & { col: number }) | null = null; if (i < m[0].length) { r.setStart(n, m.index! + i); r.setEnd(n, m.index! + i + 1); const o = sheet.own(r.getClientRects()[0] ?? qs[0]); q = { ...o, col: sheet.col(o.x) }; } if (last && (!q || Math.abs(q.y - last.y) > last.h * 0.5 || q.col !== last.col)) { if (here(last.col)) each(part + (q && !/[-—–]$/.test(part) ? '-' : ''), last, n.parentElement!, b, at + m.index! + from); part = ''; from = i; last = null; } if (q) { part += m[0][i]; const l: (R & { col: number }) | null = last; last = l ? { ...(l as R & { col: number }), w: q.x + q.w - (l as R).x } : q; } }
      }
      at += n.length;
    }
  }
}
const fonts = new Map<string, { a: number; d: number }>();
function face(g: CanvasRenderingContext2D, el: HTMLElement) { const c = getComputedStyle(el), f = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; g.font = f; const x = g as CanvasRenderingContext2D & { letterSpacing?: string; fontVariantCaps?: string }; if ('letterSpacing' in x) x.letterSpacing = c.letterSpacing === 'normal' ? '0px' : c.letterSpacing; if ('fontVariantCaps' in x) x.fontVariantCaps = c.fontVariantCaps as never; g.fillStyle = c.color; let m = fonts.get(f); if (!m) { const t = g.measureText('Hg'); fonts.set(f, (m = { a: t.fontBoundingBoxAscent, d: t.fontBoundingBoxDescent })); } return m; }

/** Typed notes, wrapped into the margin and nudged apart as they are on screen. */
export function paintNotes(g: CanvasRenderingContext2D, notes: NoteSpot[], items: Placed[], geo: Pick<Geo, 'ml' | 'mr' | 'xs' | 'colW' | 'cols' | 'font' | 'k'>, look: Look) {
  const hand = getComputedStyle(document.documentElement).getPropertyValue('--hand') || 'cursive', floor = { l: 0, r: 0 }, taken = { l: inkIn('l', items, geo), r: inkIn('r', items, geo) };
  const wrap = (t: string, w: number) => t.split('\n').flatMap((p) => { const out: string[] = []; let l = ''; for (const x of p.split(' ')) { const n = l ? l + ' ' + x : x; if (l && g.measureText(n).width > w) { out.push(l); l = x; } else l = n; } out.push(l); return out; });
  for (const n of [...notes].sort((a, b) => a.y - b.y)) {
    const size = n.typed ? (n.m.size ?? 17) * geo.k : geo.font * 0.98, lh = size * 1.24; g.font = `${size}px ${hand}, "Kalam", cursive`; g.textBaseline = 'alphabetic';
    if (n.typed) { g.fillStyle = inkOn(n.m.color ?? '#3B3A44', look.paper); wrap(n.m.note ?? '', 340 * geo.k).forEach((l, i) => g.fillText(l, n.x, n.y + size * 0.95 + i * lh)); continue; }
    const w = (n.side === 'l' ? geo.ml : geo.mr) - geo.font * 0.95 - 12, x = n.side === 'l' ? 12 : geo.xs[geo.cols - 1] + geo.colW + geo.font * 0.95; if (w < 40) continue;
    const ls = wrap((n.m.noteKind === 'question' ? '? ' : '') + (n.m.note ?? ''), w), y = clear(Math.max(n.y, floor[n.side]), ls.length * lh, taken[n.side]); g.fillStyle = look.ink; ls.forEach((l, i) => g.fillText(l, x, y + size * 0.95 + i * lh)); floor[n.side] = y + ls.length * lh + 6;
  }
}
function paint(g: CanvasRenderingContext2D, s: Scene, sheet = new Sheet(s.el, s.geo)): Word[] {
  const { geo, look } = s, c0 = s.page * geo.cols, pitch = geo.colW + geo.gap, put = (r: R & { col: number }): R => ({ x: geo.xs[r.col - c0] + r.x - r.col * pitch, y: geo.top + r.y, w: r.w, h: r.h }), out: Word[] = [];
  const { items, ranges, notes } = s.bare ? { items: [], ranges: [], notes: [] } : place(spotsOf(s.marks.filter((m) => 'ch' in m.a && m.a.ch === s.ch), s.flow.chapters[s.ch], sheet), s.page, geo);
  g.fillStyle = look.paper; g.fillRect(0, 0, geo.paperW, geo.paperH);
  const ink = (under: boolean) => { for (const { m, ls } of ranges) if (isUnder(m.style) === under) drawRange(g, m.style ?? 'highlight', ls, markColor(m), m.id, geo.k, look.paper, look.dark); for (const it of items) { g.save(); g.translate(it.x, it.y); g.scale(it.k, it.k); for (const q of it.strokes) if ((q.tool === 'highlighter') === under) drawStroke(g, q, look.paper); g.restore(); } };
  ink(true); g.textBaseline = 'alphabetic';
  words(s, sheet, (x, at, by, b, o) => { const r = put(at), m = face(g, by); g.fillText(x, r.x, r.y + (m.a * r.h) / (m.a + m.d)); out.push({ x, r, b, o }); }, (i, at) => { const r = put(at); try { g.drawImage(i, r.x, r.y, r.w, r.h); } catch { /* not loaded */ } }, (at) => { const r = put(at), y = r.y + r.h / 2, x = r.x + geo.colW / 2; g.strokeStyle = look.soft; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 34, y); g.quadraticCurveTo(x - 17, y - 7, x, y); g.quadraticCurveTo(x + 17, y + 7, x + 34, y); g.stroke(); });
  ink(false); paintNotes(g, notes, items, geo, look); return out;
}
export const board = (w: number, h: number, k: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d')!; g.scale(k, k); return [c, g]; };
export const pngOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This picture is too large for the browser. Try a smaller piece.'))), 'image/png'));

/** Cuts whatever was drawn around out of a painted sheet, with transparent edges. */
export function cutOut(loop: V[], draw: (g: CanvasRenderingContext2D) => void): { src: string; w: number; h: number; x: number; y: number } | null {
  const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]), x = Math.min(...xs) - 1, y = Math.min(...ys) - 1, w = Math.max(...xs) - x + 1, h = Math.max(...ys) - y + 1; if (w < 12 || h < 12) return null;
  const [c, g] = board(w, h, Math.min(2.5, 1600 / Math.max(w, h))); g.translate(-x, -y); g.beginPath(); loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length], m: V = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (!i) g.moveTo(...m); else g.quadraticCurveTo(p[0], p[1], ...m); }); g.closePath(); g.clip(); draw(g); return { src: c.toDataURL('image/png'), w: Math.round(w), h: Math.round(h), x, y };
}
export async function clipFlow(s: Scene, loop: V[]): Promise<Picked | null> {
  const sheet = new Sheet(s.el, s.geo); let all: Word[] = []; if (s.geo.scroll) { const ys = loop.map((p) => p[1] - s.geo.top); s = { ...s, only: [Math.min(...ys) - 40, Math.max(...ys) + 40] }; } const c = cutOut(loop, (g) => { all = paint(g, s, sheet); }); if (!c) return null;
  const kept = all.map((w, i) => ({ w, i })).filter(({ w }) => w.b >= 0 && inside(loop, w.r.x + w.r.w / 2, w.r.y + w.r.h / 2)); let text = '';
  kept.forEach(({ w, i }, k) => { const was = kept[k - 1]; text += !was ? w.x : was.i + 1 === i ? (was.w.b !== w.b ? '\n' : ' ') + w.x : ' … ' + w.x; });
  const a = kept[0]?.w, z = kept[kept.length - 1]?.w, ch = s.flow.chapters[s.ch]; if (a && z && !text.includes(' … ')) text = cut(ch.blocks, { b: a.b, o: a.o }, { b: z.b, o: z.o + z.x.length });
  const col = s.page * s.geo.cols, near = a ? { b: a.b, o: a.o } : sheet.at(col, 0, c.y + c.h / 2 - s.geo.top) ?? { b: 0, o: 0 };
  return { text: text.trim(), a: { ch: s.ch, b: near.b, o: near.o }, box: { x: c.x, y: c.y, w: c.w, h: c.h }, where: ch.title, clip: { src: c.src, w: c.w, h: c.h } };
}

/** Lays a chapter out again, out of sight, so pages that are not on the desk can be drawn too. */
async function behind(s: Scene, ch: number): Promise<{ el: HTMLElement; done: () => void }> {
  const host = s.el.closest('.reader')!.cloneNode(false) as HTMLElement, el = s.el.cloneNode(false) as HTMLElement; host.removeAttribute('role'); host.setAttribute('aria-hidden', 'true'); host.style.cssText += ';position:fixed;inset:auto;left:-20000px;top:0;visibility:hidden;pointer-events:none'; el.style.transform = 'none'; el.style.width = `${s.geo.cols * s.geo.colW + (s.geo.cols - 1) * s.geo.gap}px`; el.style.height = s.geo.pageH + 'px'; el.style.columnWidth = s.geo.colW + 'px'; el.style.columnGap = s.geo.gap + 'px'; host.append(el); document.body.append(host);
  const c = s.flow.chapters[ch], root = createRoot(el); flushSync(() => root.render(<FlowText chapter={c} title={!c.title.endsWith(', continued')} onImage={() => {}} />)); await Promise.all(Array.from(el.querySelectorAll('img')).map((i) => i.decode().catch(() => {}))); return { el, done: () => { root.unmount(); host.remove(); } };
}
export const tidy = (t: string) => t.replace(/[^\p{L}\p{N} ,'’-]/gu, '').trim().slice(0, 90);
export async function exportFlow(how: 'png' | 'pdf' | 'all', s: Scene, tell: (t: string) => void) {
  const title = s.flow.chapters[s.ch].title; if (how === 'png') { const [c, g] = board(s.geo.paperW, s.geo.paperH, 2.4); if (s.at) { const { el, done } = await behind(s, s.ch); try { const sheet = new Sheet(el, s.geo); paint(g, { ...s, el, page: sheet.pageOf(s.at.b, s.at.o) }, sheet); } finally { done(); } } else paint(g, s); const ok = await saveFile(tidy(`${s.book.title}, ${title}`) + '.png', await pngOf(c), 'image/png'); if (!ok) throw new Error('This browser would not save the file.'); return; }
  const { PDFDocument } = await import('pdf-lib'), doc = await PDFDocument.create(); doc.setTitle(`${s.book.title}, annotated`); doc.setAuthor(s.book.author || 'Unknown'); const chs = [...new Set(s.marks.flatMap((m) => (m.kind !== 'bookmark' && 'ch' in m.a ? [m.a.ch] : [])))].sort((a, b) => a - b); let n = 0;
  for (const ch of chs) {
    const { el, done } = await behind(s, ch); try { const sheet = new Sheet(el, s.geo), spots = spotsOf(s.marks.filter((m) => 'ch' in m.a && m.a.ch === ch), s.flow.chapters[ch], sheet), pages = [...new Set(spots.flatMap((q) => [q.col, ...(q.rects ?? []).map((r) => r.col)]).map((c) => Math.floor(c / s.geo.cols)))].sort((a, b) => a - b);
      for (const page of pages) { tell(`Drawing page ${++n}…`); const [c, g] = board(s.geo.paperW, s.geo.paperH, 2.2); paint(g, { ...s, ch, el, page }, sheet); g.font = `13px ${getComputedStyle(document.documentElement).getPropertyValue('--body')}, serif`; g.fillStyle = s.look.soft; g.fillText(`${s.flow.chapters[ch].title}, ${page + 1} of ${sheet.count}`, s.geo.xs[0], s.geo.paperH - 14); const jpg = await doc.embedJpg(await (await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('A page was too large to save.'))), 'image/jpeg', 0.92))).arrayBuffer()), W = s.geo.paperW * 0.75, H = s.geo.paperH * 0.75; doc.addPage([W, H]).drawImage(jpg, { x: 0, y: 0, width: W, height: H }); await new Promise((ok) => setTimeout(ok)); }
    } finally { done(); }
  }
  if (!n) throw new Error('There are no marked pages to gather yet.'); const ok = await saveFile(tidy(`${s.book.title}, annotated pages`) + '.pdf', new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' })); if (!ok) throw new Error('This browser would not save the file.');
}
export type { Chapter, Pos };
