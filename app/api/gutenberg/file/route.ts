import { NextRequest } from 'next/server';
import { error, fetchWithTimeout } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get('id'));
  const kind = req.nextUrl.searchParams.get('kind') === 'epub' ? 'epub' : 'text';
  if (!Number.isSafeInteger(id) || id < 1) return error('A valid Project Gutenberg book number is required.', 400, 'invalid_book_id');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const meta = await fetch('https://gutendex.com/books/' + id, { signal: controller.signal, headers: { 'user-agent': 'Marginalia/1.0 (reading app)' } });
    if (!meta.ok) return error('That book could not be found in Project Gutenberg.', 404, 'book_not_found');
    const book = await meta.json(); const formats = book.formats || {};
    const candidates = kind === 'epub'
      ? [formats['application/epub+zip']]
      : [formats['text/plain; charset=utf-8'], formats['text/plain; charset=us-ascii'], formats['text/plain']];
    const target = candidates.find((x: unknown) => typeof x === 'string') as string | undefined;
    if (!target) return error(kind === 'epub' ? 'This book has no EPUB edition.' : 'This book has no plain-text edition.', 404, 'format_unavailable');
    const u = new URL(target);
    if (!['www.gutenberg.org','aleph.gutenberg.org','gutenberg.org'].includes(u.hostname)) return error('The book file host was not recognised.', 502, 'unsafe_provider_url');
    const file = await fetch(u.toString(), { signal: controller.signal, headers: { 'user-agent': 'Marginalia/1.0 (reading app)' } });
    if (!file.ok) return error('The book file could not be downloaded.', 502, 'download_failed');
    const length = Number(file.headers.get('content-length') || 0);
    if (length > 35_000_000) return error('This edition is too large to import in one go.', 413, 'file_too_large');
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength > 35_000_000) return error('This edition is too large to import in one go.', 413, 'file_too_large');
    return new Response(bytes, { headers: { 'content-type': kind === 'epub' ? 'application/epub+zip' : 'text/plain; charset=utf-8', 'content-length': String(bytes.byteLength), 'cache-control': 'public, max-age=86400' } });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === 'AbortError';
    return error(timedOut ? 'Project Gutenberg took too long to deliver this edition. Try again or choose plain text.' : 'Project Gutenberg could not deliver this edition. Try another format.', timedOut ? 504 : 502, timedOut ? 'provider_timeout' : 'download_failed');
  } finally { clearTimeout(timer); }
}
