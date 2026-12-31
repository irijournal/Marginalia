import { hash, rng } from '../art/pen';
import { COVER_LAYOUTS } from '../art/cover';
import type { MotifName } from '../art/motifs';
import { FACE_SETS, HINTS, SECOND, guessMotif } from './design';
import type { Book, Design, Flow, Hood } from './types';

/**
 * Every book that arrives is given its own building, front cover and spine, with nothing to
 * fill in. The picture comes from the title if the title names something, and otherwise from
 * whatever the book itself keeps talking about. Colours and lettering avoid the neighbours'.
 */
/** Things a text can keep returning to, and how surprising it is when it does. */
const TOPICS: [MotifName, RegExp, number][] = [
  ['whale', /\bwhales?\b/gi, 6], ['ship', /\b(?:ships?|sail(?:ed|ing|ors?)?|voyages?|harbou?rs?|captain)\b/gi, 2], ['boat', /\b(?:boats?|rivers?|ferry|oars?)\b/gi, 1.7], ['rabbit', /\brabbits?\b|\bhares?\b/gi, 6], ['cat', /\bcats?\b|\bkittens?\b/gi, 4], ['raven', /\b(?:ravens?|crows?)\b/gi, 6], ['owl', /\bowls?\b/gi, 6],
  ['swallow', /\b(?:birds?|swallows?|nightingales?|larks?|sparrows?|wings?)\b/gi, 1.8], ['lamb', /\b(?:lambs?|sheep|shepherds?|flock)\b/gi, 3], ['snake', /\b(?:snakes?|serpents?)\b/gi, 5], ['fish', /\b(?:fish(?:es|ing|erman)?|nets?)\b/gi, 2.4], ['bee', /\b(?:bees?|honey|hive)\b/gi, 5], ['moth', /\b(?:moths?|butterfl(?:y|ies))\b/gi, 6], ['snail', /\bsnails?\b/gi, 8],
  ['moon', /\b(?:moon(?:light)?|midnight|nights?)\b/gi, 0.9], ['sun', /\b(?:sun(?:shine|rise|light)?|dawn|summer)\b/gi, 1.1], ['stars', /\b(?:stars?|constellations?|heavens?)\b/gi, 1.8], ['telescope', /\b(?:telescopes?|planets?|astronom\w+|orbits?|physics)\b/gi, 5], ['mountain', /\b(?:mountains?|peaks?|summit|valley|climb(?:ed|ing)?)\b/gi, 2.2], ['tree', /\b(?:trees?|forests?|woods?|branches)\b/gi, 1.3], ['rhododendron', /\b(?:flowers?|gardens?|roses?|blossoms?|petals?)\b/gi, 1.7], ['grass', /\b(?:grass|meadows?|fields?|harvest|wheat)\b/gi, 1.6], ['mushrooms', /\b(?:mushrooms?|fair(?:y|ies)|elves|goblins?)\b/gi, 4], ['lotus', /\b(?:lotus|buddha|dharma|yoga|temples?|monks?|nirvana)\b/gi, 4], ['fig', /\b(?:figs?|fruits?|orchards?|mango(?:es)?)\b/gi, 3],
  ['crown', /\b(?:kings?|queens?|princes?s?|thrones?|crowns?|royal|court)\b/gi, 1.5], ['helmet', /\b(?:wars?|battles?|soldiers?|swords?|army|armies|troops)\b/gi, 1.5], ['column', /\b(?:republics?|democrac\w+|senate|constitution|justice|laws?|citizens?|parliament|colonial\w*|empires?)\b/gi, 1.7], ['scroll', /\b(?:histor(?:y|ies|ians?|ical)|centur(?:y|ies)|archives?|manuscripts?|chronicles?)\b/gi, 1.7], ['key', /\b(?:keys?|locked|secrets?|hidden)\b/gi, 1.8], ['magnifier', /\b(?:detectives?|clues?|murder(?:er|ed)?|crimes?|police|evidence|suspects?)\b/gi, 1.8], ['skull', /\b(?:death|dead|graves?|ghosts?|corpses?|tomb)\b/gi, 1.1],
  ['letter', /\b(?:letters?|envelopes?|postman|correspondence)\b/gi, 1.6], ['quill', /\b(?:writers?|writing|novels?|poets?|poetry|pens?|authors?)\b/gi, 1.5], ['mask', /\b(?:theatre|theater|actors?|stage|masks?|comedy|tragedy|plays?)\b/gi, 1.6], ['house', /\b(?:house|home|rooms?|kitchen|mother|marriage|family)\b/gi, 0.55], ['teacup', /\b(?:tea|coffee|cakes?|parlou?r|supper|dinner)\b/gi, 1.4], ['candle', /\b(?:candles?|flames?|fires?|burn(?:ed|ing|t)?)\b/gi, 1.3], ['lamp', /\b(?:lamps?|electric\w*|light)\b/gi, 0.8], ['lantern', /\b(?:lanterns?|dark(?:ness)?|shadows?)\b/gi, 0.9], ['eye', /\b(?:gaze|visions?|eyes?|dreams?|consciousness|perception)\b/gi, 0.8], ['spectacles', /\b(?:stud(?:y|ies)|theor(?:y|ies)|research(?:ers)?|methods?|analysis|scholars?)\b/gi, 1.4], ['hourglass', /\b(?:time|hours?|years?|memor(?:y|ies)|clocks?)\b/gi, 0.6], ['umbrella', /\b(?:rain(?:y|ed|ing)?|storms?|umbrellas?|clouds?)\b/gi, 1.8], ['balloon', /\b(?:balloons?|flight|fly(?:ing)?|adventures?|travel(?:s|led|lers?)?)\b/gi, 1.8], ['swallow', /\b(?:love|beloved|heart)\b/gi, 0.55],
];
/** What this book talks about most, compared with what books usually talk about. */
export function motifFromText(f: Flow): MotifName | undefined {
  let s = ''; const step = Math.max(1, Math.floor(f.chapters.length / 14));
  for (let c = 0; c < f.chapters.length && s.length < 160000; c += step) for (const b of f.chapters[c].blocks) { if (b.t !== 'img') s += b.x + ' '; if (s.length > 160000) break; }
  if (s.length < 400) return undefined;
  const per = 10000 / s.length, score = new Map<MotifName, number>();
  for (const [m, re, w] of TOPICS) { const n = s.match(re)?.length ?? 0; if (n > 1 || (n && s.length < 6000)) score.set(m, Math.max(score.get(m) ?? 0, n * per * w)); }
  const best = [...score].sort((a, b) => b[1] - a[1])[0]; return best && best[1] > 2.2 ? best[0] : undefined;
}
/** Hindi and other titles the English hints cannot read. */
const DEVA_HINTS: [RegExp, MotifName][] = [[/चाँद|चांद|रात/, 'moon'], [/सूरज|सूर्य|सूरजमुखी|सुबह/, 'sun'], [/नदी|गंगा|नाव/, 'boat'], [/फूल|गुलाब|बाग|बगीचा/, 'rhododendron'], [/कमल|बुद्ध|गीता|उपनिषद/, 'lotus'], [/पेड़|वन|जंगल/, 'tree'], [/घर|आँगन|आंगन|दीवार|खिड़की/, 'house'], [/चिट्ठी|पत्र/, 'letter'], [/राजा|रानी|महल/, 'crown'], [/युद्ध|महाभारत|रामायण/, 'helmet'], [/इतिहास|भारत/, 'scroll'], [/गो|गाय|खेत|गोदान/, 'grass'], [/पक्षी|चिड़िया|पंख/, 'swallow'], [/तारे|आकाश|आसमान/, 'stars'], [/दीप|दीया|अग्नि/, 'candle'], [/मधुशाला|प्याला|चाय/, 'teacup']];

export function autoDesign(b: Pick<Book, 'id' | 'title' | 'author' | 'hood'> & Partial<Book>, street: Book[], flow?: Flow, walls = 11): Design {
  const r = rng(b.id + b.title + 'auto'), near = street.slice(-3), used = new Map<number, number>(); street.forEach((x) => x.design.wallIndex !== undefined && used.set(x.design.wallIndex, (used.get(x.design.wallIndex) ?? 0) + 1));
  const taken = new Set(near.map((x) => x.design.wallIndex)), wallIndex = Array.from({ length: walls }, (_, i) => i).filter((i) => !taken.has(i)).sort((p, q) => (used.get(p) ?? 0) - (used.get(q) ?? 0) || (hash(b.id + p) % 97) - (hash(b.id + q) % 97))[0];
  const named = HINTS.find(([re]) => re.test(b.title))?.[1] ?? DEVA_HINTS.find(([re]) => re.test(b.title))?.[1], about = [b.about, ...(b.subjects ?? [])].filter(Boolean).join('. ');
  const motif = named ?? (flow && motifFromText(flow)) ?? HINTS.find(([re]) => re.test(about))?.[1] ?? guessMotif(b.title, b.author, b.hood as Hood, b.id);
  const fresh = <T,>(list: readonly T[], used: (T | undefined)[]) => r.pick(list.filter((x) => !used.includes(x)).length ? list.filter((x) => !used.includes(x)) : [...list]);
  return { wallIndex, motif, face: fresh(FACE_SETS[b.hood as Hood], near.map((x) => x.design.face)), face2: r.pick(SECOND), cover: fresh(COVER_LAYOUTS, street.slice(-2).map((x) => x.design.cover)) };
}
/** A true line about the book when nobody has written one: how it begins. */
export function opening(f: Flow): string | undefined {
  for (const c of f.chapters.slice(0, 4)) for (const b of c.blocks) { if ((b.t !== 'p' && b.t !== 'v') || b.x.length < 45 || /copyright|gutenberg|all rights|isbn|published|transcrib|illustrat/i.test(b.x)) continue; const s = b.x.replace(/\s+/g, ' ').slice(0, 260), cut = /^.{40,220}?[.!?;](?=\s|$|”)/.exec(s)?.[0] ?? s.slice(0, 160).replace(/\s\S*$/, '') + '…'; return `It begins: “${cut.replace(/[“”]/g, '')}”`; } return undefined;
}
