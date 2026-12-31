'use client';
import { useMemo, useRef, useState } from 'react';
import { drop, get, put } from '../lib/store';
import type { CollName, Collections, Id } from '../lib/types';

/** One step back at a time. Every step remembers the records exactly as they were and as they became. */
type Step<K extends CollName> = { id: Id; was: Collections[K] | null; now: Collections[K] | null }[];
export function useHistory<K extends CollName>(coll: K) {
  const back = useRef<Step<K>[]>([]), fwd = useRef<Step<K>[]>([]), [n, bump] = useState(0);
  return useMemo(() => {
    const go = (s: Step<K>, to: 'was' | 'now') => s.forEach((c) => { const r = c[to]; if (r) put(coll, r as never); else drop(coll, c.id); });
    const api = {
      n, canUndo: back.current.length > 0, canRedo: fwd.current.length > 0,
      /** Runs a change and records what it did to these records. */
      run<T>(ids: Id[], f: () => T, join = false): T { const was = ids.map((id) => (get(coll, id) as Collections[K] | undefined) ?? null), out = f(), made = typeof out === 'object' && out && 'id' in out ? [(out as unknown as { id: Id }).id] : [], all = [...new Set([...ids, ...made])], step: Step<K> = all.map((id) => ({ id, was: was[ids.indexOf(id)] ?? null, now: (get(coll, id) as Collections[K] | undefined) ?? null })); const last = back.current[back.current.length - 1]; if (join && last && step.every((s) => last.some((l) => l.id === s.id))) step.forEach((s) => { last.find((l) => l.id === s.id)!.now = s.now; }); else back.current.push(step); if (back.current.length > 120) back.current.shift(); fwd.current = []; bump((x) => x + 1); return out; },
      undo() { const s = back.current.pop(); if (!s) return; go(s, 'was'); fwd.current.push(s); bump((x) => x + 1); },
      redo() { const s = fwd.current.pop(); if (!s) return; go(s, 'now'); back.current.push(s); bump((x) => x + 1); },
      clear() { back.current = []; fwd.current = []; bump((x) => x + 1); },
    };
    return api;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coll, n]);
}
export type History<K extends CollName> = ReturnType<typeof useHistory<K>>;
