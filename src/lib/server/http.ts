import { NextResponse } from 'next/server';

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function error(message: string, status = 400, code?: string) {
  return json({ error: message, ...(code ? { code } : {}) }, status);
}
export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...init, signal: controller.signal, redirect: 'follow', headers: { 'user-agent': 'Marginalia/1.0 (reading app)', ...(init.headers || {}) } }); }
  finally { clearTimeout(timer); }
}
export function safeHttpUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.localhost') || h === '::1' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === '0.0.0.0') return null;
    return u;
  } catch { return null; }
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
