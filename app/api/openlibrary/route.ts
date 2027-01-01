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
    const r = await fetchWithTimeout(u.toString(), { headers: { 'accept': 'application/json' } }, 10000);
    if (!r.ok) return error('Open Library search is temporarily unavailable.', 502, 'provider_error');
    const d = await r.json();
    const results = (d.docs || []).map((b: any) => ({
      key: b.key, title: b.title || 'Untitled', author: (b.author_name || []).join(', '),
      authors: b.author_name || [], year: b.first_publish_year ? String(b.first_publish_year) : undefined,
      isbn: b.isbn?.[0], editionCount: b.edition_count || 0, subjects: (b.subject || []).slice(0, 12),
      cover: b.cover_i ? 'https://covers.openlibrary.org/b/id/' + b.cover_i + '-L.jpg' : null,
      url: b.key ? 'https://openlibrary.org' + b.key : null,
    }));
    return json({ count: d.numFound || 0, page, results });
  } catch { return error('Could not reach Open Library. Try again.', 502, 'provider_unavailable'); }
}
