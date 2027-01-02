import { NextRequest, NextResponse } from 'next/server';
import { error, fetchWithTimeout, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || req.nextUrl.searchParams.get('topic') || '').trim().slice(0, 180);
  const lang = (req.nextUrl.searchParams.get('lang') || '').trim().slice(0, 8);
  const page = Math.max(1, Math.min(100, Number(req.nextUrl.searchParams.get('page') || 1) || 1));
  if (!q) return error('Search for a title, author or subject.', 400, 'query_required');
  try {
    const u = new URL('https://gutendex.com/books/');
    u.searchParams.set(req.nextUrl.searchParams.has('topic') ? 'topic' : 'search', q);
    if (lang) u.searchParams.set('languages', lang);
    u.searchParams.set('page', String(page));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let data: any;
    try {
      const r = await fetch(u.toString(), { signal: controller.signal, headers: { 'user-agent': 'Marginalia/1.0 (reading app)' } });
      if (!r.ok) return error('Project Gutenberg search is temporarily unavailable.', 502, 'provider_error');
      data = await r.json();
    } finally { clearTimeout(timer); }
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
  } catch { return error('Could not reach Project Gutenberg. Try again.', 502, 'provider_unavailable'); }
}
