import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { hash } from '../art/pen';
import { autoDesign } from './autodesign';
import { guessHood } from './design';
import { copyText, isPreview } from './platform';
import { all } from './store';
import type { Book } from './types';

/**
 * A letter about a book travels inside its own link, so a friend needs no account and nothing about
 * either of you is kept on a server. What arrives is somebody else's text: it is measured and trimmed here.
 */
export type Letter = { title: string; author: string; why?: string; quote?: string; from: string; url?: string };

/* Links are cut at odd places by chat apps, so the code has no dashes and never ends in punctuation. */
const pack = (a: unknown) => { let s = ''; deflateSync(strToU8(JSON.stringify(a)), { level: 9 }).forEach((c) => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '.').replace(/\//g, '_').replace(/=+$/, '') + 'L'; };
function unpack(code?: string): unknown[] | null {
  if (!code || code.length > 6000 || !/^[\w.]+L$/.test(code)) return null;
  try { const s = atob(code.slice(0, -1).replace(/\./g, '+').replace(/_/g, '/')), a = JSON.parse(strFromU8(inflateSync(Uint8Array.from(s, (c) => c.charCodeAt(0))))) as unknown; return Array.isArray(a) ? a : null; } catch { return null; }
}
/* eslint-disable-next-line no-control-regex */
const clean = (v: unknown, most: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, most) : '');
const web = (v: string) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
export const tidyLetter = (l: Partial<Record<keyof Letter, unknown>>): Letter => ({ title: clean(l.title, 200), author: clean(l.author, 120), why: clean(l.why, 1200) || undefined, quote: clean(l.quote, 600) || undefined, from: clean(l.from, 60), url: web(clean(l.url, 500)) || undefined });

export const seal = (l: Letter) => { const t = tidyLetter(l); return pack([1, t.title, t.author, t.why ?? '', t.quote ?? '', t.from, t.url ?? '']); };
export function unseal(code?: string): Letter | null { const a = unpack(code); if (!a || a[0] !== 1) return null; const [, title, author, why, quote, from, url] = a, l = tidyLetter({ title, author, why, quote, from, url }); return l.title ? l : null; }
export const sealName = (n: string) => pack([clean(n, 60)]);
export const openName = (code?: string) => clean(unpack(code)?.[0], 60);
/** Finds the letter in whatever was pasted, chat message and all. */
export const codeIn = (text: string) => /letterbox[-/]in[-/]([\w.]+L)/.exec(text)?.[1] ?? (/^[\w.]+L$/.test(text.trim()) ? text.trim() : undefined);
export const letterId = (l: Letter) => 'letter' + hash([l.title, l.author, l.from, l.why].join('|')).toString(36);

/** Friends always get the open page, even when the letter is written from a private preview. */
const HOME = 'https://irijournal.github.io/Marginalia/';
export function linkTo(kind: 'write' | 'in', code: string): string {
  if (!isPreview) return `${location.origin}/letterbox/${kind}/${code}`;
  const own = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) ? location.href.split('#')[0] : HOME; return `${own}#letterbox-${kind}-${code}`;
}
export const canShare = () => typeof navigator !== 'undefined' && !!navigator.share;
/** The phone's own share sheet where there is one, otherwise the clipboard. */
export async function pass(text: string, url: string): Promise<'shared' | 'copied' | 'no'> {
  if (canShare()) { try { await navigator.share({ text, url }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'no'; } }
  return (await copyText(`${text} ${url}`)) ? 'copied' : 'no';
}
export const whatsapp = (text: string, url: string) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
export const mail = (subject: string, text: string, url: string, recipient = '') => `mailto:${encodeURIComponent(recipient.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${text}\\n\\n${url}`)}`;

/** The book as it would stand in the library, so a letter can show its cover and spine before it is kept. */
export function draftBook(l: Pick<Letter, 'title' | 'author' | 'why'>): Book {
  const title = l.title || 'Your book', base = { id: 'letter' + hash(title + l.author).toString(36), title, author: l.author, about: l.why, hood: guessHood({ title, about: l.why }) };
  const near = all('books').slice(-3).map((b) => b.design.wallIndex), walls = Array.from({ length: 11 }, (_, i) => i).filter((i) => !near.includes(i)), design = { ...autoDesign(base, all('books')), wallIndex: walls[hash(title + 'wall') % walls.length] };
  return { ...base, at: 0, up: 0, kind: 'book', format: 'bookmark', source: { kind: 'friend' }, words: 0, state: 'unread', progress: 0, tags: [], shelves: [], order: 0, design };
}
