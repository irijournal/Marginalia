import { error, fetchWithTimeout, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const r = await fetchWithTimeout('https://poetrydb.org/random', { headers: { accept: 'application/json' } }, 9000);
    if (!r.ok) throw new Error('provider');
    const d = await r.json(); const p = Array.isArray(d) ? d[0] : null;
    if (!p?.lines?.length) throw new Error('empty');
    return json({ title: p.title, author: p.author, lines: p.lines, url: 'https://poetrydb.org' });
  } catch { return error('The poem service is unavailable right now. Your saved anthology is still available.', 502, 'provider_unavailable'); }
}
