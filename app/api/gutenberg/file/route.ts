import { NextRequest } from 'next/server';
import { error } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const ALLOWED_HOSTS = new Set(['www.gutenberg.org', 'gutenberg.org', 'aleph.gutenberg.org']);
const USER_AGENT = 'Marginalia/1.0 (reading app)';

function formatUrls(xml: string, mime: string): string[] {
  const urls: string[] = [];
  const entries = xml.matchAll(/<pgterms:file\b([^>]*)>([\s\S]*?)<\/pgterms:file>/g);
  for (const match of entries) {
    const url = match[1].match(/rdf:about="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
    const value = match[2].match(/<rdf:value[^>]*>([^<]+)<\/rdf:value>/)?.[1]?.trim();
    if (url && value?.toLowerCase().startsWith(mime.toLowerCase())) urls.push(url);
  }
  return urls;
}

async function fetchAllowed(rawUrl: string, signal: AbortSignal): Promise<Response> {
  let current = new URL(rawUrl);
  for (let hop = 0; hop < 5; hop++) {
    if (current.protocol !== 'https:' || !ALLOWED_HOSTS.has(current.hostname)) throw new Error('The book file host was not recognised.');
    const response = await fetch(current, { signal, redirect: 'manual', headers: { 'user-agent': USER_AGENT } });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location) throw new Error('The book provider returned an invalid redirect.');
    current = new URL(location, current);
  }
  throw new Error('The book provider redirected too many times.');
}

export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get('id'));
  const kind = req.nextUrl.searchParams.get('kind') === 'epub' ? 'epub' : 'text';
  if (!Number.isSafeInteger(id) || id < 1) return error('A valid Project Gutenberg book number is required.', 400, 'invalid_book_id');
  try {
    const rdfUrl = `https://www.gutenberg.org/cache/epub/${id}/pg${id}.rdf`;
    const metadata = await fetchAllowed(rdfUrl, AbortSignal.timeout(7000));
    if (!metadata.ok) return error('That book could not be found in Project Gutenberg.', 404, 'book_not_found');
    const xml = await metadata.text();
    const candidates = kind === 'epub' ? formatUrls(xml, 'application/epub+zip') : formatUrls(xml, 'text/plain');
    const target = kind === 'epub'
      ? candidates.find((url) => url.endsWith('.epub3.images')) || candidates.find((url) => url.endsWith('.epub.images')) || candidates[0]
      : candidates.find((url) => url.endsWith('.txt.utf-8')) || candidates.find((url) => url.endsWith('.txt.utf8')) || candidates[0];
    if (!target) return error(kind === 'epub' ? 'This book has no EPUB edition.' : 'This book has no plain-text edition.', 404, 'format_unavailable');

    const file = await fetchAllowed(target, AbortSignal.timeout(20000));
    if (!file.ok) return error('The book file could not be downloaded.', 502, 'download_failed');
    const length = Number(file.headers.get('content-length') || 0);
    if (length > 35_000_000) return error('This edition is too large to import in one go.', 413, 'file_too_large');
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength > 35_000_000) return error('This edition is too large to import in one go.', 413, 'file_too_large');
    return new Response(bytes, {
      headers: {
        'content-type': kind === 'epub' ? 'application/epub+zip' : 'text/plain; charset=utf-8',
        'content-length': String(bytes.byteLength),
        'cache-control': 'public, max-age=86400',
      },
    });
  } catch (cause) {
    const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
    console.error('[gutenberg] file delivery failed', { name: cause instanceof Error ? cause.name : 'unknown' });
    return error(timedOut ? 'Project Gutenberg took too long to deliver this edition. Try again or choose plain text.' : 'Project Gutenberg could not deliver this edition. Try another format.', timedOut ? 504 : 502, timedOut ? 'provider_timeout' : 'download_failed');
  }
}
