import { Zip, ZipPassThrough, strToU8, unzip, type Unzipped } from 'fflate';
import { all, flushNow, get, getPrefs, loadBlob, put, saveBlob, setPrefs } from './store';
import { COLLS, type CollName } from './types';
import type { Prefs } from './prefs';
import { cite } from './cite';

/** Everything on the shelves and in the margins, as one ordinary zip that any computer can open. */
export async function makeBackup(tell: (done: number, of: number) => void): Promise<Blob> {
  await flushNow(); const parts: BlobPart[] = [], recs = Object.fromEntries(COLLS.map((c) => [c, all(c)])), books = all('books'), keys = [...new Set(books.flatMap((b) => ['file/' + b.id, 'flow/' + b.id, ...(b.coverImage && !/^(data|https?):/.test(b.coverImage) ? [b.coverImage] : [])]))];
  const done = new Promise<void>((ok, no) => { const z = new Zip((e, chunk, last) => { if (e) { no(e); return; } parts.push(new Uint8Array(chunk)); if (last) ok(); }), add = (name: string, data: Uint8Array) => { const f = new ZipPassThrough(name); z.add(f); f.push(data, true); };
    void (async () => { try { add('marginalia.json', strToU8(JSON.stringify({ app: 'marginalia', made: new Date().toISOString(), prefs: getPrefs(), recs }))); let n = 0; for (const k of keys) { const v = await loadBlob(k); tell(++n, keys.length); if (v === undefined) continue; const safe = encodeURIComponent(k); if (v instanceof Blob) add(`files/${safe}`, new Uint8Array(await v.arrayBuffer())); else if (v instanceof ArrayBuffer) add(`files/${safe}`, new Uint8Array(v)); else add(`texts/${safe}.json`, strToU8(JSON.stringify(v))); } z.end(); } catch (e) { no(e); } })(); });
  await done; return new Blob(parts, { type: 'application/zip' });
}
/** Brings a backup in. The newer version of anything wins, and nothing already here is thrown away. */
export async function openBackup(file: Blob): Promise<{ books: number; marks: number }> {
  const raw = new Uint8Array(await file.arrayBuffer()), z = await new Promise<Unzipped>((ok, no) => unzip(raw, (e, d) => (e ? no(e) : ok(d)))).catch(() => { throw new Error('That file is not a Marginalia backup. Choose the .zip that Marginalia saved.'); }), main = z['marginalia.json']; if (!main) throw new Error('That file is not a Marginalia backup. Choose the .zip that Marginalia saved.');
  const data = JSON.parse(new TextDecoder().decode(main)) as { app?: string; prefs?: Prefs; recs?: Partial<Record<CollName, { id: string; up?: number }[]>> }; if (data.app !== 'marginalia' || !data.recs) throw new Error('That backup could not be read.'); let books = 0, marks = 0;
  for (const [name, bytes] of Object.entries(z)) { if (name.startsWith('files/')) { const key = decodeURIComponent(name.slice(6)); await saveBlob(key, new Blob([new Uint8Array(bytes)], { type: bytes[0] === 0x25 ? 'application/pdf' : 'application/octet-stream' })); } else if (name.startsWith('texts/')) await saveBlob(decodeURIComponent(name.slice(6, -5)), JSON.parse(new TextDecoder().decode(bytes))); }
  for (const c of COLLS) for (const r of data.recs[c] ?? []) { if (!r?.id) continue; const have = get(c, r.id); if (have && have.up >= (r.up ?? 0)) continue; put(c, r as never); if (c === 'books') books++; if (c === 'marks') marks++; }
  if (data.prefs && data.prefs.up > getPrefs().up) setPrefs(data.prefs); await flushNow(); return { books, marks };
}
/** Every mark, note and quotation in plain words, for a notebook or an essay. */
export function notesDocument(): string {
  const out = ['# My margins', '']; for (const b of [...all('books')].sort((a, z) => a.title.localeCompare(z.title))) { const marks = all('marks').filter((m) => m.book === b.id), quotes = all('quotes').filter((q) => q.book === b.id); if (!marks.length && !quotes.length) continue; out.push(`## ${b.title}`, '', cite(b), ''); for (const m of marks) out.push([m.text && `> ${m.text.replace(/\n/g, '\n> ')}`, m.note].filter(Boolean).join('\n\n'), ''); for (const q of quotes) if (!marks.some((m) => m.text === q.text)) out.push(`> ${(q.text || 'A clipping').replace(/\n/g, '\n> ')}`, '', [q.where, q.note].filter(Boolean).join('. '), ''); }
  const rest = all('quotes').filter((q) => !q.book); if (rest.length) out.push('## Other quotations', '', ...rest.flatMap((q) => [`> ${q.text.replace(/\n/g, '\n> ')}`, '', [q.author, q.title, q.where].filter(Boolean).join(', '), ''])); return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
export async function room(): Promise<{ used: number; of: number; kept: boolean } | null> { try { const e = await navigator.storage.estimate(); return { used: e.usage ?? 0, of: e.quota ?? 0, kept: (await navigator.storage.persisted?.()) ?? false }; } catch { return null; } }
export const sizeWord = (n: number) => (n > 1.5e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB');
