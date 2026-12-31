import { all, get, loadBlob, saveBlob } from './store';
import { loadFile, loadFlow, readFlow } from './books';
import type { Block, Book, Id, Pos } from './types';

/**
 * Finds the places in your own books, quotations and notes that a question is about.
 * It runs on this device and works without any server; Fig is only ever shown what this finds.
 */
export type Source = { n: number; label: string; book?: Id; poem?: Id; quote?: Id; pos?: Pos; text: string };
type Piece = Omit<Source, 'n'> & { hits: Uint16Array; len: number; boost: number };

const STOP = new Set('a an the and or but if so of in on at to for from by with about into over after before between through as is are was were be been being am do does did done have has had having i me my mine you your yours he him his she her hers it its we us our they them their this that these those there here what which who whom whose when where why how not no nor only own same than too very can could will would shall should may might must just also more most other some such any each few all both once again then explain tell give say says said mean means please book chapter passage author text ka ke ki ko se mein me hai hain ho tha thi kya kaise kyun aur yeh ye woh wo iska iski jo bhi hi na'.split(' '));
const split = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[’‘]/g, "'").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const ENDS = ['ingly', 'edly', 'ness', 'ing', 'ied', 'ies', 'ed', 'es', 'ly', 's', 'e']; const stem = (w: string) => { if (!/^[a-z]+$/.test(w)) return w; for (const e of ENDS) if (w.length - e.length >= 4 && w.endsWith(e)) return w.slice(0, -e.length); return w; };
function termsOf(question: string, passage = ''): [string, number][] {
  const t = new Map<string, number>(), add = (s: string, w: number) => { for (const x of split(s)) { if (STOP.has(x) || (x.length < 3 && x.charCodeAt(0) < 0x900)) continue; const k = stem(x); t.set(k, Math.max(t.get(k) ?? 0, w)); } }; add(question, 1); add(passage.slice(0, 700), 0.45);
  return [...t].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 18);
}
/** The words of a question that carry it, cut back to their stems, for showing where they stand in a passage. */
export const keyWords = (question: string) => termsOf(question).map(([t]) => t).filter((t) => t.length > 2);
const rest = () => new Promise((r) => setTimeout(r));

/** The words of a PDF, page by page. Read once, then kept, because pages are slow to read again. */
export async function pdfPages(b: Book, on?: (done: number, of: number) => void): Promise<string[]> {
  const had = await loadBlob<string[]>('pages/' + b.id); if (had) return had; const { openPdf } = await import('./pdf'), d = await openPdf(await loadFile(b)), out: string[] = [];
  try { for (let i = 1; i <= d.numPages; i++) { const p = await d.getPage(i), c = await p.getTextContent().catch(() => null); let s = ''; for (const x of c?.items ?? []) if ('str' in x) s += x.str + (x.hasEOL ? '\n' : ''); out.push(s.replace(/-\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim()); p.cleanup(); if (i % 12 === 0) { on?.(i, d.numPages); await rest(); } } } finally { await d.loadingTask.destroy().catch(() => {}); }
  await saveBlob('pages/' + b.id, out); return out;
}
const chapterName = (t: string, i: number) => t.trim() || `Part ${i + 1}`;
const labelOf = (b: Book, where?: string) => `${b.title}${where && where !== b.title ? `, ${where}` : ''}`;
type Find = { sources: Source[]; looked: number; of: number };

export async function searchShelf(question: string, o: { book?: Id; passage?: string; pos?: Pos; where?: string; most?: number; on?: (what: string) => void; signal?: AbortSignal } = {}): Promise<Find> {
  const terms = termsOf(question, o.passage), pieces: Piece[] = [], df = new Uint32Array(terms.length), most = o.most ?? 7; let total = 0, chars = 0, looked = 0;
  const first = o.passage ? await around(o.book, o.passage, o.pos, o.where) : undefined;
  if (terms.length) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(${terms.map(([t]) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'giu'), at = new Map(terms.map(([t], i) => [t, i])), lens = [...new Set(terms.map(([t]) => t.length))];
    const which = (m: string) => { const k = m.toLowerCase().normalize('NFKC'); const i = at.get(k); if (i !== undefined) return i; for (const l of lens) { const j = at.get(k.slice(0, l)); if (j !== undefined) return j; } return -1; };
    const weigh = (text: string, make: () => Omit<Source, 'n' | 'text'>, boost = 1) => {
      if (text.length < 24) return; total++; chars += text.length; re.lastIndex = 0; let hits: Uint16Array | undefined; for (let m = re.exec(text); m; m = re.exec(text)) { const i = which(m[1]); if (i >= 0) (hits ??= new Uint16Array(terms.length))[i]++; }
      if (!hits) return; hits.forEach((n, i) => { if (n) df[i]++; }); pieces.push({ ...make(), text, hits, len: text.length, boost });
      /* Kept small: a phone with little memory has to be able to go through a whole library. */
      if (pieces.length > 900) { pieces.sort((a, b) => rough(b, terms) - rough(a, terms)); pieces.length = 400; }
    };
    const one = o.book ? get('books', o.book) : undefined, books = one ? [one] : [...all('books')].filter((b) => b.text || b.file).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)), until = Date.now() + (one ? 60e3 : 11e3);
    for (const b of books) {
      if (o.signal?.aborted || Date.now() > until) break; o.on?.(b.title);
      try {
        if (b.format === 'pdf') { const pages = one ? await pdfPages(b, (d, n) => o.on?.(`${b.title}, page ${d} of ${n}`)) : await loadBlob<string[]>('pages/' + b.id); if (!pages) continue; pages.forEach((t, i) => { for (let s = 0; s < t.length; s += 1100) weigh(t.slice(s, s + 1200), () => ({ label: labelOf(b, `page ${i + 1}`), book: b.id, pos: { page: i + 1 } })); }); }
        else if (b.text) { const f = one ? await loadFlow(b) : await readFlow(b); for (const [ch, c] of f.chapters.entries()) { let text = '', from = 0; const put = () => { const s = from; if (text) weigh(text, () => ({ label: labelOf(b, chapterName(c.title, ch)), book: b.id, pos: { ch, b: s, o: 0 } })); text = ''; }; c.blocks.forEach((k: Block, i) => { if (k.t === 'img' || k.t === 'hr' || !k.x) return; if (!text) from = i; if (k.x.length > 1500) { put(); for (let s = 0; s < k.x.length; s += 1100) weigh(k.x.slice(s, s + 1250), () => ({ label: labelOf(b, chapterName(c.title, ch)), book: b.id, pos: { ch, b: i, o: s } })); return; } text += (text ? '\n' : '') + k.x; if (text.length > 800) put(); }); put(); if (ch % 30 === 29) await rest(); } }
        looked++;
      } catch { /* a book whose file is on another device is simply passed over */ }
      await rest();
    }
    for (const q of all('quotes')) if (q.text && (!o.book || q.book === o.book)) weigh(q.note ? `${q.text}\n(Your note: ${q.note})` : q.text, () => ({ label: `Kept from ${q.title}${q.where ? `, ${q.where}` : ''}`, book: q.book, poem: q.poem, quote: q.id, pos: q.pos }), 1.35);
    for (const m of all('marks')) if (m.note && (!o.book || m.book === o.book)) { const b = get('books', m.book); weigh(`${m.text ? `“${m.text}”\n` : ''}(Your note: ${m.note})`, () => ({ label: `Your note in ${b?.title ?? 'a book'}`, book: m.book, pos: m.a as Pos }), 1.35); }
    if (!o.book) for (const p of all('poems')) weigh(p.lines.join('\n').slice(0, 1600), () => ({ label: `${p.title}, ${p.poet}`, poem: p.id }));
    if (!one) return { sources: finish(rank(pieces, terms, df, total, chars, most, true), first), looked, of: books.length };
  }
  return { sources: finish(rank(pieces, terms, df, total, chars, most), first), looked: 1, of: 1 };
}
const rough = (p: Piece, terms: [string, number][]) => { let s = 0; p.hits.forEach((n, i) => { if (n) s += terms[i][1] * (1 + Math.min(n, 4) * 0.2) * Math.min(terms[i][0].length, 8); }); return s * p.boost; };
function rank(pieces: Piece[], terms: [string, number][], df: Uint32Array, total: number, chars: number, most: number, mixed = false): Piece[] {
  const avg = chars / Math.max(1, total), score = (p: Piece) => { let s = 0; p.hits.forEach((tf, i) => { if (tf) s += terms[i][1] * Math.log(1 + (total - df[i] + 0.5) / (df[i] + 0.5)) * ((tf * 2.2) / (tf + 1.2 * (0.4 + (0.6 * p.len) / avg))); }); return s * p.boost; };
  const out: Piece[] = [], per = new Map<string, number>(); for (const [p, s] of pieces.map((x) => [x, score(x)] as const).sort((a, b) => b[1] - a[1])) { if (s < 0.6 || out.length >= most) break; const k = p.book ?? p.poem ?? '', c = k + JSON.stringify(p.pos && 'ch' in p.pos ? [p.pos.ch, Math.floor(p.pos.b / 3)] : p.pos ?? p.quote); /* Several books are better company than one book quoted over and over. */
    const n = per.get(k) ?? 0; if (per.has(c) || (mixed && n >= 2) || out.some((x) => x.text.includes(p.text) || p.text.includes(x.text))) continue; per.set(c, 1); per.set(k, n + 1); out.push(p); } return out;
}
const finish = (found: Piece[], first?: Omit<Source, 'n'>): Source[] => [...(first ? [first] : []), ...found.filter((p) => !first || !first.text.includes(p.text.slice(0, 80))).map(({ label, book, poem, quote, pos, text }) => ({ label, book, poem, quote, pos, text }))].map((s, i) => ({ ...s, n: i + 1 }));
/** The chosen words with a little of what stands on either side of them. */
async function around(book: Id | undefined, passage: string, pos?: Pos, where?: string): Promise<Omit<Source, 'n'>> {
  const b = book ? get('books', book) : undefined, plain = { label: b ? labelOf(b, where) : where || 'What you chose', book, pos, text: passage.slice(0, 2600) }; if (!b || !pos || b.format === 'pdf') return plain;
  try { const f = await loadFlow(b); if (!('ch' in pos)) return plain; const c = f.chapters[pos.ch], from = Math.max(0, pos.b - 1), near = c.blocks.slice(from, pos.b + 3).filter((k) => k.x && k.t !== 'img').map((k) => k.x).join('\n'); return { ...plain, label: labelOf(b, where || chapterName(c.title, pos.ch)), text: near.includes(passage.slice(0, 40)) ? near.slice(0, 2800) : plain.text }; } catch { return plain; }
}
/** The chapter you are in, up to where you are, so a summary cannot give away what comes next. */
export async function soFar(b: Book): Promise<Source[]> {
  if (b.format === 'pdf') { const page = b.pos && 'page' in b.pos ? b.pos.page : 1, pages = await pdfPages(b); return pages.slice(Math.max(0, page - 8), page).map((text, i) => ({ n: 0, label: labelOf(b, `page ${Math.max(0, page - 8) + i + 1}`), book: b.id, pos: { page: Math.max(0, page - 8) + i + 1 }, text: text.slice(0, 3000) })).filter((s) => s.text.length > 40).map((s, i) => ({ ...s, n: i + 1 })); }
  const f = await loadFlow(b); let p = b.pos && 'ch' in b.pos ? b.pos : { ch: 0, b: 0, o: 0 }; if (p.b < 2 && p.ch > 0) p = { ch: p.ch - 1, b: Infinity, o: 0 }; if (p.ch === 0 && p.b < 6) p = { ch: 0, b: 40, o: 0 };
  const c = f.chapters[p.ch], out: Source[] = []; let text = '', from = 0; const put = () => { if (text) out.push({ n: out.length + 1, label: labelOf(b, chapterName(c.title, p.ch)), book: b.id, pos: { ch: p.ch, b: from, o: 0 }, text }); text = ''; };
  c.blocks.forEach((k, i) => { if (i > p.b + 2 || !k.x || k.t === 'img') return; if (!text) from = i; text += (text ? '\n' : '') + k.x.slice(0, 2600); if (text.length > 2200) { text = text.slice(0, 3000); put(); } }); put();
  return (out.length > 12 ? out.slice(-12) : out).map((s, i) => ({ ...s, n: i + 1 }));
}
