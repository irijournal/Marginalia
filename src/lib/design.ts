'use client';
import { useEffect, useMemo, useState } from 'react';
import { drawBuilding, measureBuilding, type BuildingSpec, type Drawn } from '../art/building';
import { COVER_LAYOUTS, drawCover, drawSpine, spineWidth, type CoverSpec } from '../art/cover';
import { FACES, faceFor, forgetWidths, type FaceKey } from '../art/lettering';
import type { MotifName } from '../art/motifs';
import { hash, rng } from '../art/pen';
import type { Theme } from './themes';
import type { Book, Design, Hood } from './types';

/** Which picture suits a title. First match wins. */
const ROUGH: [RegExp, MotifName][] = [
  [/telescope|observator|astronom|cosmos|planet/i, 'telescope'], [/whale|moby/i, 'whale'], [/rabbit|alice|hare/i, 'rabbit'], [/sea|ocean|ship|voyage|sail|odyssey|island/i, 'ship'], [/boat|river|ferry|gitanjali/i, 'boat'], [/moon|night|midnight/i, 'moon'], [/sun|dawn|morning|day\b/i, 'sun'],
  [/eye|see|look|gaze|wallpaper|vision/i, 'eye'], [/key|secret|lock/i, 'key'], [/tea|cake|kitchen/i, 'teacup'], [/candle|flame|fire|light|frankenstein/i, 'candle'], [/moth|butterfl/i, 'moth'], [/cat|tiger/i, 'cat'], [/garden|rose|flower|blossom/i, 'rhododendron'], [/lotus|buddh|sutra|tao|zen/i, 'lotus'],
  [/tree|forest|wood/i, 'tree'], [/mountain|hill|height|beyond|zarathustra|summit/i, 'mountain'], [/house|home|room|abbey|park/i, 'house'], [/letter|persuasion|correspond|post/i, 'letter'], [/raven|crow|poe\b/i, 'raven'], [/snake|serpent|eden|paradise/i, 'snake'], [/star|heaven|cosmos|sky/i, 'stars'],
  [/king|queen|prince|crown|macbeth|empire|monarch/i, 'crown'], [/war|iliad|troy|achilles|soldier|battle|hero/i, 'helmet'], [/detective|holmes|mystery|clue|murder|father brown/i, 'magnifier'], [/fish/i, 'fish'], [/time|clock|hour/i, 'hourglass'], [/watch/i, 'watch'], [/lamb|innocence|shepherd|sheep/i, 'lamb'], [/skull|hamlet|death|dead/i, 'skull'],
  [/owl|wisdom/i, 'owl'], [/bee|honey/i, 'bee'], [/history|chronicle|annals|scroll|decline/i, 'scroll'], [/grass|leaves|meadow|field/i, 'grass'], [/republic|law|politic|govern|state|liberty|right/i, 'column'], [/play|theatre|drama|mask|comedy|tragedy/i, 'mask'], [/margin|note|hand/i, 'manicule'], [/bird|swallow|nightingale/i, 'swallow'], [/balloon|thursday|flight|air/i, 'balloon'], [/umbrella|rain/i, 'umbrella'], [/lamp|lantern/i, 'lantern'], [/mushroom|fairy|fairies/i, 'mushrooms'], [/fig|fruit|orchard/i, 'fig'],
];
/** Short words must match whole, so that a Season is not a sea and a Start is not a star. */
export const HINTS: [RegExp, MotifName][] = ROUGH.map(([re, m]) => [new RegExp(re.source.replace(/\\b/g, '').split('|').map((w) => (w.length <= 5 && /^[a-z]+$/.test(w) ? `\\b${w}(?:s|es)?\\b` : `\\b${w}`)).join('|'), 'i'), m]);
const BY_HOOD: Record<Hood, MotifName[]> = {
  literature: ['quill', 'teacup', 'house', 'umbrella', 'sprig', 'lamp', 'swallow', 'sunflower'], history: ['scroll', 'column', 'crown', 'ship', 'key', 'hourglass'], philosophy: ['owl', 'eye', 'mountain', 'column', 'lantern', 'spectacles'],
  poetry: ['swallow', 'rhododendron', 'moon', 'quill', 'lotus', 'pear', 'moth'], mystery: ['magnifier', 'raven', 'key', 'candle', 'watch', 'skull'], research: ['spectacles', 'manicule', 'telescope', 'lamp', 'snail', 'magnifier'],
};
export const FACE_SETS: Record<Hood, FaceKey[]> = {
  literature: ['grover', 'griffy', 'londrina', 'amarante', 'emily', 'berkshire', 'surfer', 'ribeye'], history: ['caesar', 'uncial', 'almendra', 'fell', 'sancreek', 'abril'], philosophy: ['abril', 'kelly', 'amarante', 'fell', 'londrina'],
  poetry: ['macondo', 'berkshire', 'griffy', 'emily', 'amarante'], mystery: ['quest', 'kranky', 'jolly', 'sancreek', 'barriecito'], research: ['kelly', 'savers', 'fell', 'londrina', 'surfer'],
};
export const SECOND: FaceKey[] = ['fell', 'savers', 'sue', 'kelly', 'hand', 'fell'];

export const guessMotif = (title: string, author: string, hood: Hood, id = title): MotifName => HINTS.find(([re]) => re.test(title))?.[1] ?? HINTS.find(([re]) => re.test(author))?.[1] ?? rng(id + 'motif').pick(BY_HOOD[hood]);
export function guessHood(o: { title: string; subjects?: string[]; kind?: string; about?: string }): Hood {
  const s = [o.title, ...(o.subjects ?? [])].join(' ').toLowerCase();
  if (o.kind === 'paper') return 'research'; if (o.kind === 'poem') return 'poetry';
  if (/poet|poem|verse|sonnet|lyric|songs? of/.test(s)) return 'poetry'; if (/detective|mystery|crime|murder|sherlock|father brown/.test(s)) return 'mystery';
  if (/philosoph|ethic|metaphys|stoic|existential|logic/.test(s)) return 'philosophy'; if (/histor|histories|chronicle|war\b|ancient|empire|biograph/.test(s)) return 'history';
  if (/journal|study|studies|theory|research|methodolog|science/.test(s) || o.kind === 'article' || o.kind === 'essay') return 'research';
  return 'literature';
}

export type Look = { building: BuildingSpec; cover: CoverSpec; spine: number };
/** Fills in whatever the reader has not chosen, always the same way for the same book. */
export function lookOf(b: Pick<Book, 'id' | 'title' | 'author' | 'hood' | 'design' | 'state' | 'words' | 'order'>, t: Theme, people = true): Look {
  const d: Design = b.design ?? {}, r = rng(b.id + b.title + 'look'), pal = t.art, h = hash(b.id + b.title);
  const wall = d.wall ?? pal.walls[(d.wallIndex ?? h) % pal.walls.length];
  const motif = d.motif ?? guessMotif(b.title, b.author, b.hood, b.id), face = faceFor(b.title, d.face ?? r.pick(FACE_SETS[b.hood])), face2 = faceFor(b.author, d.face2 ?? r.pick(SECOND)), layout = d.cover ?? COVER_LAYOUTS[(h >>> 5) % COVER_LAYOUTS.length];
  const art = t.seed.art, texture = art === 'line' ? 0.12 : art === 'light' ? 0.55 : 1;
  const tall = b.words ? Math.round(410 + Math.min(150, Math.sqrt(b.words) * 0.42) + r.range(-18, 18)) : undefined; void people;
  return {
    building: { id: b.id, title: b.title, author: b.author, wall, pal, state: b.state, number: (b.order % 400) + 1, face, face2, motif, plan: d.plan, crown: d.crown, window: d.window, door: d.door, props: d.props, w: d.w, h: d.h ?? tall, texture },
    cover: { id: b.id, title: b.title, author: b.author, wall, pal, face, face2, motif, layout, texture }, spine: spineWidth(b.words || 9000),
  };
}
export const plotOf = (l: Look) => measureBuilding(l.building);

/* ---------- drawing, a little at a time ---------- */
const faces = new Map<FaceKey, Promise<unknown>>();
const ready = (k: FaceKey) => { let p = faces.get(k); if (!p) faces.set(k, (p = (document.fonts?.load(`40px "${FACES[k].family}"`, ['yatra', 'modak', 'rozha', 'amita'].includes(k) ? 'अक' : 'Aa') ?? Promise.resolve()).then(() => forgetWidths(), () => undefined))); return p; };
const kept = new Map<string, unknown>();
const jobs: (() => void)[] = []; let busy = false;
function pump() {
  if (busy) return; busy = true;
  const step = () => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 14) jobs.shift()!(); if (jobs.length) setTimeout(step, 0); else busy = false; };
  setTimeout(step, 0);
}
function keep(k: string, v: unknown) { kept.set(k, v); if (kept.size > 160) kept.delete(kept.keys().next().value!); }

export function useDrawing<T>(key: string, needs: FaceKey[], make: () => T, on = true): T | undefined {
  const [, bump] = useState(0);
  const got = kept.get(key) as T | undefined;
  useEffect(() => {
    if (!on || kept.has(key)) return; let off = false;
    const job = () => { if (off) return; if (!kept.has(key)) keep(key, make()); bump((n) => n + 1); };
    Promise.all(needs.map(ready)).then(() => { if (off) return; jobs.push(job); pump(); });
    return () => { off = true; const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, on]);
  return got;
}
const sig = (o: object) => { const { pal: _p, ...rest } = o as { pal: unknown }; return JSON.stringify(rest); };
export const useBuilding = (l: Look, t: Theme, on = true): Drawn | undefined => useDrawing('b' + t.seed.id + sig(l.building), [l.building.face!, l.building.face2!], () => drawBuilding(l.building), on);
export const useCover = (l: Look, t: Theme, on = true): string | undefined => useDrawing('c' + t.seed.id + sig(l.cover), [l.cover.face, l.cover.face2], () => drawCover(l.cover), on);
export const useSpine = (l: Look, t: Theme, on = true, w = l.spine): string | undefined => useDrawing('s' + w + t.seed.id + sig(l.cover), [l.cover.face, l.cover.face2], () => drawSpine(l.cover, w), on);
export const useLook = (b: Book, t: Theme) => useMemo(() => lookOf(b, t), [b, t]);
