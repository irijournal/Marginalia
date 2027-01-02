import { NextRequest, NextResponse } from 'next/server';
import { error } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || req.nextUrl.searchParams.get('topic') || '').trim().slice(0, 180);
  const lang = (req.nextUrl.searchParams.get('lang') || '').trim().slice(0, 8);
  const page = Math.max(1, Math.min(100, Number(req.nextUrl.searchParams.get('page') || 1) || 1));
  if (!q) return error('Search for a title, author or subject.', 400, 'query_required');
  const u = new URL('https://gutendex.com/books/');
  u.searchParams.set(req.nextUrl.searchParams.has('topic') ? 'topic' : 'search', q);
  if (lang) u.searchParams.set('languages', lang);
  u.searchParams.set('page', String(page));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    let r: Response | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        r = await fetch(u.toString(), { signal: controller.signal, headers: { 'user-agent': 'Marginalia/1.0 (reading app)' } });
        break;
      } catch (e) {
        lastError = e;
        if (attempt === 0 && !controller.signal.aborted) await new Promise((resolve) => setTimeout(resolve, 250));
        else throw e;
      }
    }
    if (!r) throw lastError ?? new Error('No response from catalogue provider');
    if (!r.ok) {
      console.error('[gutenberg] provider returned non-OK status', r.status);
      return error('Project Gutenberg search is temporarily unavailable. Try again shortly.', 502, 'provider_error');
    }
    const data: any = await r.json();
    const items = (data.results || []).map((b: any) => {
      const f = b.formats || {};
      const epubUrl = f['application/epub+zip'];
      const textUrl = f['text/plain; charset=utf-8'] || f['text/plain; charset=us-ascii'] || f['text/plain; charset=us-ascii;'] || f['text/plain'];
      return {
        id: b.id, title: b.title, author: (b.authors || []).map((a: any) => a.name).join(', '),
        subjects: (b.subjects || []).slice(0, 6), languages: (b.languages || []).slice(0, 3),
        epub: !!epubUrl, text: !!textUrl,
        rights: 'Project Gutenberg states this ebook is free of U.S. copyright restrictions; check local law.',
      };
    });
    return NextResponse.json({ items, next: data.next ? page + 1 : undefined, count: data.count || 0 }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch (e) {
    const cause = e as Error & { cause?: { code?: string } };
    const timedOut = controller.signal.aborted || cause?.name === 'AbortError';
    console.error('[gutenberg] search request failed', { name: cause?.name, causeCode: cause?.cause?.code, message: cause?.message });
    return error(timedOut ? 'Project Gutenberg took too long to respond. Try again.' : 'Could not reach Project Gutenberg. Try again.', timedOut ? 504 : 502, timedOut ? 'provider_timeout' : 'provider_unavailable');
  } finally {
    clearTimeout(timer);
  }
}
