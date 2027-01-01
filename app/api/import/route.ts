import { NextRequest } from 'next/server';
import { error, fetchPublicUrl, json, readLimited, safeHttpUrl } from '@/lib/server/http';
import { parseHTML } from 'linkedom';
import { Readability } from '@mozilla/readability';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;
export async function POST(req: NextRequest) {
  let body: any; try { body = await req.json(); } catch { return error('Send a valid JSON body.'); }
  const url = safeHttpUrl(body?.url);
  if (!url) return error('Enter a public http or https article URL.', 400, 'invalid_url');
  try {
    const r = await fetchPublic(url.toString(), { headers: { accept: 'text/html,application/xhtml+xml' } }, 12000);\n    if (!r) return error('This address is not a reachable public website.', 400, 'unsafe_url');
    if (!r.ok) return error('The page could not be fetched.', 502, 'fetch_failed');
    const type = r.headers.get('content-type') || '';
    if (!type.includes('text/html') && !type.includes('application/xhtml')) return error('This URL is not an HTML article. Upload a PDF or EPUB instead.', 415, 'unsupported_type');
    const html = await readLimited(r, 2_000_000);
    const { document } = parseHTML(html);
    const article = new Readability(document as any).parse();
    const text = article?.textContent?.trim();
    if (!article || !text) return json({ url: url.toString(), title: document.title || url.hostname, site: url.hostname, kind: 'article', readable: false, why: 'This page does not expose enough readable text. You can still keep its link.' });
    const blocks = text.split(/\n{2,}/).map((x) => x.trim()).filter((x) => x.length > 15).slice(0, 600).map((x) => ({ t: 'p', x }));
    return json({
      title: (article.title || document.title || url.hostname).slice(0, 300),
      author: (article.byline || '').slice(0, 200), site: (article.siteName || url.hostname).slice(0, 160),
      about: (article.excerpt || '').slice(0, 600), kind: 'article', readable: blocks.length > 0,
      blocks, url: url.toString(), year: article.publishedTime?.slice(0, 4) || undefined,
      lang: document.documentElement?.getAttribute('lang') || undefined,
    });
  } catch (e) { return error(e instanceof Error ? e.message : 'Article import failed.', 502, 'import_failed'); }
}
