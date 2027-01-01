import { NextRequest } from 'next/server';
import { error, fetchWithTimeout, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const language = (req.nextUrl.searchParams.get('language') || 'en').slice(0, 8);
  try {
    const r = await fetchWithTimeout('https://poetrydb.org/random', { headers: { accept: 'application/json' }, next: { revalidate: 900 } as RequestInit }, 9000);
    if (!r.ok) throw new Error('provider');
    const d = await r.json(); const p = Array.isArray(d) ? d[0] : null;
    if (!p?.lines?.length) throw new Error('empty');
    return json({ poem: { title: p.title, poet: p.author, author: p.author, lines: p.lines, source: { kind: 'link', name: 'PoetryDB', url: 'https://poetrydb.org' }, language } });
  } catch { return error('The poem service is unavailable right now. Your saved anthology is still available.', 502, 'provider_unavailable'); }
}
