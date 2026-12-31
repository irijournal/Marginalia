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

/* ----- the back button, and the swipe from the edge of a phone that means the same ----- */
/**
 * Turning a page with a swipe can set off a phone's back gesture, and that must never close the book.
 * Whoever holds is asked first, and answers true when it dealt with the step and the page should stay.
 *
 * Every entry in the history carries its number, so a step nobody wanted can be taken again the other way.
 * Once the page has been touched, a spare entry for the same page lies on top as well: going back then slides
 * in the page being read, not a picture of the one before it. It waits for a touch because browsers pass over
 * entries that a page adds by itself.
 */
type Step = { n?: number; hold?: 1 };
type Hold = () => boolean;
const holds: Hold[] = []; let at = 0, spare = false, touched = false, undoing = false, letting = 0;
const here = () => (history.state ?? {}) as Step;
const stand = () => { const s = here(); at = s.n ?? 0; spare = !!s.hold; };
const write = (how: 'pushState' | 'replaceState', to: string, hold?: 1) => { const n = how === 'pushState' ? at + 1 : at; history[how]({ ...(how === 'replaceState' && history.state), n, hold }, '', to); at = n; spare = !!hold; };
const grip = () => { if (!holds.length || !touched || spare) return; try { write('pushState', location.href, 1); } catch { /* too many steps at once: the next touch tries again */ } };
export function holdBack(f: Hold): () => void { holds.push(f); grip(); return () => { const i = holds.lastIndexOf(f); if (i >= 0) holds.splice(i, 1); }; }
const letThrough = (by: number) => { letting = Date.now(); history.go(by); };
function stepped() {
  const { n, hold } = here(), top = holds[holds.length - 1], same = JSON.stringify(parse()) === key;
  if (n === undefined) { try { at++; write('replaceState', location.href); } catch { /* the number is only a help */ } sync(); return; }
  const by = n - at; if (undoing) { undoing = false; stand(); sync(); return; }
  if (by < 0 && Date.now() - letting > 700) {
    touched = false;
    if (same) { at = n; spare = !!hold; if (top?.()) return; if (n > 0 || !top) letThrough(-1); else go('town', true); return; }
    if (top?.()) { undoing = true; history.go(-by); return; }
  }
  letting = 0; stand(); sync();
}
let wired = false;
export function wireRouter() {
  if (wired || typeof window === 'undefined') return; wired = true; if (here().n === undefined) { try { write('replaceState', location.href); } catch { /* as above */ } } stand(); sync();
  addEventListener('popstate', stepped); addEventListener('hashchange', () => { if (!undoing) sync(); });
  const touch = () => { touched = true; if (holds.length && !spare) setTimeout(grip); }; for (const e of ['pointerup', 'touchend', 'mousedown', 'keydown']) addEventListener(e, touch, { capture: true, passive: true });
}
/** Back to the page this one was opened from, or to the town when there is none. */
export function leave(to: Route | Room = 'town') { const steps = spare ? 2 : 1; if (at >= steps) letThrough(-steps); else go(to, true); }
export function go(r: Route | Room, replace = false) {
  const to = href(typeof r === 'string' ? { room: r } : r);
  if ((hashed ? location.hash : location.pathname) !== to) {
    /* A spare entry is used up by going somewhere, so it never has to be walked back through. */
    try { write(replace || spare ? 'replaceState' : 'pushState', to); } catch { if (hashed) location.hash = to; else location.assign(to); }
  }
  sync();
  if (!replace) document.getElementById('room')?.scrollTo?.({ top: 0 });
}
export const whereNow = () => now;
export const useRoute = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now, () => now);
