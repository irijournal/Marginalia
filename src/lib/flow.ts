import type { Block, Chapter, Flow, Span } from './types';

/**
 * Every readable text becomes a Flow: chapters made of blocks of plain text, with
 * italics and the like kept beside the words rather than inside them. Offsets are
 * therefore always plain character offsets, which is what lets a pencil mark find its
 * way back to the same word after the type size, theme or column count changes.
 */
export const wordsIn = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) ?? []).length;
export const countWords = (f: Flow) => f.chapters.reduce((n, c) => n + c.blocks.reduce((m, b) => m + (b.t === 'img' ? 0 : wordsIn(b.x)), 0), 0);
export const chapterText = (c: Chapter) => c.blocks.filter((b) => b.t !== 'img' && b.t !== 'hr').map((b) => b.x).join('\n\n');

/* ---------- plain text ---------- */
const HEAD = /^\s*(?:(?:the\s+)?(?:chapter|book|canto|part|act|scene|letter|stave|volume|section)\s+(?:the\s+)?(?:[ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|first|second|third|last|fourth|fifth)\b.*|(?:prologue|epilogue|preface|introduction|foreword|conclusion|afterword|appendix|etymology|extracts)\b.{0,50}|[IVXLC]{1,7}\.?)\s*$/i;

/** Quotes and dashes typed on a typewriter become the ones a compositor would have used. */
export function polish(s: string): string {
  return s.replace(/\s*--+\s*/g, '—').replace(/(^|[\s([{—‘“])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([{—“])'(?=\S)/g, '$1‘').replace(/'/g, '’').replace(/‘(?=(?:tis|twas|twere|twill|em|tother|cause|bout|neath|gainst|\d0s)\b)/gi, '’').replace(/\.\s?\.\s?\.(?!\.)/g, '…');
}
/** _italics_ in plain-text editions. */
export function spansFromUnderscores(s: string): { x: string; s?: Span[] } {
  if (!s.includes('_')) return { x: s };
  const spans: Span[] = []; let x = '', last = 0;
  for (const m of s.matchAll(/_([^_\n]{1,400}?)_/g)) { x += s.slice(last, m.index); const a = x.length; x += m[1]; spans.push([a, x.length, 'i']); last = m.index! + m[0].length; }
  x += s.slice(last);
  return spans.length ? { x, s: spans } : { x };
}
export function stripGutenberg(raw: string): { text: string; title?: string; author?: string } {
  let t = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const title = /^Title:\s*(.+)$/m.exec(t.slice(0, 6000))?.[1]?.trim(), author = /^Author:\s*(.+)$/m.exec(t.slice(0, 6000))?.[1]?.trim();
  const a = /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*\*\*\*/i.exec(t); if (a) t = t.slice(a.index + a[0].length);
  const b = /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG|^End of (?:the )?Project Gutenberg/im.exec(t); if (b) t = t.slice(0, b.index);
  return { text: t.trim(), title, author };
}
const looksVerse = (lines: string[]) => { if (lines.length < 2) return false; const body = lines.slice(0, -1), long = body.filter((l) => l.trim().length > 58).length, caps = lines.filter((l) => /^[\s"'“‘(_]*[A-Z0-9]/.test(l)).length; return long / body.length < 0.2 && caps / lines.length > 0.62 && lines.reduce((n, l) => n + l.trim().length, 0) / lines.length < 52; };

export function flowFromText(raw: string, o: { title?: string; verse?: boolean; head?: RegExp; tidy?: boolean } = {}): Flow {
  const { text } = stripGutenberg(raw), tidy = o.tidy === false ? (s: string) => s : polish, head = o.head ?? HEAD;
  const groups = text.split(/\n[ \t]*\n+/).map((g) => g.split('\n').map((l) => l.replace(/\s+$/, ''))).filter((g) => g.some((l) => l.trim()));
  const chapters: Chapter[] = []; let cur: Chapter = { id: 'c0', title: o.title ?? 'Beginning', blocks: [] };
  const push = () => { if (cur.blocks.length) chapters.push(cur); };
  const inks = groups.filter((g) => g.length === 1 && head.test(g[0]) && g[0].trim().length < 90).length;
  groups.forEach((g, i) => {
    const flat = g.map((l) => l.trim()).join(' ').trim(), short = flat.length < 90;
    if (inks >= 2 && short && g.length <= 2 && head.test(g[0])) {
      const next = groups[i + 1];
      push(); cur = { id: 'c' + (chapters.length + (cur.blocks.length ? 0 : 0)), title: tidy(titleish(flat)), blocks: [] };
      void next; return;
    }
    if (/^[\s*·•\-—=_]{3,}$/.test(flat)) { cur.blocks.push({ t: 'hr', x: '' }); return; }
    const caps = short && g.length === 1 && flat.length > 2 && flat === flat.toUpperCase() && /[A-Z]{3}/.test(flat);
    if (caps) { if (!cur.blocks.length && chapters.length + inks > 0 && !/[.:,]$/.test(cur.title) && cur.title.length < 24) cur.title = `${cur.title}. ${titleish(tidy(flat))}`; else cur.blocks.push({ t: 'sub', x: titleish(tidy(flat)) }); return; }
    if (o.verse || looksVerse(g)) { const base = Math.min(...g.filter((l) => l.trim()).map((l) => l.match(/^\s*/)![0].length)); const v = spansFromUnderscores(g.map((l) => tidy(l.slice(base)).replace(/^ +/, (m) => '\u2003'.repeat(Math.min(6, Math.ceil(m.length / 2))))).join('\n')); cur.blocks.push({ t: 'v', ...v }); return; }
    cur.blocks.push({ t: 'p', ...spansFromUnderscores(tidy(flat.replace(/\s+/g, ' '))) });
  });
  push();
  if (!chapters.length) chapters.push(cur);
  chapters.forEach((c, i) => (c.id = 'c' + i));
  return splitLong({ chapters });
}
export const titleish = (s: string) => { const small = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'in', 'on', 'to', 'at', 'by', 'for', 'from', 'with', 'as', 'but', 'nor']); if (s !== s.toUpperCase()) return s; return s.toLowerCase().split(/(\s+|—|-)/).map((w, i, all) => (/^[ivxlcdm]+[.:]?$/.test(w) && w !== 'i' ? w.toUpperCase() : i && small.has(w) && !/[.:]$/.test(all[i - 2] ?? '') ? w : w.replace(/^([“‘"'(]*)(\p{L})/u, (_, q, c) => q + c.toUpperCase()))).join(''); };

/** Very long chapters are laid out in parts, so turning a page stays instant. */
export function splitLong(f: Flow, limit = 90000): Flow {
  const out: Chapter[] = [];
  for (const c of f.chapters) {
    const n = c.blocks.reduce((s, b) => s + b.x.length, 0);
    if (n <= limit * 1.3) { out.push(c); continue; }
    const parts = Math.ceil(n / limit), each = n / parts; let k = 0, acc = 0, cur: Block[] = [];
    for (const b of c.blocks) { cur.push(b); acc += b.x.length; if (acc >= each * (k + 1) && k < parts - 1) { out.push({ ...c, title: k ? `${c.title}, continued` : c.title, blocks: cur }); cur = []; k++; } }
    if (cur.length) out.push({ ...c, title: k ? `${c.title}, continued` : c.title, blocks: cur });
  }
  out.forEach((c, i) => (c.id = 'c' + i));
  return { ...f, chapters: out };
}

/* ---------- html ---------- */
const BLOCKS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'UL', 'OL', 'DL', 'DT', 'DD', 'PRE', 'HR', 'FIGURE', 'FIGCAPTION', 'TABLE', 'TR', 'HEADER', 'MAIN', 'ASIDE', 'BODY', 'ADDRESS', 'CENTER', 'TBODY', 'THEAD', 'TD', 'TH', 'DETAILS', 'SUMMARY']);
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'NAV', 'SVG', 'svg', 'MATH', 'math', 'LINK', 'META', 'TITLE', 'HEAD', 'AUDIO', 'VIDEO', 'CANVAS']);
export type HtmlOptions = { image?: (src: string, el: Element) => string | undefined; cfi?: (n: Node) => string | undefined };

/** Only words and a few kinds of emphasis survive, so nothing from an outside page can ever run here. */
export function blocksFromHtml(root: Element, o: HtmlOptions = {}): Block[] {
  const out: Block[] = []; let x = '', spans: Span[] = [], first: Node | null = null;
  const flush = (t: Block['t'], n?: number) => {
    const lead = t === 'v' || t === 'pre' ? 0 : x.length - x.trimStart().length; const y = t === 'v' || t === 'pre' ? x.replace(/^\n+|\s+$/g, '') : x.trim();
    if (y) { const cut = t === 'v' || t === 'pre' ? x.length - x.replace(/^\n+/, '').length : lead; const b: Block = { t, x: y }; const s = spans.map(([a, z, k]) => [Math.max(0, a - cut), Math.min(y.length, z - cut), k] as Span).filter(([a, z]) => z > a); if (s.length) b.s = s; if (n) b.n = n; const c = first && o.cfi?.(first); if (c) b.cfi = c; out.push(b); }
    x = ''; spans = []; first = null;
  };
  const type = (el: Element): Block['t'] => { const n = el.tagName.toUpperCase(); if (/^H[1-3]$/.test(n)) return 'h'; if (/^H[4-6]$/.test(n)) return 'sub'; if (n === 'LI' || n === 'DD') return 'li'; if (n === 'PRE') return 'pre'; if (n === 'FIGCAPTION') return 'note'; if (el.closest('blockquote')) return 'q'; return 'p'; };
  const verse = (el: Element) => { const br = el.querySelectorAll(':scope br').length, cls = (el.getAttribute('class') ?? '') + ' ' + (el.getAttribute('epub:type') ?? ''); return (/poem|verse|stanza|poetry|z3998:/i.test(cls) && br > 0) || (br >= 2 && (el.textContent ?? '').trim().length / (br + 1) < 64); };
  const walk = (node: Node, t: Block['t'], pre: boolean) => {
    for (const c of Array.from(node.childNodes)) {
      if (c.nodeType === 3) { const s = c.nodeValue ?? ''; const y = pre && t === 'pre' ? s : s.replace(/[\s\u00a0]+/g, ' '); if (!y) continue; if (!first && y.trim()) first = c; x += /\s$/.test(x) || !x ? (t === 'pre' ? y : y.replace(/^ /, '')) : y; continue; }
      if (c.nodeType !== 1) continue; const el = c as Element, n = el.tagName.toUpperCase();
      if (SKIP.has(el.tagName) || SKIP.has(n) || el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('hidden')) continue;
      if (n === 'BR') { x = x.replace(/ $/, '') + (t === 'v' ? '\n' : ' '); continue; }
      if (n === 'HR') { flush(t); out.push({ t: 'hr', x: '' }); continue; }
      if (n === 'IMG' || n === 'IMAGE') { const src = el.getAttribute('src') ?? el.getAttribute('xlink:href') ?? el.getAttribute('href') ?? ''; const at = src && o.image?.(src, el); if (at) { flush(t); out.push({ t: 'img', x: '', src: at, alt: el.getAttribute('alt') ?? '' }); } continue; }
      if (BLOCKS.has(n)) { flush(t); const nt = type(el), v = nt === 'p' || nt === 'q' ? verse(el) : false; walk(el, v ? 'v' : nt, n === 'PRE'); flush(v ? 'v' : nt, /^H[1-6]$/.test(n) ? +n[1] : undefined); continue; }
      const a = x.length; walk(el, t, pre); const z = x.length;
      if (z > a) { if (n === 'I' || n === 'EM' || n === 'CITE' || n === 'VAR' || n === 'DFN') spans.push([a, z, 'i']); if (n === 'B' || n === 'STRONG') spans.push([a, z, 'b']); if (n === 'SMALL' && /small-?caps/i.test(el.getAttribute('class') ?? '')) spans.push([a, z, 'sc']); if (n === 'SUP') spans.push([a, z, 'sup']); }
    }
  };
  walk(root, 'p', false); flush('p');
  return out;
}
export function flowFromHtml(html: string, title: string, o: HtmlOptions = {}): Flow {
  const d = new DOMParser().parseFromString(html, 'text/html'); const blocks = blocksFromHtml(d.body, o);
  const heads = blocks.filter((b) => b.t === 'h').length, long = blocks.reduce((n, b) => n + b.x.length, 0);
  if (heads < 3 || long < 24000) return splitLong({ chapters: [{ id: 'c0', title, blocks }] });
  const chapters: Chapter[] = []; let cur: Chapter = { id: 'c0', title, blocks: [] };
  for (const b of blocks) { if (b.t === 'h' && cur.blocks.length > 2) { chapters.push(cur); cur = { id: '', title: b.x, blocks: [] }; } else if (b.t === 'h' && !cur.blocks.length) { cur.title = b.x; } else cur.blocks.push(b); }
  if (cur.blocks.length) chapters.push(cur);
  return splitLong({ chapters });
}

/* ---------- places ---------- */
export type Weights = { total: number; before: number[]; size: number[] };
export function weigh(f: Flow): Weights { const size = f.chapters.map((c) => c.blocks.reduce((n, b) => n + b.x.length + 1, 0)), before: number[] = []; let t = 0; for (const s of size) { before.push(t); t += s; } return { total: Math.max(1, t), before, size }; }
export const charsBefore = (c: Chapter, b: number, o: number) => c.blocks.slice(0, b).reduce((n, q) => n + q.x.length + 1, 0) + o;
export const fraction = (f: Flow, w: Weights, p: { ch: number; b: number; o: number }) => (f.chapters[p.ch] ? (w.before[p.ch] + charsBefore(f.chapters[p.ch], p.b, p.o)) / w.total : 0);

/** Finds a quotation again if the text around it has shifted since it was marked. */
export function relocate(c: Chapter, text: string, near: { b: number; o: number }): { b: number; o: number; b2: number; o2: number } | null {
  const want = text.replace(/\s+/g, ' ').trim(); if (!want) return null;
  const order = c.blocks.map((_, i) => i).sort((p, q) => Math.abs(p - near.b) - Math.abs(q - near.b));
  for (const i of order) { const k = c.blocks[i].x.replace(/\s/g, ' ').indexOf(want); if (k >= 0) return { b: i, o: k, b2: i, o2: k + want.length }; }
  return null;
}
export const locationOf = (f: Flow, w: Weights, p: { ch: number; b: number; o: number }) => Math.max(1, Math.ceil((fraction(f, w, p) * w.total) / 1500));
