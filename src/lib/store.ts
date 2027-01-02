'use client';
/**
 * The filing cabinet. Memory is the source of truth while the app is open; every change
 * is written to IndexedDB straight away, and announced so a cloud copy can follow along.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { COLLS, type CollName, type Collections, type Id } from './types';
import { DEFAULT_PREFS, type Prefs } from './prefs';

export const uid = () => {
  const a = new Uint8Array(12);
  (globalThis.crypto ?? { getRandomValues: (x: Uint8Array) => x.forEach((_, i) => (x[i] = Math.random() * 256)) }).getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
};

type Mem = { [K in CollName]: Map<Id, Collections[K]> };
const mem = Object.fromEntries(COLLS.map((c) => [c, new Map()])) as unknown as Mem;
const snaps = new Map<CollName, unknown[]>();
const subs = new Map<string, Set<() => void>>();
const tell = (key: string) => subs.get(key)?.forEach((f) => f());
const listen = (key: string, f: () => void) => { let s = subs.get(key); if (!s) subs.set(key, (s = new Set())); s.add(f); return () => { s!.delete(f); }; };

/* ---------- IndexedDB ---------- */
let idb: Promise<IDBDatabase | null> | undefined;
export function openIdb(): Promise<IDBDatabase | null> {
  idb ??= new Promise((ok) => {
    try {
      const q = indexedDB.open('marginalia', 1);
      q.onupgradeneeded = () => { for (const s of ['recs', 'blobs', 'meta']) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s); };
      q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); ok(q.result); };
      q.onerror = () => ok(null); q.onblocked = () => ok(null);
    } catch { ok(null); }
  });
  return idb;
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

let durable = true;
// Personal records are partitioned by authenticated identity. Book blobs deliberately stay shared on-device.
let activeScope = 'device';
const scopedKey = (key: string) => activeScope === 'device' ? key : `user:${activeScope}::${key}`;
const belongsToScope = (key: string, scope = activeScope) => scope === 'device' ? !key.includes('::') : key.startsWith(`user:${scope}::`);
const unscopedKey = (key: string, scope = activeScope) => scope === 'device' ? key : key.slice(`user:${scope}::`.length);
/** False when this browser will not let us keep anything between visits. */
export const isDurable = () => durable;

const dirty = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | undefined;
const savedAt = { t: 0, failed: false };
async function flush() {
  clearTimeout(timer); timer = undefined;
  if (!dirty.size) return;
  const batch = [...dirty]; dirty.clear();
  const d = await openIdb();
  if (!d) { durable = false; tell('saved'); return; }
  try {
    const tx = d.transaction(['recs', 'meta'], 'readwrite');
    for (const [k, v] of batch) { const raw = k.includes('::') ? k.slice(k.indexOf('::') + 2) : k; const s = tx.objectStore(raw.startsWith('meta/') ? 'meta' : 'recs'); if (v === null) s.delete(k); else s.put(v, k); }
    tx.commit?.(); // sent off at once, so it also lands when the page is being closed
    await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); });
    savedAt.t = Date.now(); savedAt.failed = false;
    channel?.postMessage(batch.map(([k]) => k));
  } catch {
    for (const [k, v] of batch) if (!dirty.has(k)) dirty.set(k, v);
    savedAt.failed = true; timer = setTimeout(flush, 2500);
  }
  tell('saved');
}
const queue = (k: string, v: unknown) => { dirty.set(scopedKey(k), v); timer ??= setTimeout(flush, 120); };
export const flushNow = flush;
export const useSaved = () => useSyncExternalStore((f) => listen('saved', f), () => (savedAt.failed ? -1 : savedAt.t), () => 0);

let channel: BroadcastChannel | undefined;

/* ---------- change feed (for the cloud copy) ---------- */
export type Change = { coll: CollName; id: Id; rec: Collections[CollName] | null };
const feeds = new Set<(c: Change) => void>();
export const onChange = (f: (c: Change) => void) => { feeds.add(f); return () => { feeds.delete(f); }; };
const prefFeeds = new Set<(p: Prefs) => void>();
export const onPrefs = (f: (p: Prefs) => void) => { prefFeeds.add(f); return () => { prefFeeds.delete(f); }; };

/* ---------- reading and writing ---------- */
export function all<K extends CollName>(c: K): Collections[K][] {
  let s = snaps.get(c);
  if (!s) snaps.set(c, (s = [...mem[c].values()]));
  return s as Collections[K][];
}
export const get = <K extends CollName>(c: K, id: Id | undefined): Collections[K] | undefined => (id ? (mem[c].get(id) as Collections[K] | undefined) : undefined);

function touch(c: CollName, id: Id) { snaps.delete(c); tell(c); tell(c + '/' + id); }

type Fresh<T> = Omit<T, 'id' | 'at' | 'up'> & { id?: Id; at?: number };
let hush = false;
/** Changes made inside are kept here but not announced: used for the starter shelf. */
export async function quietly(f: () => Promise<void> | void) { hush = true; try { await f(); } finally { hush = false; } }
const announce = (c: Change) => { if (!hush) feeds.forEach((f) => f(c)); };
export function put<K extends CollName>(c: K, rec: Fresh<Collections[K]>): Collections[K] {
  const now = Date.now();
  const full = { ...rec, id: rec.id ?? uid(), at: rec.at ?? now, up: now } as unknown as Collections[K];
  (mem[c] as Map<Id, Collections[K]>).set(full.id, full);
  touch(c, full.id); queue(c + '/' + full.id, full); announce({ coll: c, id: full.id, rec: full });
  return full;
}
export function patch<K extends CollName>(c: K, id: Id, part: Partial<Collections[K]> | ((r: Collections[K]) => Partial<Collections[K]>)): Collections[K] | undefined {
  const old = get(c, id);
  if (!old) return undefined;
  const next = { ...old, ...(typeof part === 'function' ? part(old) : part), id, up: Date.now() } as Collections[K];
  (mem[c] as Map<Id, Collections[K]>).set(id, next);
  touch(c, id); queue(c + '/' + id, next); announce({ coll: c, id, rec: next });
  return next;
}
export function drop(c: CollName, id: Id) {
  if (!mem[c].delete(id)) return;
  touch(c, id); queue(c + '/' + id, null); announce({ coll: c, id, rec: null });
}
/** A record that arrived from elsewhere: newer wins, and it is not announced again. */
export function receive<K extends CollName>(c: K, id: Id, rec: Collections[K] | null, gone = Infinity) {
  const mine = get(c, id);
  if (rec === null) { if (mine && mine.up <= gone) { mem[c].delete(id); touch(c, id); queue(c + '/' + id, null); } return; }
  if (mine && mine.up >= rec.up) return;
  (mem[c] as Map<Id, Collections[K]>).set(id, rec); touch(c, id); queue(c + '/' + id, rec);
}

export function useAll<K extends CollName>(c: K): Collections[K][] {
  return useSyncExternalStore(useCallback((f) => listen(c, f), [c]), () => all(c), () => EMPTY as Collections[K][]);
}
export function useOne<K extends CollName>(c: K, id: Id | undefined): Collections[K] | undefined {
  return useSyncExternalStore(useCallback((f) => listen(c + '/' + id, f), [c, id]), () => get(c, id), () => undefined);
}
const EMPTY: never[] = [];

/* ---------- preferences ---------- */
let prefs: Prefs = DEFAULT_PREFS;
export const getPrefs = () => prefs;
export function setPrefs(part: Partial<Prefs> | ((p: Prefs) => Partial<Prefs>), quiet = false) {
  prefs = { ...prefs, ...(typeof part === 'function' ? part(prefs) : part), up: quiet ? prefs.up : Date.now() };
  tell('prefs'); queue('meta/prefs', prefs); if (!quiet) prefFeeds.forEach((f) => f(prefs));
}
export function receivePrefs(p: Prefs) { if (p.up > prefs.up) { prefs = merge(DEFAULT_PREFS, p); tell('prefs'); queue('meta/prefs', prefs); } }
export const usePrefs = () => useSyncExternalStore((f) => listen('prefs', f), () => prefs, () => DEFAULT_PREFS);

/** New settings appear with their defaults when an older save is opened. */
function merge<T>(base: T, over: unknown): T {
  if (over === undefined || over === null) return base;
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over as T;
  const out: Record<string, unknown> = { ...(base as object), ...(over as object) };
  for (const k of Object.keys(base as object)) out[k] = merge((base as Record<string, unknown>)[k], (over as Record<string, unknown>)[k]);
  return out as T;
}

/* ---------- files and long texts ---------- */
const loose = new Map<string, unknown>();
export async function saveBlob(key: string, value: Blob | string | object) {
  loose.set(key, value);
  const d = await openIdb();
  if (!d) { durable = false; return false; }
  try { const tx = d.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(value, key); await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); }); if (value instanceof Blob) loose.delete(key); return true; } catch { return false; }
}
export async function loadBlob<T = unknown>(key: string): Promise<T | undefined> {
  if (loose.has(key)) return loose.get(key) as T;
  const d = await openIdb();
  if (!d) return undefined;
  try { return (await req(d.transaction('blobs').objectStore('blobs').get(key))) as T | undefined; } catch { return undefined; }
}
export async function dropBlob(key: string) { loose.delete(key); const d = await openIdb(); if (d) try { d.transaction('blobs', 'readwrite').objectStore('blobs').delete(key); } catch { /* already gone */ } }
export async function getMeta<T>(key: string): Promise<T | undefined> { const d = await openIdb(); if (!d) return undefined; try { return (await req(d.transaction('meta').objectStore('meta').get('meta/' + key))) as T; } catch { return undefined; } }
export const setMeta = (key: string, v: unknown) => queue('meta/' + key, v);

/* ---------- opening up ---------- */
let opened: Promise<boolean> | undefined;
/** Resolves to true when this is a first visit. */
export function openStore(): Promise<boolean> {
  opened ??= (async () => {
    const d = await openIdb();
    if (!d) { durable = false; return true; }
    const tx = d.transaction(['recs', 'meta']);
    const [keys, vals, metaKeys, metaVals] = await Promise.all([req(tx.objectStore('recs').getAllKeys()), req(tx.objectStore('recs').getAll()), req(tx.objectStore('meta').getAllKeys()), req(tx.objectStore('meta').getAll())]);
    const relevant = keys.map((k, i) => ({ key: String(k), value: vals[i] })).filter(x => belongsToScope(x.key));
    relevant.forEach(({ key, value }) => { const raw = unscopedKey(key); const [c, id] = raw.split('/') as [CollName, Id]; if (mem[c] && !mem[c].has(id)) (mem[c] as Map<Id, unknown>).set(id, value); });
    const prefIndex = metaKeys.findIndex(k => String(k) === scopedKey('meta/prefs'));
    const p = prefIndex >= 0 ? metaVals[prefIndex] : undefined;
    COLLS.forEach((c) => { snaps.delete(c); tell(c); });
    if (p) { prefs = merge(DEFAULT_PREFS, p); tell('prefs'); }
    try {
      channel = new BroadcastChannel('marginalia');
      channel.onmessage = async (e: MessageEvent<string[]>) => {
        const t = d.transaction(['recs', 'meta']);
        for (const k of e.data) {
          if (!belongsToScope(k) || dirty.has(k)) continue;
          const raw = unscopedKey(k);
          if (raw === 'meta/prefs') { const v = await req(t.objectStore('meta').get(k)); if (v) { prefs = merge(DEFAULT_PREFS, v); tell('prefs'); } continue; }
          if (raw.startsWith('meta/')) continue;
          const [c, id] = raw.split('/') as [CollName, Id];
          const v = await req(t.objectStore('recs').get(k));
          if (v) (mem[c] as Map<Id, unknown>).set(id, v); else mem[c].delete(id);
          touch(c, id);
        }
      };
    } catch { /* one tab is fine too */ }
    try { void navigator.storage?.persist?.(); } catch { /* not offered here */ }
    addEventListener('pagehide', () => { void flush(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
    return relevant.length === 0 && !p;
  })();
  return opened;
}
/** Switch the in-memory and IndexedDB record namespace. Device-only book blobs are untouched. */
let scopeEpoch = 0;
export async function switchAccountScope(next: string | null) {
  const scope = next ? next : 'device';
  if (scope === activeScope) return;
  const epoch = ++scopeEpoch;
  await flush();
  if (epoch !== scopeEpoch) return;
  activeScope = scope;
  COLLS.forEach(c => { mem[c].clear(); snaps.delete(c); tell(c); });
  prefs = DEFAULT_PREFS; tell('prefs');
  const d = await openIdb();
  if (!d || epoch !== scopeEpoch) return;
  const tx = d.transaction(['recs', 'meta']);
  const [keys, vals, metaKeys, metaVals] = await Promise.all([req(tx.objectStore('recs').getAllKeys()), req(tx.objectStore('recs').getAll()), req(tx.objectStore('meta').getAllKeys()), req(tx.objectStore('meta').getAll())]);
  if (epoch !== scopeEpoch) return;
  keys.forEach((k, i) => { const key = String(k); if (!belongsToScope(key)) return; const [c, id] = unscopedKey(key).split('/') as [CollName, Id]; if (mem[c]) (mem[c] as Map<Id, unknown>).set(id, vals[i]); });
  const pi = metaKeys.findIndex(k => String(k) === scopedKey('meta/prefs'));
  if (pi >= 0 && metaVals[pi]) prefs = merge(DEFAULT_PREFS, metaVals[pi]);
  COLLS.forEach(c => { snaps.delete(c); tell(c); }); tell('prefs');
}

export async function eraseEverything() {
  for (const c of COLLS) for (const r of [...all(c)]) drop(c, r.id);
  await flush();
  const d = await openIdb(); if (d) try { d.transaction('blobs', 'readwrite').objectStore('blobs').clear(); } catch { /* nothing kept */ }
  loose.clear();
}
