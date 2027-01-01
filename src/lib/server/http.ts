import { NextResponse } from 'next/server';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function error(message: string, status = 400, code?: string) {
  return json({ error: message, ...(code ? { code } : {}) }, status);
}
export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...init, redirect: init.redirect ?? 'follow', signal: controller.signal, headers: { 'user-agent': 'Marginalia/1.0 (reading app)', ...(init.headers || {}) } }); }
  finally { clearTimeout(timer); }
}
export function safeHttpUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h === 'metadata.google.internal' || h === '::1' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === '0.0.0.0') return null;
    return u;
  } catch { return null; }
}
function privateAddress(ip: string) {
  if (isIP(ip) === 4) {
    const a = ip.split('.').map(Number), [x,y] = a;
    return x === 0 || x === 10 || x === 127 || (x === 100 && y >= 64 && y <= 127) ||
      (x === 169 && y === 254) || (x === 172 && y >= 16 && y <= 31) ||
      (x === 192 && y === 168) || (x === 192 && y === 0) ||
      (x === 198 && (y === 18 || y === 19 || y === 51)) ||
      (x === 203 && y === 0 && a[2] === 113) || x >= 224;
  }
  if (isIP(ip) === 6) {
    const h = ip.toLowerCase();
    return h === '::' || h === '::1' || h.startsWith('fc') || h.startsWith('fd') ||
      h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') ||
      h.startsWith('feb') || h.startsWith('ff') || h.startsWith('::ffff:');
  }
  return true;
}
async function publicHost(u: URL) {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return !privateAddress(host);
  try { const addresses = await lookup(host, { all: true, verbatim: true }); return addresses.length > 0 && addresses.every((a) => !privateAddress(a.address)); }
  catch { return false; }
}
/** Fetch an arbitrary user-supplied URL only after DNS checks; redirects are revalidated too. */
export async function fetchPublic(raw: string, init: RequestInit = {}, ms = 12000): Promise<Response | null> {
  let u = safeHttpUrl(raw); if (!u) return null;
  for (let hop = 0; hop <= 3; hop++) {
    if (!(await publicHost(u))) return null;
    const r = await fetchWithTimeout(u.toString(), { ...init, redirect: 'manual' }, ms);
    if (![301,302,303,307,308].includes(r.status)) return r;
    const location = r.headers.get('location'); await r.body?.cancel();
    if (!location || hop === 3) return null;
    const next = safeHttpUrl(new URL(location, u).toString()); if (!next) return null; u = next;
  }
  return null;
}
export async function readLimited(res: Response, max = 2_000_000): Promise<string> {
  const len = Number(res.headers.get('content-length') || 0);
  if (len > max) throw new Error('The source is too large to import.');
  const reader = res.body?.getReader(); if (!reader) return '';
  const chunks: Uint8Array[] = []; let total = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > max) { await reader.cancel(); throw new Error('The source is too large to import.'); } chunks.push(value); }
  const all = new Uint8Array(total); let at = 0; for (const c of chunks) { all.set(c, at); at += c.length; }
  return new TextDecoder().decode(all);
}
