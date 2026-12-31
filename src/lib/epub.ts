'use client';
import type { Block, Chapter, Flow } from './types';
import { blocksFromHtml } from './flow';

type Meta = { title?: string; author?: string; language?: string; publisher?: string; year?: string; about?: string; subjects?: string[]; rights?: string };
/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * EPUB.js opens the package and reads its spine, contents and metadata; we keep each
 * paragraph's EPUB CFI so marks could be handed to any other EPUB reader later.
 */
export async function readEpub(data: ArrayBuffer): Promise<{ flow: Flow; meta: Meta; cover?: Blob }> {
  const { default: ePub, EpubCFI } = (await import('epubjs')) as any;
  const book = ePub(); await book.open(data, 'binary');
  await book.ready;
  if (book.packaging?.manifest && Object.keys(book.packaging.manifest).length === 0) throw new Error('This EPUB has no readable contents.');
  const enc = book.packaging && (await hasDrm(book)); if (enc) throw new Error('This EPUB is protected with DRM, so it can only be opened in the shop or app it came from.');
  const m = book.packaging.metadata ?? {}; const opf: Document | undefined = undefined; void opf;
  const nav: { href: string; label: string }[] = []; const walkNav = (l: any[]) => l.forEach((n) => { nav.push({ href: String(n.href).split('#')[0], label: String(n.label).replace(/\s+/g, ' ').trim() }); if (n.subitems?.length) walkNav(n.subitems); }); walkNav(book.navigation?.toc ?? []);
  const chapters: Chapter[] = [];
  const items: any[] = []; book.spine.each((s: any) => items.push(s));
  for (const s of items) {
    if (s.linear === 'no' && items.length > 1) continue;
    const doc: Document = await s.load(book.load.bind(book)).then((c: any) => c?.ownerDocument ?? s.document).catch(() => s.document);
    const body = doc?.body ?? (doc?.querySelector?.('body') as Element | null); if (!body) continue;
    const imgs: { b: Block; src: string }[] = [];
    const blocks = blocksFromHtml(body, {
      image: (src) => { const k = 'pending:' + src; return k; },
      cfi: (n) => { try { return new EpubCFI(n.nodeType === 3 ? n.parentNode : n, s.cfiBase).toString(); } catch { return undefined; } },
    });
    for (const b of blocks) if (b.t === 'img' && b.src?.startsWith('pending:')) imgs.push({ b, src: b.src.slice(8) });
    for (const { b, src } of imgs) { b.src = (await imageData(book, src, s.url).catch(() => undefined)) ?? ''; }
    const kept = blocks.filter((b) => b.t !== 'img' || b.src); if (!kept.length) { s.unload(); continue; }
    const here = nav.filter((n) => s.href === n.href || s.href.endsWith('/' + n.href) || n.href.endsWith('/' + s.href));
    const h = kept.findIndex((b) => b.t === 'h'); const title = here[0]?.label ?? (h >= 0 && h < 4 ? kept[h].x : chapters.length ? 'Section ' + (chapters.length + 1) : 'Opening');
    if (h >= 0 && h < 3 && same(kept[h].x, title)) kept.splice(h, 1);
    if (kept.length) chapters.push({ id: 'c' + chapters.length, title, blocks: kept, href: s.href });
    s.unload();
  }
  if (!chapters.length) throw new Error('No readable text was found inside this EPUB.');
  let cover: Blob | undefined; try { const u: string | null = await book.coverUrl(); if (u) cover = await (await fetch(u)).blob(); } catch { /* a drawn cover will do */ }
  const subjects = subjectsOf(book);
  const flow: Flow = { chapters, lang: m.language };
  const meta: Meta = { title: m.title || undefined, author: m.creator || undefined, language: m.language || undefined, publisher: m.publisher || undefined, year: /\d{4}/.exec(m.pubdate ?? '')?.[0], about: m.description ? strip(m.description) : undefined, subjects, rights: m.rights || undefined };
  try { book.destroy(); } catch { /* nothing left to close */ }
  return { flow, meta, cover };
}
const same = (a: string, b: string) => a.replace(/\W+/g, '').toLowerCase() === b.replace(/\W+/g, '').toLowerCase();
const strip = (h: string) => new DOMParser().parseFromString(h, 'text/html').body.textContent?.trim() ?? '';
function subjectsOf(book: any): string[] { try { const x = book.packaging?.metadata?.subject; return x ? [].concat(x) : []; } catch { return []; } }
async function hasDrm(book: any): Promise<boolean> { try { const t: string | undefined = await book.archive?.getText?.('/META-INF/rights.xml'); if (t) return true; } catch { /* absent */ } try { const e: string | undefined = await book.archive?.getText?.('/META-INF/encryption.xml'); return !!e && !/obfuscation|idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i.test(e); } catch { return false; } }
async function imageData(book: any, src: string, base: string): Promise<string | undefined> {
  if (/^(https?:)?\/\//.test(src)) return undefined; if (src.startsWith('data:image/')) return src;
  const at = new URL(src, 'http://x' + (base.startsWith('/') ? base : '/' + base)).pathname; const b: Blob | undefined = await book.archive.getBlob(decodeURIComponent(at)); if (!b) return undefined;
  if (b.size > 1_500_000) return shrink(b);
  return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ok(undefined); r.readAsDataURL(b); });
}
export async function shrink(b: Blob, max = 1100): Promise<string | undefined> { try { const im = await createImageBitmap(b), k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.82); } catch { return undefined; } }
