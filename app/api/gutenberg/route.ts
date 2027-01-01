import { NextRequest } from 'next/server';
import { error, fetchWithTimeout, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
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
    const r = await fetchWithTimeout(u.toString(), {}, 10000);
    if (!r.ok) return error('Project Gutenberg search is temporarily unavailable.', 502, 'provider_error');
    const data = await r.json();
    const items = (data.results || []).map((b: any) => {
      const f = b.formats || {};
      const epubUrl = f['application/epub+zip'];
      const textUrl = f['text/plain; charset=utf-8'] || f['text/plain; charset=us-ascii'] || f['text/plain; charset=us-ascii;'] || f['text/plain'];
      return {
        id: b.id, title: b.title, author: (b.authors || []).map((a: any) => a.name).join(', '),
        subjects: b.subjects || [], languages: b.languages || [], downloads: b.download_count || 0,
        epub: !!epubUrl, text: !!textUrl,
        rights: 'Project Gutenberg states this ebook is free of U.S. copyright restrictions; check local law.',
      };
    });
    return json({ items, next: data.next ? page + 1 : undefined, count: data.count || 0 });
  } catch { return error('Could not reach Project Gutenberg. Try again.', 502, 'provider_unavailable'); }
}
