import { NextRequest } from 'next/server';
import { error, fetchWithTimeout, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || req.nextUrl.searchParams.get('search') || '').trim().slice(0, 180);
  const page = Math.max(1, Math.min(100, Number(req.nextUrl.searchParams.get('page') || 1) || 1));
  if (!q) return error('Search for a title, author or subject.', 400, 'query_required');
  try {
    const u = new URL('https://gutendex.com/books/');
    u.searchParams.set('search', q); u.searchParams.set('page', String(page));
    const r = await fetchWithTimeout(u.toString(), { next: { revalidate: 3600 } as RequestInit }, 10000);
    if (!r.ok) return error('Project Gutenberg search is temporarily unavailable.', 502, 'provider_error');
    const data = await r.json();
    const results = (data.results || []).map((b: any) => ({
      id: b.id, title: b.title, authors: (b.authors || []).map((a: any) => a.name),
      author: (b.authors || []).map((a: any) => a.name).join(', '),
      subjects: b.subjects || [], languages: b.languages || [], downloads: b.download_count || 0,
      cover: b.formats?.['image/jpeg'] || null,
      formats: b.formats || {},
      textUrl: b.formats?.['text/plain; charset=utf-8'] || b.formats?.['text/plain; charset=us-ascii'] || b.formats?.['text/plain'] || null,
      epubUrl: b.formats?.['application/epub+zip'] || null,
    }));
    return json({ count: data.count || 0, next: data.next || null, previous: data.previous || null, results });
  } catch { return error('Could not reach Project Gutenberg. Try again.', 502, 'provider_unavailable'); }
}
