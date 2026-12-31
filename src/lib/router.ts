'use client';
import { useSyncExternalStore } from 'react';

export type Room = 'town' | 'library' | 'read' | 'poetry' | 'collected' | 'ideas' | 'settings' | 'observatory' | 'club' | 'almanac' | 'letterbox';
export type Route = { room: Room; id?: string; sub?: string };
const ROOMS: Room[] = ['town', 'library', 'read', 'poetry', 'collected', 'ideas', 'settings', 'observatory', 'club', 'almanac', 'letterbox'];
/** The preview is a single static page, so it keeps its place after the #. */
let hashed = false;
export const useHashes = () => { hashed = true; };

function parse(): Route {
  if (typeof location === 'undefined') return { room: 'town' };
  const parts = hashed ? location.hash.slice(1).split('-') : location.pathname.split('/').filter(Boolean);
  const first = parts[0] === 'studio' ? 'settings' : parts[0];
  return ROOMS.includes(first as Room) ? { room: first as Room, id: parts[1] || undefined, sub: parts[2] || undefined } : { room: 'town' };
}
export function href(r: Route): string {
  const name = r.room === 'settings' && hashed ? 'studio' : r.room;
  const parts = [name, r.id, r.sub].filter(Boolean) as string[];
  return hashed ? '#' + parts.join('-') : r.room === 'town' && !r.id ? '/' : '/' + parts.join('/');
}
let now: Route = { room: 'town' };
let key = '';
const subs = new Set<() => void>();
const sync = () => { const n = parse(); const k = JSON.stringify(n); if (k !== key) { key = k; now = n; subs.forEach((f) => f()); } };
let wired = false;
export function wireRouter() { if (wired || typeof window === 'undefined') return; wired = true; addEventListener('popstate', sync); addEventListener('hashchange', sync); sync(); }
export function go(r: Route | Room, replace = false) {
  const to = href(typeof r === 'string' ? { room: r } : r);
  if (hashed) { if (replace) history.replaceState(null, '', to); else if (location.hash !== to) location.hash = to; }
  else if (location.pathname !== to) history[replace ? 'replaceState' : 'pushState'](null, '', to);
  sync();
  if (!replace) document.getElementById('room')?.scrollTo?.({ top: 0 });
}
export const useRoute = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now, () => now);
