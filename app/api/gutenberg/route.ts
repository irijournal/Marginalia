import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { error } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

type GutenbergItem = {
  id: number; title: string; author: string; subjects: string[];
  languages: string[]; downloads: number; epub: boolean; text: boolean; rights: string;
};
const rights = 'Project Gutenberg states this ebook is free of U.S. copyright restrictions; check local law.';
const cacheHeaders = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' };

async function indexedSearch(q: string, subject: boolean, lang: string, page: number) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`${url}/rest/v1/rpc/search_gutenberg`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          search_query: q, search_subject: subject, language_filter: lang || null,
          result_limit: 20, result_offset: (page - 1) * 20,
        }),
        signal: AbortSignal.timeout(2500),
        cache: 'no-store',
      });
      if (!response.ok) {
        if (response.status >= 500 && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          continue;
        }
        console.error('[gutenberg] indexed search returned non-OK status', response.status);
        return null;
      }
      const data = await response.json();
      if (!Array.isArray(data) || !data.length) return null;
      const items: GutenbergItem[] = data.map((book: any) => ({
        id: book.id, title: book.title, author: book.author || '',
        subjects: (book.subjects || []).slice(0, 6), languages: (book.languages || []).slice(0, 3),
        downloads: book.downloads || 0, epub: !!book.epub, text: !!book.text, rights, formatCheck: true,
      }));
      return { items, next: items.length === 20 && page < 50 ? page + 1 : undefined, count: 0 };
    } catch (cause) {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        continue;
      }
      console.error('[gutenberg] indexed search failed; falling back to provider', {
        name: cause instanceof Error ? cause.name : 'unknown',
      });
    }
  }
  return null;
}
async function providerSearch(q: string, subject: boolean, lang: string, page: number) {
  const u = new URL('https://gutendex.com/books/');
  u.searchParams.set(subject ? 'topic' : 'search', q);
  if (lang) u.searchParams.set('languages', lang);
  u.searchParams.set('page', String(page));
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(u.toString(), {
        signal: AbortSignal.timeout(4500),
        headers: { 'user-agent': 'Marginalia/1.0 (reading app)' },
      });
      if (!response.ok) throw new Error(`Gutendex returned HTTP ${response.status}.`);
      const data = await response.json();
      const items: GutenbergItem[] = (data.results || []).map((book: any) => {
        const formats = book.formats || {};
        return {
          id: book.id, title: book.title,
          author: (book.authors || []).map((author: any) => author.name).join(', '),
          subjects: (book.subjects || []).slice(0, 6), languages: (book.languages || []).slice(0, 3),
          downloads: book.download_count || 0,
          epub: !!formats['application/epub+zip'],
          text: !!(formats['text/plain; charset=utf-8'] || formats['text/plain; charset=us-ascii'] || formats['text/plain']),
          rights,
        };
      });
      return { items, next: data.next ? page + 1 : undefined, count: data.count || 0 };
    } catch (cause) {
      lastError = cause;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Catalogue provider unavailable.');
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || req.nextUrl.searchParams.get('topic') || '').trim().slice(0, 180);
  const subject = req.nextUrl.searchParams.has('topic');
  const lang = (req.nextUrl.searchParams.get('lang') || '').trim().slice(0, 8);
  const page = Math.max(1, Math.min(50, Number(req.nextUrl.searchParams.get('page') || 1) || 1));
  if (q.length < 2) return error('Search for at least two characters.', 400, 'query_required');
  try {
    const indexed = await indexedSearch(q, subject, lang, page);
    const result = indexed ?? await providerSearch(q, subject, lang, page);
    return NextResponse.json(result, { headers: cacheHeaders });
  } catch (cause) {
    const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
    console.error('[gutenberg] search failed', { name: cause instanceof Error ? cause.name : 'unknown' });
    return error(timedOut ? 'Project Gutenberg took too long to respond. Try again.' : 'Project Gutenberg search is temporarily unavailable. Try again shortly.', timedOut ? 504 : 502, timedOut ? 'provider_timeout' : 'provider_unavailable');
  }
}
