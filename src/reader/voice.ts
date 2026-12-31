'use client';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Block, Flow } from '../lib/types';
import { usePrefs } from '../lib/store';

/** A place in anything that can be read aloud. In a PDF, ch is the page and b is always 0. */
export type At = { ch: number; b: number; o: number };
export type Line = { text: string; from: At; to: At };
export type Reel = { first: At; heard?: At; lang?: string; line: (p: At) => Promise<Line | null>; before: (p: At) => Promise<Line | null>; show: (l: Line | null) => void; keep: (p: At) => void };

/* ---------- sentences ---------- */
const SHORT = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Sr|Jr|Hon|Capt|Col|Gen|Lt|vs|etc|e\.g|i\.e|cf|ed|trans|vol|no|pp?|ch|fig|[A-Z])\.\s*$/i;
/** Cuts a paragraph into sentences, and a very long sentence at a pause, because many voices give up after fifteen seconds. */
export function sentences(x: string, verse = false, lang?: string): [number, number][] {
  const raw: [number, number][] = [];
  if (verse) { let a = 0; for (const l of x.split('\n')) { raw.push([a, a + l.length]); a += l.length + 1; } }
  else { let got = false; try { const s = new Intl.Segmenter(lang, { granularity: 'sentence' }); for (const q of s.segment(x)) raw.push([q.index, q.index + q.segment.length]); got = true; } catch { /* older browsers */ } if (!got) for (const m of x.matchAll(/[^.!?…।]+[.!?…।]+["'”’)\]]*\s*|[^.!?…।]+$/g)) raw.push([m.index!, m.index! + m[0].length]); }
  const whole: [number, number][] = []; for (const [a, z] of raw) { const l = whole[whole.length - 1]; if (l && !verse && (SHORT.test(x.slice(l[0], l[1])) || z - a < 3)) l[1] = z; else whole.push([a, z]); }
  return whole.flatMap(([a, z]) => { const out: [number, number][] = []; while (z - a > 240) { const part = x.slice(a, a + 220), at = Math.max(part.lastIndexOf('; '), part.lastIndexOf(': '), part.lastIndexOf(', '), part.lastIndexOf('—')); const k = at > 60 ? at + 1 : Math.max(60, part.lastIndexOf(' ')); out.push([a, a + k]); a += k; } out.push([a, z]); return out; }).filter(([a, z]) => /[\p{L}\p{N}]/u.test(x.slice(a, z)));
}
const cache = new WeakMap<Block, [number, number][]>();
const of = (b: Block, lang?: string) => { let s = cache.get(b); if (!s) cache.set(b, (s = b.t === 'hr' || b.t === 'img' ? [] : sentences(b.x, b.t === 'v', lang))); return s; };
export function flowLines(f: Flow): Pick<Reel, 'line' | 'before' | 'lang'> {
  const make = (ch: number, b: number, [a, z]: [number, number]): Line => ({ text: f.chapters[ch].blocks[b].x.slice(a, z).trim(), from: { ch, b, o: a }, to: { ch, b, o: z } });
  return {
    lang: f.lang,
    async line(p) { for (let ch = p.ch, b = p.b, o = p.o; ch < f.chapters.length; ch++, b = 0, o = 0) for (; b < f.chapters[ch].blocks.length; b++, o = 0) { const s = of(f.chapters[ch].blocks[b], f.lang).find(([, z]) => z > o); if (s) return make(ch, b, s); } return null; },
    async before(p) { for (let ch = p.ch, b = p.b, o = p.o; ch >= 0; ch--, b = ch >= 0 ? f.chapters[ch].blocks.length - 1 : 0, o = Infinity) for (; b >= 0; b--, o = Infinity) { const l = of(f.chapters[ch].blocks[b], f.lang).filter(([, z]) => z <= o); if (l.length) return make(ch, b, l[l.length - 1]); } return null; },
  };
}

/* ---------- speaking ---------- */
export const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
let list: SpeechSynthesisVoice[] = [];
const hear = (f: () => void) => { if (!canSpeak()) return () => {}; const g = () => { const n = speechSynthesis.getVoices(); if (n.length !== list.length) { list = n; f(); } }; g(); speechSynthesis.addEventListener?.('voiceschanged', g); return () => speechSynthesis.removeEventListener?.('voiceschanged', g); };
export function useVoices(lang?: string): SpeechSynthesisVoice[] {
  const all = useSyncExternalStore(hear, () => list, () => list);
  return useMemo(() => { const want = (lang ?? 'en').slice(0, 2).toLowerCase(), mine = all.filter((v) => v.lang.toLowerCase().startsWith(want)); return [...(mine.length ? mine : all)].sort((a, b) => +b.default - +a.default || a.name.localeCompare(b.name)); }, [all, lang]);
}
/** Says one line. Resolves true when it has been said, false when this browser would not. */
function utter(text: string, o: { rate: number; voice?: SpeechSynthesisVoice; lang?: string }): Promise<boolean> {
  return new Promise((ok) => { const u = new SpeechSynthesisUtterance(text); u.rate = o.rate; if (o.voice) { u.voice = o.voice; u.lang = o.voice.lang; } else if (o.lang) u.lang = o.lang; u.onend = () => ok(true); u.onerror = (e) => ok(e.error === 'interrupted' || e.error === 'canceled'); speechSynthesis.speak(u); });
}
export type Voice = ReturnType<typeof useVoice>;
export function useVoice(reel: Reel) {
  const prefs = usePrefs().voice, voices = useVoices(reel.lang), [state, set] = useState<'still' | 'speaking' | 'waiting' | 'failed'>('still'), r = useRef(reel), turn = useRef(0), now = useRef<Line | null>(null), how = useRef({ prefs, voices }); r.current = reel; how.current = { prefs, voices };
  const api = useMemo(() => {
    const hush = () => { turn.current++; if (canSpeak()) speechSynthesis.cancel(); };
    const from = async (p: At) => {
      hush(); const mine = turn.current; set('speaking'); await new Promise((ok) => setTimeout(ok, 50)); let l = await r.current.line(p); let misses = 0;
      while (l && mine === turn.current) { now.current = l; r.current.show(l); r.current.keep(l.from); const { prefs, voices } = how.current; const said = await utter(l.text, { rate: prefs.rate, voice: voices.find((v) => v.name === prefs.name) ?? undefined, lang: r.current.lang }); if (mine !== turn.current) return; if (!said && ++misses > 1) { set('failed'); return; } l = await r.current.line(l.to); }
      if (mine === turn.current) { set('still'); r.current.show(null); }
    };
    return {
      from, play() { void from(now.current?.from ?? r.current.first); }, pause() { hush(); set('waiting'); },
      async skip(d: 1 | -1) { const c = now.current; if (!c) return; const l = d > 0 ? await r.current.line(c.to) : await r.current.before(c.from); if (!l) return; now.current = l; r.current.show(l); void from(l.from); },
      again() { if (now.current) void from(now.current.from); }, stop() { hush(); now.current = null; set('still'); r.current.show(null); },
    };
  }, []);
  useEffect(() => () => { turn.current++; if (canSpeak()) speechSynthesis.cancel(); }, []);
  return { state, voices, ...api };
}
