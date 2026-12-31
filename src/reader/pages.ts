import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { lines as join, type R } from '../ink/marks';
import { sentences, type Line, type At } from './voice';

/**
 * The words of a PDF page and exactly where they are printed. Everything is measured in the
 * page's own points from its top left corner, so a mark means the same thing at any size.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Item = R & { a: number; z: number; str: string; flat: boolean; face: string; font: string; base: number };
export type TLine = R & { a: number; z: number; items: number[] };
export type PageText = { n: number; s: string; items: Item[]; lines: TLine[]; w: number; h: number; lh: number; content: any };
export type Size = { w: number; h: number };
export type Link = R & { url?: string; dest?: any };

const mul = (a: number[], b: number[]) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
let ruler: CanvasRenderingContext2D | null = null;
/** How far along a printed run its first i letters reach, from 0 to 1. */
function reach(it: Item, i: number): number { if (i <= 0) return 0; if (i >= it.str.length) return 1; ruler ??= document.createElement('canvas').getContext('2d'); if (!ruler) return i / it.str.length; ruler.font = `40px ${it.face}`; const all = ruler.measureText(it.str).width; return all ? ruler.measureText(it.str.slice(0, i)).width / all : i / it.str.length; }

function build(n: number, content: any, vt: number[], w: number, h: number): PageText {
  const items: Item[] = [], eol: boolean[] = [];
  for (const it of content.items as any[]) {
    if (it.str === undefined) continue; const m = mul(vt, it.transform), fh = Math.hypot(m[2], m[3]) || 1, an = Math.atan2(m[1], m[0]), st = content.styles[it.fontName] ?? {}, up = Math.max(0.68, Math.min(1, st.ascent || 0.8)), dn = Math.max(0.16, Math.min(0.34, -(st.descent || -0.2))), flat = Math.abs(an) < 0.03;
    let x = m[4], y = m[5] - fh * up, W = it.width, H = fh * (up + dn); if (!flat) { const c = Math.cos(an), s = Math.sin(an), px = [0, c * it.width, s * fh, c * it.width + s * fh].map((v) => v + m[4]), py = [0, s * it.width, -c * fh, s * it.width - c * fh].map((v) => v + m[5]); x = Math.min(...px); y = Math.min(...py); W = Math.max(...px) - x; H = Math.max(...py) - y; }
    items.push({ a: 0, z: 0, str: it.str, x, y, w: W, h: H, flat, face: st.fontFamily || 'serif', font: it.fontName, base: m[5] }); eol.push(!!it.hasEOL);
  }
  /* Words belong to one line while they carry on along the same baseline. */
  const ls: TLine[] = []; let cur: TLine | null = null, broke = true;
  items.forEach((it, i) => {
    const ink = /\S/.test(it.str); if (cur && !broke && (!ink || (Math.abs(it.y + it.h / 2 - cur.y - cur.h / 2) < Math.max(it.h, cur.h) * 0.55 && it.x > cur.x + cur.w - it.h * 1.2 && it.x < cur.x + cur.w + it.h * 3.4))) { cur.items.push(i); if (ink) { const x1 = Math.max(cur.x + cur.w, it.x + it.w), y1 = Math.max(cur.y + cur.h, it.y + it.h); cur.y = Math.min(cur.y, it.y); cur.w = x1 - cur.x; cur.h = y1 - cur.y; } }
    else if (ink) { cur = { x: it.x, y: it.y, w: it.w, h: it.h, a: 0, z: 0, items: [i] }; ls.push(cur); } else if (cur) cur.items.push(i); else { cur = { x: it.x, y: it.y, w: 0, h: it.h, a: 0, z: 0, items: [i] }; ls.push(cur); }
    broke = eol[i];
  });
  const gaps = ls.slice(1).map((l, i) => l.y - ls[i].y).filter((g, i) => g > ls[i].h * 0.7 && g < ls[i].h * 3).sort((a, b) => a - b), lh = gaps[gaps.length >> 1] ?? (ls[0]?.h ?? 12) * 1.25;
  let s = ''; ls.forEach((l, q) => { l.a = s.length; for (const i of l.items) { items[i].a = s.length; s += items[i].str; items[i].z = s.length; } l.z = s.length; const nx = ls[q + 1]; if (nx) { const dy = nx.y - l.y, big = Math.abs(nx.h - l.h) / l.h, font = (t: TLine) => items[t.items.find((i) => /\S/.test(items[i].str)) ?? t.items[0]].font; s += dy > lh * 1.55 || (dy < -lh * 2 && nx.x < l.x - 4) || big > 0.2 || (dy > lh * 1.12 && (big > 0.05 || font(nx) !== font(l))) ? '\n\n' : '\n'; } });
  return { n, s, items, lines: ls.filter((l) => l.w > 0.5), w, h, lh, content };
}

/** Text as a person would type it: words broken over two lines are mended, and lines run on. */
export const clean = (s: string) => s.replace(/\u00ad\n?/g, '').replace(/(\p{L})[-‐]\n(?=\p{Ll})/gu, '$1').replace(/\n\n+/g, '\u2029').replace(/\n/g, ' ').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\u2029 ?/g, '\n').trim();
export function rectsOf(t: PageText, a: number, z: number): R[] {
  const out: R[] = []; for (const it of t.items) { if (it.z <= a || it.a >= z || !/\S/.test(it.str)) continue; const p = reach(it, a - it.a), q = reach(it, z - it.a); out.push(it.flat ? { x: it.x + it.w * p, y: it.y, w: it.w * (q - p), h: it.h } : { x: it.x, y: it.y, w: it.w, h: it.h }); } return join(out).map((r) => ({ x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.w.toFixed(2), h: +r.h.toFixed(2) }));
}
/** The printed line closest to a point. */
export function lineNear(t: PageText, x: number, y: number): TLine | null { let best: TLine | null = null, d = Infinity; for (const l of t.lines) { const e = Math.max(0, l.y - y, y - l.y - l.h) * 2.2 + Math.max(0, l.x - x, x - l.x - l.w) + Math.abs(l.y + l.h / 2 - y) * 0.02; if (e < d) { d = e; best = l; } } return best; }
export function offsetAt(t: PageText, x: number, y: number): number | null {
  const l = lineNear(t, x, y); if (!l) return null; let hit: Item | null = null, d = Infinity; for (const i of l.items) { const it = t.items[i]; if (!it.str.length) continue; const e = Math.max(0, it.x - x, x - it.x - it.w); if (e < d) { d = e; hit = it; } } if (!hit) return l.a;
  let lo = 0, hi = hit.str.length; const q = (x - hit.x) / Math.max(0.1, hit.w); while (lo < hi) { const m = (lo + hi) >> 1; if ((reach(hit, m) + reach(hit, m + 1)) / 2 < q) lo = m + 1; else hi = m; } return hit.a + lo;
}
/** Folds case, accents, curly quotes and line ends, remembering where each letter came from. */
export function fold(s: string): { s: string; at: number[] } {
  let o = ''; const at: number[] = []; for (let i = 0; i < s.length; i++) { let c = s[i]; if (c === '\u00ad') continue; if ((c === '-' || c === '‐') && s[i + 1] === '\n' && /\p{Ll}/u.test(s[i + 2] ?? '')) { i++; continue; } if (/\s/.test(c)) { if (o.endsWith(' ')) continue; c = ' '; } else c = c.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, (m) => (/[\u0300-\u036f]/.test(m) ? '' : m)).replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑]/g, '-'); for (const q of c) { o += q; for (let k = 0; k < q.length; k++) at.push(i); } } return { s: o, at };
}

/** One open PDF: its pages, their words and their pictures, fetched when wanted and let go when not. */
export class Pages {
  readonly count: number; labels: string[] | null = null; private pages = new Map<number, Promise<PDFPageProxy>>(); private texts = new Map<number, Promise<PageText>>(); private words = new Map<number, string>(); private pics = new Map<string, HTMLCanvasElement>(); private sizes = new Map<number, Size>(); private links = new Map<number, Promise<Link[]>>(); private cuts = new Map<number, Promise<[number, number][]>>();
  constructor(readonly doc: PDFDocumentProxy, readonly small: boolean) { this.count = doc.numPages; }
  page(n: number) { let p = this.pages.get(n); if (!p) { p = this.doc.getPage(n); this.pages.set(n, p); if (this.pages.size > 24) this.pages.delete(this.pages.keys().next().value!); } return p; }
  known(n: number) { return this.sizes.get(n); }
  async size(n: number): Promise<Size> { const k = this.sizes.get(n); if (k) return k; const v = (await this.page(n)).getViewport({ scale: 1 }), s = { w: v.width, h: v.height }; this.sizes.set(n, s); return s; }
  text(n: number): Promise<PageText> {
    let t = this.texts.get(n); if (t) { this.texts.delete(n); this.texts.set(n, t); return t; }
    t = this.page(n).then(async (p) => { const v = p.getViewport({ scale: 1 }), c = await p.getTextContent().catch(() => ({ items: [], styles: {} })), out = build(n, c, v.transform, v.width, v.height); this.words.set(n, out.s); this.sizes.set(n, { w: v.width, h: v.height }); return out; });
    this.texts.set(n, t); if (this.texts.size > 14) this.texts.delete(this.texts.keys().next().value!); return t;
  }
  async raw(n: number): Promise<string> { return this.words.get(n) ?? (await this.text(n)).s; }
  linksOn(n: number): Promise<Link[]> { let l = this.links.get(n); if (!l) { l = this.page(n).then(async (p) => { const v = p.getViewport({ scale: 1 }); return ((await p.getAnnotations().catch(() => [])) as any[]).filter((a) => a.subtype === 'Link' && (a.url || a.dest)).map((a) => { const [x0, y0] = v.convertToViewportPoint(a.rect[0], a.rect[1]) as number[], [x1, y1] = v.convertToViewportPoint(a.rect[2], a.rect[3]) as number[]; return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), url: a.url, dest: a.dest }; }); }); this.links.set(n, l); } return l; }
  async where(dest: any): Promise<number | null> { try { const d = typeof dest === 'string' ? await this.doc.getDestination(dest) : dest; if (!Array.isArray(d)) return null; return typeof d[0] === 'number' ? d[0] + 1 : (await this.doc.getPageIndex(d[0])) + 1; } catch { return null; } }
  async outline(): Promise<{ title: string; pos: { page: number }; depth: number }[]> {
    const out: { title: string; pos: { page: number }; depth: number }[] = [], walk = async (l: any[], depth: number) => { for (const i of l) { const page = await this.where(i.dest); if (page) out.push({ title: String(i.title).trim() || `Page ${page}`, pos: { page }, depth }); if (i.items?.length && depth < 3 && out.length < 600) await walk(i.items, depth + 1); } }; try { await walk((await this.doc.getOutline()) ?? [], 0); } catch { /* no contents list */ } return out;
  }

  /* ----- pictures of pages ----- */
  /** A picture already drawn at this size, or the nearest one there is. */
  ready(n: number, scale: number): HTMLCanvasElement | undefined { return this.pics.get(n + '@' + scale.toFixed(3)); }
  draw(n: number, scale: number, keep = true): { done: Promise<HTMLCanvasElement>; cancel: () => void } {
    const key = n + '@' + scale.toFixed(3), had = this.pics.get(key); if (had) return { done: Promise.resolve(had), cancel: () => {} }; let off = false, task: { cancel: () => void; promise: Promise<void> } | null = null;
    const done = this.page(n).then(async (p) => { if (off) throw new Error('cancelled'); const v = p.getViewport({ scale }), c = document.createElement('canvas'); c.width = Math.max(1, Math.floor(v.width)); c.height = Math.max(1, Math.floor(v.height)); task = p.render({ canvas: c, viewport: v, background: '#ffffff' } as any) as any; await task!.promise; if (keep) { this.pics.set(key, c); const max = this.small ? 3 : 6; while (this.pics.size > max) { const [k, old] = this.pics.entries().next().value!; this.pics.delete(k); if (old !== c) old.width = old.height = 0; } } return c; });
    return { done, cancel: () => { off = true; task?.cancel(); } };
  }

  /* ----- the shape of the printed page ----- */
  /** Where the words usually sit, for odd and even pages, so white edges need not take up the screen. */
  async frames(): Promise<[Frame, Frame] | null> {
    const picks = [...new Set(Array.from({ length: Math.min(8, this.count) }, (_, i) => 1 + Math.round((i * (this.count - 1)) / Math.max(1, Math.min(8, this.count) - 1))).flatMap((n) => [n, Math.min(this.count, n + 1)]))].slice(0, 12), side: [number, number, number][][] = [[], []]; let w = 0;
    for (const n of picks) { const t = await this.text(n); if (Math.abs(t.w - w) > 2 && w) continue; w = t.w; for (const l of t.lines) if (l.w > 2 && l.x > -2 && l.x + l.w < t.w + 2) side[n % 2].push([l.x, l.x + l.w, l.z - l.a]); }
    const all = [...side[0], ...side[1]]; if (all.reduce((n, l) => n + l[2], 0) < 200) return null;
    const cut = (ls: [number, number, number][], i: 0 | 1, q: number) => { const s = [...ls].sort((a, b) => a[i] - b[i]), tot = s.reduce((n, l) => n + l[2], 0); let run = 0; for (const l of s) { run += l[2]; if (run >= tot * q) return l[i]; } return s[s.length - 1][i]; };
    const one = (ls: [number, number, number][]): Frame => { const l = ls.length > 12 ? ls : all; return { x0: cut(l, 0, 0.015), x1: cut(l, 1, 0.985), w }; }, [e, o] = [one(side[0]), one(side[1])], span = Math.max(e.x1 - e.x0, o.x1 - o.x0); return [{ ...e, x1: e.x0 + span }, { ...o, x1: o.x0 + span }];
  }

  /* ----- finding and reading aloud ----- */
  async find(q: string, tell?: (n: number) => void, stop?: () => boolean) {
    const want = fold(q.trim()).s, out: { n: number; a: number; z: number; text: string; at: number; len: number }[] = []; if (want.length < 2) return out;
    for (let n = 1; n <= this.count && out.length < 200; n++) { if (stop?.()) break; const raw = await this.raw(n), f = fold(raw); for (let k = f.s.indexOf(want); k >= 0 && out.length < 200; k = f.s.indexOf(want, k + want.length)) { const a = f.at[k], z = (f.at[k + want.length - 1] ?? a) + 1, p = clean(raw.slice(Math.max(0, a - 48), a)).replace(/\n/g, ' '), m = clean(raw.slice(a, z)).replace(/\n/g, ' '), e = clean(raw.slice(z, z + 72)).replace(/\n/g, ' ').replace(/ [^ ]*$/, ''), pre = (a > 48 ? '…' : '') + p + (/\s$/.test(raw.slice(0, a)) ? ' ' : ''); out.push({ n, a, z, text: pre + m + (/^\s/.test(raw.slice(z)) ? ' ' : '') + e, at: pre.length, len: m.length }); } if (n % 12 === 0) { tell?.(n); await new Promise((ok) => setTimeout(ok)); } } return out;
  }
  /** Sentences on a page, leaving out page numbers and running heads. */
  private said(n: number): Promise<[number, number][]> {
    let c = this.cuts.get(n); if (c) return c;
    c = (async () => {
      const t = await this.text(n), edge = (p: PageText, l: TLine) => l.y + l.h < p.h * 0.095 || l.y > p.h * 0.9, bare = (p: PageText, l: TLine) => p.s.slice(l.a, l.z).replace(/[\d\sivxlc|·•.–-]+/gi, '').toLowerCase(), near = new Set<string>(); for (const m of [n - 2, n - 1, n + 1, n + 2]) if (m >= 1 && m <= this.count) { const p = await this.text(m); for (const l of p.lines) if (edge(p, l)) near.add(bare(p, l)); }
      const ch = [...t.s]; let flat = t.s; if (ch.length === t.s.length) { for (const l of t.lines) if (edge(t, l)) { const b = bare(t, l); if (!b || near.has(b)) for (let i = l.a; i < l.z; i++) ch[i] = ' '; } flat = ch.join(''); }
      const out: [number, number][] = []; let at = 0; for (const para of flat.split('\n\n')) { for (const [a, z] of sentences(para.replace(/\n/g, ' '))) out.push([at + a, at + z]); at += para.length + 2; } return out;
    })(); this.cuts.set(n, c); if (this.cuts.size > 10) this.cuts.delete(this.cuts.keys().next().value!); return c;
  }
  async line(p: At): Promise<Line | null> { for (let n = Math.max(1, p.ch), o = p.o; n <= this.count; n++, o = 0) { const s = (await this.said(n)).find(([, z]) => z > o); if (s) return this.make(n, s); } return null; }
  async before(p: At): Promise<Line | null> { for (let n = Math.min(this.count, p.ch), o = p.o; n >= 1; n--, o = Infinity) { const l = (await this.said(n)).filter(([, z]) => z <= o); if (l.length) return this.make(n, l[l.length - 1]); } return null; }
  private async make(n: number, [a, z]: [number, number]): Promise<Line> { return { text: clean((await this.raw(n)).slice(a, z)).replace(/\n/g, ' '), from: { ch: n, b: 0, o: a }, to: { ch: n, b: 0, o: z } }; }
  /** A page as running text, without its running heads. */
  async prose(n: number): Promise<string> { const s = await this.said(n), raw = await this.raw(n); if (!s.length) return ''; let out = '', last = -1; for (const [a, z] of s) { out += (last >= 0 && /\n\n/.test(raw.slice(last, a)) ? '\n\n' : '') + raw.slice(a, z); last = z; } return clean(out); }
  close() { this.pics.forEach((c) => { c.width = c.height = 0; }); this.pics.clear(); void (this.doc as any).loadingTask?.destroy?.(); }
}
export type Frame = { x0: number; x1: number; w: number };
