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
  try { return await fetch(url, { ...init, signal: controller.signal, redirect: 'follow', headers: { 'user-agent': 'Marginalia/1.0 (reading app)', ...(init.headers || {}) } }); }
  finally { clearTimeout(timer); }
}
function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const p = ip.split('.').map(Number), a=p[0], b=p[1], c=p[2];
    return a===0 || a===10 || a===127 || a>=224 || (a===100&&b>=64&&b<=127) ||
      (a===169&&b===254) || (a===172&&b>=16&&b<=31) ||
      (a===192&&(b===0||b===168)) || (a===198&&(b===18||b===19||b===51&&c===100)) ||
      (a===203&&b===0&&c===113);
  }
  if (isIP(ip) === 6) {
    const x=ip.toLowerCase();
    if (x==='::' || x==='::1' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('ff')) return true;
    const mapped=/::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    return mapped ? privateIp(mapped[1]) : false;
  }
  return isIP(ip) === 0 ? false : true;
}
export function safeHttpUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || privateIp(h)) return null;
    return u;
  } catch { return null; }
}
/** Fetch a user-supplied URL without following a redirect until its destination is checked too. */
export async function fetchPublicUrl(raw: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  let current = safeHttpUrl(raw);
  if (!current) throw new Error('Only public http and https addresses can be fetched.');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), ms);
  try {
    for (let hop=0; hop<=5; hop++) {
      const host=current.hostname.replace(/^\[|\]$/g,'');
      const addresses = isIP(host) ? [{ address:host }] : await lookup(host,{all:true,verbatim:true});
      if (!addresses.length || addresses.some(x=>privateIp(x.address))) throw new Error('This address resolves to a private or restricted network and cannot be fetched.');
      const response = await fetch(current.toString(), { ...init, signal:controller.signal, redirect:'manual', headers:{'user-agent':'Marginalia/1.0 (reading app)',...(init.headers||{})} });
      if (![301,302,303,307,308].includes(response.status)) return response;
      const location=response.headers.get('location');
      if (!location || hop===5) { await response.body?.cancel(); throw new Error('The source redirected too many times.'); }
      const next=safeHttpUrl(new URL(location,current).toString());
      await response.body?.cancel();
      if (!next) throw new Error('The source redirected to an unsafe address.');
      current=next;
    }
    throw new Error('The source redirected too many times.');
  } finally { clearTimeout(timer); }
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
