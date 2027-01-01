import { NextRequest } from 'next/server';
import { error, fetchWithTimeout, json, readLimited, safeHttpUrl } from '@/lib/server/http';
import { parseHTML } from 'linkedom';
import { Readability } from '@mozilla/readability';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;
export async function POST(req: NextRequest) {
  let body: any; try { body = await req.json(); } catch { return error('Send a valid JSON body.'); }
  const url = safeHttpUrl(body?.url);
  if (!url) return error('Enter a public http or https article URL.', 400, 'invalid_url');
  try {
    const r = await fetchWithTimeout(url.toString(), { headers: { accept: 'text/html,application/xhtml+xml' } }, 12000);
    if (!r.ok) return error('The page could not be fetched.', 502, 'fetch_failed');
    const type = r.headers.get('content-type') || '';
    if (!type.includes('text/html') && !type.includes('application/xhtml')) return error('This URL is not an HTML article. Upload a PDF or EPUB instead.', 415, 'unsupported_type');
    const html = await readLimited(r, 2_000_000);
    const { document } = parseHTML(html);
    const article = new Readability(document as any).parse();
    if (!article?.textContent?.trim()) return error('No readable article text was found on this page.', 422, 'no_article');
    return json({
      title: (article.title || document.title || url.hostname).slice(0, 300),
      author: (article.byline || '').slice(0, 200),
      site: (article.siteName || url.hostname).slice(0, 160),
      excerpt: (article.excerpt || '').slice(0, 600),
      text: article.textContent.trim().slice(0, 500_000),
      url: url.toString(),
      published: article.publishedTime || undefined,
    });
  } catch (e) { return error(e instanceof Error ? e.message : 'Article import failed.', 502, 'import_failed'); }
}
