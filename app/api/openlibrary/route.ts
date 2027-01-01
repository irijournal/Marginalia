import { NextRequest } from 'next/server';
import { error, fetchWithTimeout, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || req.nextUrl.searchParams.get('search') || '').trim().slice(0, 180);
  const page = Math.max(1, Math.min(100, Number(req.nextUrl.searchParams.get('page') || 1) || 1));
  if (!q) return error('Search for a title or author.', 400, 'query_required');
  try {
    const u = new URL('https://openlibrary.org/search.json');
    u.searchParams.set('q', q); u.searchParams.set('page', String(page)); u.searchParams.set('limit', '20');
    u.searchParams.set('fields', 'key,title,author_name,first_publish_year,first_publisher,subject,cover_i,id_gutenberg,ebook_access');
    const r = await fetchWithTimeout(u.toString(), { headers: { accept: 'application/json' } }, 10000);
    if (!r.ok) return error('Open Library search is temporarily unavailable.', 502, 'provider_error');
    const d = await r.json();
    const items = (d.docs || []).map((b: any) => ({
      key: b.key, title: b.title || 'Untitled', author: (b.author_name || []).join(', '),
      year: b.first_publish_year ? String(b.first_publish_year) : undefined,
      publisher: b.first_publisher, subjects: (b.subject || []).slice(0, 12),
      cover: b.cover_i || undefined, gutenberg: b.id_gutenberg?.[0] ? String(b.id_gutenberg[0]) : undefined,
      access: b.ebook_access === 'public' ? 'public' : b.ebook_access === 'borrowable' ? 'borrow' : 'none',
    }));
    return json({ items, count: d.numFound || 0, page });
  } catch { return error('Could not reach Open Library. Try again.', 502, 'provider_unavailable'); }
}
