'use client';
import { all, drop, dropBlob, get, getMeta, loadBlob, patch, put, quietly, saveBlob, setMeta, setPrefs, uid } from './store';
import type { Appointment, Board, Book, BookFormat, EventRec, Flow, Id, Mark, NotePage, Poem, Pos, Quote, Session } from './types';
import { countWords, flowFromHtml, flowFromText, stripGutenberg } from './flow';
import { guessHood } from './design';
import { autoDesign, opening } from './autodesign';
import { isPreview } from './platform';

export const shelfUrl = (f: string) => (isPreview ? 'library/' : '/library/') + f;
const DAY = 864e5;

/* ---------- the starter shelf ---------- */
type SampleBook = { id: Id; key: string; title: string; author: string; words: number; format?: BookFormat; file?: string; year?: string; hood: Book['hood']; state: Book['state']; progress: number; at?: { ch: number; b: number; o: number }; subjects: string[]; tags: string[]; fav?: boolean; design: Book['design']; about: string; kind?: Book['kind']; pages?: number; translator?: string };
export async function seedSamples() {
  const r = await fetch(shelfUrl('samples.json')); if (!r.ok) throw new Error('The starter shelf could not be fetched.');
  const s = await r.json() as { books: SampleBook[]; marks: Mark[]; quotes: Quote[]; board: Board; page: NotePage; sessions: { d: number; h: number; secs: number; book: Id; words: number; pages: number; mode: Session['mode'] }[]; events: { d: number; kind: EventRec['kind']; book: Id }[]; recommendations: { title: string; author: string; from: string; why: string }[] };
  const now = Date.now(), midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  await quietly(() => {
  s.books.forEach((b, i) => put('books', {
    id: b.id, at: now - (40 - i) * DAY, title: b.title, author: b.author, year: b.year, kind: b.kind ?? 'book', format: b.format ?? 'text', words: b.words, pages: b.pages, state: b.state, progress: b.progress, pos: b.format === 'pdf' ? { page: 1 } : b.at ? { ch: b.at.ch, b: b.at.b, o: 0 } : { ch: 0, b: 0, o: 0 },
    openedAt: b.state === 'unread' ? undefined : now - (b.id === 'smobydick' ? 0.8 : 2 + i * 2) * DAY, finishedAt: b.state === 'completed' ? now - (6 + i) * DAY : undefined, fav: b.fav, tags: b.tags, shelves: ['Starter shelf'], subjects: b.subjects, hood: b.hood, design: b.design, about: b.about, order: i,
    text: b.format === 'pdf' ? undefined : 'shelf:' + b.key + (b.format === 'epub' ? '.epub' : '.json'), file: b.file ? 'shelf:' + b.file : undefined, source: { kind: 'sample', note: b.translator ? 'Translated by ' + b.translator : undefined, rights: b.id === 'sessay' ? 'Written for Marginalia' : 'Public domain' }, demo: true,
  }));
  s.marks.forEach((m, i) => put('marks', { ...m, at: now - (30 - i) * 36e5, demo: true }));
  s.quotes.forEach((q, i) => put('quotes', { ...q, color: '', at: now - (i * 2 + 1) * DAY, demo: true }));
  put('boards', { ...s.board, demo: true }); put('pages', { ...s.page, demo: true });
  s.sessions.forEach((x) => { const start = midnight.getTime() - x.d * DAY + x.h * 36e5; put('sessions', { book: x.book, start, end: start + x.secs * 1000, secs: x.secs, pages: x.pages, words: x.words, mode: x.mode, at: start, demo: true }); });
  s.events.forEach((e) => put('events', { kind: e.kind, book: e.book, at: midnight.getTime() - e.d * DAY + 15 * 36e5, demo: true }));
  s.recommendations.forEach((x) => put('recommendations', { ...x, status: 'new', demo: true }));
  });
  setPrefs({ sampled: true }, true);
}
/** Puts right a sample note that early visitors were given with its handwriting off the edge of the page. */
function mend() { const p = get('pages', 'spage'), s = p?.demo ? p.strokes : undefined; if (!s?.length || Math.min(...s.map((x) => x.pts[0])) < 400) return; quietly(() => { patch('pages', 'spage', { strokes: s.map((x) => ({ ...x, pts: x.pts.map((v, i) => (i % 3 === 0 ? v - 356 : i % 3 === 1 ? v + 132 : v)) })) }); }); }
const ANTHOLOGY = 44;
export async function seedPoems() {
  mend();
  /* Poems added in a later edition arrive too, but one you took out stays out. */
  const had = (await getMeta<number>('anthology')) ?? (all('poems').some((p) => p.source.kind === 'anthology') ? 43 : 0); if (had >= ANTHOLOGY) return;
  const r = await fetch(shelfUrl('poems.json')).catch(() => null); if (!r?.ok) return;
  const list = await r.json() as (Pick<Poem, 'title' | 'poet' | 'year' | 'lines' | 'lists' | 'translator' | 'original' | 'also' | 'about'>)[];
  setMeta('anthology', list.length); await quietly(() => { list.forEach((p, i) => { if (i >= had && !get('poems', 'a' + i)) put('poems', { ...p, id: 'a' + i, at: 1e12 + i, source: { kind: 'anthology', name: 'Marginalia’s public-domain anthology' }, marks: [], responses: [] }); }); });
}
export const demoCount = () => all('books').filter((b) => b.demo).length;
export function clearSamples() { for (const c of ['marks', 'quotes', 'boards', 'pages', 'sessions', 'events', 'recommendations', 'books'] as const) for (const r of [...all(c)]) if (r.demo) drop(c, r.id); setPrefs({ sampled: false }); }
export function clearDemoDays() { for (const c of ['sessions', 'events'] as const) for (const r of [...all(c)]) if (r.demo) drop(c, r.id); }

/* ---------- opening a text ---------- */
const flows = new Map<Id, Promise<Flow>>();
/** Reads a text without keeping it, for looking through many books in a row. */
export const readFlow = (b: Book): Promise<Flow> => flows.get(b.id) ?? fetchFlow(b);
async function fetchFlow(b: Book): Promise<Flow> {
  const key = b.text; if (!key) throw new Error('This entry has no readable text, only its details and a link.');
  if (key.startsWith('shelf:')) {
    const f = key.slice(6);
    if (f.endsWith('.epub')) { const { readEpub } = await import('./epub'); const r = await fetch(shelfUrl(f)); if (!r.ok) throw new Error('This sample could not be fetched.'); return (await readEpub(await r.arrayBuffer())).flow; }
    const r = await fetch(shelfUrl(f)); if (!r.ok) throw new Error('This sample could not be fetched. Check your connection and try again.'); return await r.json() as Flow;
  }
  const v = await loadBlob<Flow | string>(key); if (!v) throw new Error('The text of this book is not on this device. Add the file again to keep reading; your marks and place are safe.');
  return typeof v === 'string' ? JSON.parse(v) as Flow : v;
}
export function loadFlow(b: Book): Promise<Flow> {
  let p = flows.get(b.id);
  if (!p) {
    p = fetchFlow(b);
    flows.set(b.id, p); p.catch(() => flows.delete(b.id)); if (flows.size > 4) flows.delete(flows.keys().next().value!);
  }
  return p;
}
export async function loadFile(b: Book): Promise<ArrayBuffer> {
  const key = b.file ?? ''; if (key.startsWith('shelf:')) { const r = await fetch(shelfUrl(key.slice(6))); if (!r.ok) throw new Error('This sample could not be fetched.'); return r.arrayBuffer(); }
  const v = await loadBlob<Blob>(key); if (!v) throw new Error('This file is not on this device. Add it again to keep reading; your marks and place are safe.'); return v.arrayBuffer();
}

/* ---------- adding ---------- */
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/^(the|a|an)\s+/, '').replace(/[^\p{L}\p{N}]+/gu, '');
export const findTwin = (title: string, author: string, url?: string) => all('books').find((b) => (url && b.source.url && tidyUrl(b.source.url) === tidyUrl(url)) || (plain(b.title) === plain(title) && (!author || !b.author || plain(b.author).includes(plain(author).slice(-7)) || plain(author).includes(plain(b.author).slice(-7)))));
export const tidyUrl = (u: string) => { try { const x = new URL(u); x.hash = ''; [...x.searchParams.keys()].forEach((k) => /^(utm_|fbclid|gclid|ref$)/.test(k) && x.searchParams.delete(k)); return x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search; } catch { return u; } };

export type NewBook = Partial<Omit<Book, 'id' | 'at' | 'up'>> & { title: string; source: Book['source'] };
export async function addBook(n: NewBook, o: { flow?: Flow; file?: Blob } = {}): Promise<Book> {
  const id = uid(), books = [...all('books')].sort((a, b) => a.order - b.order);
  if (o.flow) await saveBlob('flow/' + id, o.flow); if (o.file) await saveBlob('file/' + id, o.file);
  const kind = n.kind ?? 'book', hood = n.hood ?? guessHood({ title: n.title, subjects: n.subjects, kind }), about = n.about ?? (o.flow && kind !== 'poem' ? opening(o.flow) : undefined);
  return put('books', { author: '', format: o.flow ? 'text' : 'bookmark', state: 'unread', progress: 0, tags: [], shelves: [], order: books.reduce((m, b) => Math.max(m, b.order), 0) + 1, ...n, id, kind, hood, about, words: n.words ?? (o.flow ? countWords(o.flow) : 0), design: { ...autoDesign({ ...n, id, hood, author: n.author ?? '' }, books, o.flow), ...n.design }, text: o.flow ? 'flow/' + id : undefined, file: o.file ? 'file/' + id : undefined } as Book);
}
export function removeBook(id: Id) {
  const b = get('books', id); if (!b) return () => {};
  const marks = all('marks').filter((m) => m.book === id), pages = all('pages').filter((m) => m.book === id);
  drop('books', id); marks.forEach((m) => drop('marks', m.id)); pages.forEach((m) => drop('pages', m.id));
  const t = setTimeout(() => { if (!get('books', id)) { if (b.text?.startsWith('flow/')) void dropBlob(b.text); if (b.file?.startsWith('file/')) void dropBlob(b.file); void dropBlob('pages/' + id); } }, 60000);
  return () => { clearTimeout(t); put('books', b); marks.forEach((m) => put('marks', m)); pages.forEach((m) => put('pages', m)); };
}
const base = (f: string) => f.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Reads one dropped or chosen file. The original is kept untouched beside anything drawn from it. */
export async function importFile(file: File): Promise<Book> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '', head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (file.size > 220 * 1024 * 1024) throw new Error(`${file.name} is larger than 220 MB, which is more than a browser can comfortably keep.`);
  const isPdf = ext === 'pdf' || String.fromCharCode(...head) === '%PDF-', isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (isPdf) {
    const { readPdf } = await import('./pdf'); const p = await readPdf(await file.arrayBuffer());
    return addBook({ title: p.title || base(file.name), author: p.author ?? '', year: p.year, subjects: p.subjects, format: 'pdf', pages: p.pages, words: p.words, kind: /abstract|doi|references/i.test(p.sample) && p.pages < 80 ? 'paper' : 'book', pos: { page: 1 }, source: { kind: 'upload', file: file.name }, coverImage: undefined }, { file });
  }
  if (ext === 'epub' || (isZip && ext !== 'docx')) {
    const { readEpub } = await import('./epub'); const { flow, meta, cover } = await readEpub(await file.arrayBuffer());
    const b = await addBook({ title: meta.title || base(file.name), author: meta.author ?? '', year: meta.year, language: meta.language, publisher: meta.publisher, about: meta.about, subjects: meta.subjects, format: 'epub', pos: { ch: 0, b: 0, o: 0 }, source: { kind: 'upload', file: file.name, rights: meta.rights } }, { flow, file });
    if (cover) { const { shrink } = await import('./epub'); const d = await shrink(cover, 640); if (d) { await saveBlob('cover/' + b.id, d); return patch('books', b.id, { coverImage: 'cover/' + b.id })!; } }
    return b;
  }
  if (['txt', 'text', 'md', 'markdown', 'html', 'htm', 'xhtml', ''].includes(ext) || file.type.startsWith('text/')) {
    const raw = await decode(file); if (!raw.trim()) throw new Error(`${file.name} is empty.`);
    if (/html?$/.test(ext) || /^\s*<(!doctype|html)/i.test(raw)) { const t = /<title[^>]*>([^<]+)/i.exec(raw)?.[1]?.trim() ?? base(file.name); return addBook({ title: t, pos: { ch: 0, b: 0, o: 0 }, source: { kind: 'upload', file: file.name } }, { flow: flowFromHtml(raw, t), file }); }
    const g = stripGutenberg(raw), t = g.title ?? base(file.name); return addBook({ title: t, author: g.author ?? '', pos: { ch: 0, b: 0, o: 0 }, source: { kind: 'upload', file: file.name } }, { flow: flowFromText(raw, { title: t }), file });
  }
  throw new Error(`${file.name} is not a PDF, EPUB or text file. Those are the kinds Marginalia can open.`);
}
async function decode(f: File): Promise<string> { const b = await f.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); } }
export async function addPasted(o: { title: string; author: string; text: string; url?: string; kind?: Book['kind']; year?: string }): Promise<Book> {
  const verse = o.kind === 'poem'; return addBook({ title: o.title || 'Untitled', author: o.author, kind: o.kind ?? 'essay', year: o.year, format: 'text', pos: { ch: 0, b: 0, o: 0 }, shelves: ['Inbox'], source: { kind: o.url ? 'link' : 'paste', url: o.url } }, { flow: flowFromText(o.text, { title: o.title || 'Untitled', verse }) });
}

/* ---------- where am I ---------- */
export function touchBook(id: Id) { const b = get('books', id); if (b) patch('books', id, { openedAt: Date.now(), state: b.state === 'completed' ? 'completed' : 'reading' }); }
export const lastRead = (books: Book[]) => books.filter((b) => b.openedAt && b.format !== 'bookmark' && b.state !== 'completed').sort((a, b) => b.openedAt! - a.openedAt!)[0];
export const stateWord = (b: Book) => ({ reading: b.progress > 0.002 ? `${Math.max(1, Math.round(b.progress * 100))}% read` : 'Just begun', paused: `Paused at ${Math.round(b.progress * 100)}%`, completed: 'Finished', unread: b.format === 'bookmark' ? 'Link only' : 'Not started' })[b.state];
export const lengthWord = (b: Book) => (b.pages && b.format === 'pdf' ? `${b.pages} pages` : b.words ? `${b.words < 1000 ? b.words : Math.round(b.words / 1000) + ',000'} words` : '');
export const samePos = (a?: Pos, b?: Pos) => JSON.stringify(a) === JSON.stringify(b);
export type { Appointment };
export const setListen = (id: Id, heard: Pos) => patch('books', id, { heard });
