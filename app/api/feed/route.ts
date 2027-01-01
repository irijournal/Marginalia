import { NextRequest } from 'next/server';
import { error, fetchPublicUrl, json, readLimited, safeHttpUrl } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const url = safeHttpUrl(req.nextUrl.searchParams.get('url'));
  if (!url) return error('Enter a public RSS or Atom feed URL.', 400, 'invalid_url');
  try {
    const r = await fetchPublic(url.toString(), { headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' } }, 12000);\n    if (!r) return error('This address is not a reachable public feed.', 400, 'unsafe_url');
    if (!r.ok) return error('The feed could not be fetched.', 502, 'fetch_failed');
    const xml = await readLimited(r, 1_500_000);
    const items = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].slice(0, 40).map(([raw]) => {
      const pick = (tag: string) => { const m = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(raw); return m?.[1]?.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim(); };
      const linkTag = /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i.exec(raw)?.[1];
      return { title: pick('title') || 'Untitled', url: linkTag || pick('link') || '', date: pick('published') || pick('pubDate') || pick('updated') || '', about: (pick('summary') || pick('description') || '').slice(0, 1200), author: pick('author') || pick('creator') || undefined };
    }).filter((x) => /^https?:/.test(x.url));
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(xml)?.[1]?.replace(/<[^>]+>/g, '').trim() || url.hostname;
    return json({ title, url: url.toString(), items });
  } catch { return error('Could not read this feed. Check that it is a public RSS or Atom URL.', 502, 'feed_failed'); }
}
