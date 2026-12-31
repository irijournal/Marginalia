'use client';
/**
 * Where are we running, and what can we honestly offer here?
 * The full app has a server behind it. The claude.ai preview has none, but can borrow the
 * viewer's own Claude for Fig, their calendar connector, and private storage.
 */
import { useSyncExternalStore } from 'react';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Reach = 'checking' | 'ready' | 'connect' | 'setup' | 'off';
export type Status = { where: 'web' | 'preview'; fig: Reach; calendar: Reach; links: Reach; books: Reach; cloud: Reach; account?: string; note?: string };
declare global { interface Window { claude?: any } }
declare const __PREVIEW__: boolean | undefined;
export const isPreview = typeof __PREVIEW__ !== 'undefined' && !!__PREVIEW__;

let status: Status = { where: isPreview ? 'preview' : 'web', fig: 'checking', calendar: 'checking', links: isPreview ? 'off' : 'checking', books: isPreview ? 'off' : 'checking', cloud: 'checking' };
const subs = new Set<() => void>();
export const setStatus = (p: Partial<Status>) => { status = { ...status, ...p }; subs.forEach((f) => f()); };
export const getStatus = () => status;
export const useStatus = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => status, () => status);

const uses = new Map<string, Promise<any>>();
/** Asks the preview host for a capability. Null when it is not there, never a hang longer than we can bear. */
export function borrow(name: string): Promise<any | null> {
  let p = uses.get(name);
  if (!p) uses.set(name, (p = (async () => { try { return (await window.claude?.use?.(name)) ?? null; } catch { return null; } })()));
  return p;
}
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const r = await fetch('/api/' + path, json === undefined ? rest : { method: 'POST', ...rest, headers: { 'content-type': 'application/json', ...rest.headers }, body: JSON.stringify(json) });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError((body as any)?.error ?? `The server answered ${r.status}.`, r.status, (body as any)?.code);
  return body as T;
}
export class ApiError extends Error { constructor(m: string, readonly status: number, readonly code?: string) { super(m); } }

export async function lookAround() {
  if (isPreview) {
    borrow('sample').then((s) => setStatus({ fig: s ? 'ready' : 'off' }));
    borrow('mcp').then((m) => setStatus({ calendar: m ? 'connect' : 'off' }));
    borrow('db').then((d) => setStatus({ cloud: d ? 'ready' : 'off' }));
    return;
  }
  try { const s = await api<Partial<Status>>('status'); setStatus({ links: 'ready', books: 'ready', ...s }); }
  catch { setStatus({ fig: 'off', calendar: 'off', links: 'off', books: 'off', cloud: 'off', note: 'The server could not be reached, so only what is saved on this device is available.' }); }
}

/** Hands a finished file to the reader. */
export async function saveFile(name: string, data: Blob | string, type = 'text/plain;charset=utf-8'): Promise<boolean> {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  if (isPreview) { const d = await borrow('downloads'); if (d) { try { await d.save({ filename: name, data: blob }); return true; } catch { return false; } } }
  try { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); return true; } catch { return false; }
}
export async function copyText(t: string): Promise<boolean> { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }

/** Opens a page of the wider web in a new tab, as a real link so that no blocker minds. */
export function openLink(url?: string) { if (!url || !/^https?:/i.test(url)) return; const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); }
