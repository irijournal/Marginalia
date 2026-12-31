import { get, getPrefs } from './store';
import type { Book, Quote } from './types';

/** Chicago style from what is actually known. Anything missing is left out, never guessed. */
const flip = (n: string) => { const m = n.trim().split(/\s+/); return m.length < 2 || /,/.test(n) ? n : `${m[m.length - 1]}, ${m.slice(0, -1).join(' ')}`; };
const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\d+) (\w+) (\d+)$/, '$2 $1, $3');
const end = (s: string) => (/[.?!”]$/.test(s) ? s : s + '.');
export function cite(b: Book, style = getPrefs().cite): string {
  const who = b.author ? flip(b.author) : '', tr = /translated by ([^.]+)/i.exec(b.source.note ?? '')?.[1], url = b.source.url && b.source.kind !== 'upload' ? `Accessed ${day(b.at)}. ${b.source.url}.` : '';
  const title = b.kind === 'book' ? `*${b.title}*` : `“${b.title}.”`, home = b.kind === 'book' ? b.publisher : b.publisher ?? b.source.site, prov = b.source.kind === 'gutenberg' ? 'Project Gutenberg.' : '';
  const parts = style === 'author-date' ? [who && end(who), end(b.year ?? 'n.d.'), title + (b.kind === 'book' ? '.' : ''), tr && `Translated by ${tr}.`, home && end(home), prov, url] : [who && end(who), title + (b.kind === 'book' ? '.' : ''), tr && `Translated by ${tr}.`, [home, b.year].filter(Boolean).join(', ') && end([home, b.year].filter(Boolean).join(', ')), prov, url];
  return parts.filter(Boolean).join(' ');
}
/** A note for one quotation. A page number appears only when the source really has pages. */
export function citeShort(q: Quote): string { const b = get('books', q.book); return [q.author, q.book && b?.kind !== 'poem' && !q.poem ? `*${q.title}*` : `“${q.title}”`, q.where, q.page ? String(q.page) : '', !q.where && !q.page && q.url ? q.url : ''].filter(Boolean).join(', ') + '.'; }
export const missing = (b: Book) => [!b.author && 'author', !b.year && 'year', b.kind === 'book' && !b.publisher && 'publisher'].filter(Boolean) as string[];
