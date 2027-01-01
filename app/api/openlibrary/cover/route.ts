import { NextRequest } from 'next/server';
import { error, fetchWithTimeout } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || '';
  const size = req.nextUrl.searchParams.get('size') || 'L';
  if (!/^\d{1,12}$/.test(id) || !['S','M','L'].includes(size)) return error('A valid Open Library cover id is required.', 400, 'invalid_cover');
  try {
    const r = await fetchWithTimeout('https://covers.openlibrary.org/b/id/' + id + '-' + size + '.jpg?default=false', {}, 9000);
    if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) return error('No cover image is available.', 404, 'cover_not_found');
    const bytes = await r.arrayBuffer();
    if (bytes.byteLength > 4_000_000) return error('The cover image is too large.', 413, 'cover_too_large');
    return new Response(bytes, { headers: { 'content-type': r.headers.get('content-type') || 'image/jpeg', 'cache-control': 'public, max-age=604800' } });
  } catch { return error('The cover service is unavailable.', 502, 'cover_unavailable'); }
}
