'use client';
import { useSyncExternalStore } from 'react';
import type { Id, Pos } from '../lib/types';

/** What Fig has been asked to look at, set by whoever opens the panel. */
export type FigAsk = { book?: Id; poem?: Id; passage?: string; where?: string; pos?: Pos; ask?: string; go?: boolean };
let open: FigAsk | null = null; const subs = new Set<() => void>(); const tell = () => subs.forEach((f) => f());
export const openFig = (a: FigAsk = {}) => { open = a; tell(); };
export const closeFig = () => { open = null; tell(); };
export const useFigOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => open, () => null);
