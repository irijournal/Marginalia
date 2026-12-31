import { esc, type Rand } from './pen';

/** Display faces used as "hand lettering" on spines, covers and shop signs. All open-licensed. */
export type Face = { family: string; caps?: boolean; tight?: number; tall?: number; /** joined-up faces keep their own spacing */ flow?: boolean };
export const FACES = {
  amarante: { family: 'Amarante', tight: 1.02 },
  londrina: { family: 'Londrina Solid', caps: true, tight: 0.98 },
  emily: { family: 'Emilys Candy' },
  griffy: { family: 'Griffy' },
  grover: { family: 'Irish Grover' },
  kelly: { family: 'Kelly Slab', caps: true },
  savers: { family: 'Life Savers', caps: true },
  kranky: { family: 'Kranky', caps: true },
  almendra: { family: 'Almendra SC' },
  caesar: { family: 'Caesar Dressing', caps: true },
  berkshire: { family: 'Berkshire Swash' },
  sancreek: { family: 'Sancreek', caps: true },
  abril: { family: 'Abril Fatface' },
  barriecito: { family: 'Barriecito', caps: true },
  sue: { family: 'Sue Ellen Francisco', caps: true, flow: true },
  jolly: { family: 'Jolly Lodger' },
  uncial: { family: 'Uncial Antiqua' },
  macondo: { family: 'Macondo Swash Caps' },
  swanky: { family: 'Fontdiner Swanky' },
  ribeye: { family: 'Ribeye' },
  surfer: { family: 'Original Surfer' },
  quest: { family: 'Mystery Quest' },
  fell: { family: 'IM Fell Double Pica' },
  hand: { family: 'Mynerve', flow: true },
  grace: { family: 'Covered By Your Grace', flow: true },
  yatra: { family: 'Yatra One' },
  modak: { family: 'Modak' },
  rozha: { family: 'Rozha One' },
  amita: { family: 'Amita' },
} satisfies Record<string, Face>;
export type FaceKey = keyof typeof FACES;

/** Hindi, Marathi, Sanskrit and Nepali titles get lettering made for them, whichever face was asked for. */
const DEVA: FaceKey[] = ['yatra', 'modak', 'rozha', 'amita'];
export const isDeva = (s: string) => /[\u0900-\u097f]/.test(s);
export function faceFor(text: string, want: FaceKey): FaceKey {
  if (!isDeva(text)) return DEVA.includes(want) ? 'amarante' : want;
  return DEVA.includes(want) ? want : DEVA[Object.keys(FACES).indexOf(want) % DEVA.length];
}

let ctx: CanvasRenderingContext2D | null | undefined;
const memo = new Map<string, number>();

/** Width of text at size 100, measured with the real font once it has loaded. */
export function width100(text: string, family: string): number {
  if (typeof document === 'undefined') return text.length * 52;
  if (ctx === undefined) ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * 52;
  const key = family + '\u0000' + text;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  ctx.font = `100px "${family}", serif`;
  const w = ctx.measureText(text).width;
  if (typeof document.fonts?.check !== 'function' || document.fonts.check(`100px "${family}"`)) memo.set(key, w);
  return w;
}
/** Whole written letters, so that a vowel sign is never parted from its consonant. */
export const graphemes = (s: string): string[] => { try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment); } catch { return [...s]; } };
export const forgetWidths = () => memo.clear();

const JOINERS = new Set(['the', 'of', 'and', 'a', 'an', 'in', 'to', 'on', 'for', 'or', 'by', 'at', 'from', 'who', 'was', 'with', 'le', 'la', 'de', 'du', '&']);
/** Only plain Latin can be placed letter by letter; other scripts need their shaping left alone. */
const latin = (s: string) => /^[\u0000-\u024f\u1e00-\u1eff\u2010-\u2027\u2030-\u205e]*$/.test(s);

export type LetterBox = { x: number; y: number; w: number; h: number };
export type LetterOptions = {
  face: FaceKey; color: string; max?: number; min?: number; lines?: number;
  align?: 'middle' | 'start'; valign?: 'top' | 'middle' | 'bottom'; jitter?: number; arch?: number; gap?: number; shadow?: string; even?: boolean;
};

type Line = { text: string; size: number; w100: number };

const curly = (s: string) => s.replace(/(^|[\s(\[])'/g, '$1‘').replace(/'/g, '’').replace(/(^|[\s(\[])"/g, '$1“').replace(/"/g, '”');

function breakings(words: string[], maxLines: number): string[][] {
  const out: string[][] = [];
  const go = (i: number, acc: string[]) => {
    if (i === words.length) { out.push(acc); return; }
    if (acc.length === maxLines) return;
    for (let j = i + 1; j <= words.length; j++) go(j, [...acc, words.slice(i, j).join(' ')]);
  };
  go(0, []);
  return out;
}

/** Poster-style setting: every line finds its own size, little words stay little. */
export function compose(text: string, box: LetterBox, o: LetterOptions): Line[] {
  const face = FACES[faceFor(text, o.face)] as Face;
  const clean = curly(text.replace(/\s+/g, ' ').trim());
  const cased = face.caps ? clean.toUpperCase() : clean;
  let words = cased.split(' ');
  if (words.length > 9) words = [...words.slice(0, 8), words.slice(8).join(' ')];
  const max = o.max ?? 60, min = o.min ?? 7;
  const lead = (isDeva(text) ? 1.24 : 0.98) + (o.gap ?? 0);
  let best: { lines: Line[]; score: number } | null = null;
  for (const option of breakings(words, Math.min(o.lines ?? 6, words.length))) {
    let lines: Line[] = option.map((t) => {
      const small = option.length > 1 && t.split(' ').every((w) => JOINERS.has(w.toLowerCase()));
      const w100 = width100(t, face.family) * (face.tight ?? 1);
      return { text: t, w100, size: Math.min(small ? max * 0.42 : max, (box.w / w100) * 100) };
    });
    if (o.even) { const s = Math.min(...lines.map((l) => l.size)); lines = lines.map((l) => ({ ...l, size: s })); }
    else {
      const big = Math.min(...lines.filter((l) => l.w100 > 0).map((l) => l.size));
      lines = lines.map((l) => ({ ...l, size: Math.min(l.size, big * 1.9) }));
    }
    const total = lines.reduce((s, l) => s + l.size * lead, 0);
    if (total > box.h) { const k = box.h / total; lines = lines.map((l) => ({ ...l, size: l.size * k })); }
    if (Math.min(...lines.map((l) => l.size)) < min * 0.6) continue;
    const area = lines.reduce((s, l) => s + l.size * l.size * l.w100, 0);
    const orphan = option.some((t) => t.length <= 2 && !JOINERS.has(t.toLowerCase())) ? 0.8 : 1;
    const score = area * orphan * (1 - option.length * 0.012);
    if (!best || score > best.score) best = { lines, score };
  }
  if (!best) {
    const w100 = width100(cased, face.family);
    return [{ text: cased, w100, size: Math.max(min * 0.6, Math.min(max, (box.w / w100) * 100)) }];
  }
  return best.lines;
}

export function lettering(r: Rand, text: string, box: LetterBox, o: LetterOptions): { svg: string; used: LetterBox } {
  if (!text.trim()) return { svg: '', used: { x: box.x + box.w / 2, y: box.y, w: 0, h: 0 } };
  const face = FACES[faceFor(text, o.face)] as Face;
  const lines = compose(text, box, o);
  const lead = (isDeva(text) ? 1.24 : 0.98) + (o.gap ?? 0);
  const total = lines.reduce((s, l) => s + l.size * lead, 0);
  let y = o.valign === 'bottom' ? box.y + box.h - total : o.valign === 'middle' ? box.y + (box.h - total) / 2 : box.y;
  const top = y;
  const j = o.jitter ?? 1;
  let svg = '';
  let widest = 0;
  for (const l of lines) {
    const w = (l.w100 * l.size) / 100;
    widest = Math.max(widest, w);
    const x0 = o.align === 'start' ? box.x : box.x + (box.w - w) / 2;
    const base = y + l.size * (isDeva(text) ? 0.94 : 0.8);
    y += l.size * lead;
    const common = `font-family="'${face.family}', serif" font-size="${l.size.toFixed(1)}"`;
    if (!latin(l.text)) {
      svg += `<text ${common} x="${(x0 + w / 2).toFixed(1)}" y="${base.toFixed(1)}" text-anchor="middle" fill="${o.color}">${esc(l.text)}</text>`;
      continue;
    }
    if (face.flow) {
      const tilt = r.range(-1.1, 1.1) * j;
      svg += `<text ${common} x="${x0.toFixed(1)}" y="${base.toFixed(1)}" fill="${o.color}" transform="rotate(${tilt.toFixed(1)} ${(x0 + w / 2).toFixed(0)} ${base.toFixed(0)})">${esc(l.text)}</text>`;
      continue;
    }
    const chars = [...l.text];
    const xs: string[] = [], ys: string[] = [], rs: string[] = [];
    let prefix = '';
    chars.forEach((ch) => {
      const at = (width100(prefix, face.family) * (face.tight ?? 1) * l.size) / 100;
      const mid = w ? (at / w) * 2 - 1 : 0;
      const lift = o.arch ? o.arch * (mid * mid - 1) : 0;
      xs.push((x0 + at).toFixed(1));
      ys.push((base + lift + r.range(-0.016, 0.016) * l.size * j).toFixed(1));
      rs.push((r.range(-1.9, 1.9) * j + (o.arch ? mid * o.arch * 1.1 : 0)).toFixed(1));
      prefix += ch;
    });
    const glyphs = `x="${xs.join(' ')}" y="${ys.join(' ')}" rotate="${rs.join(' ')}"`;
    if (o.shadow) svg += `<text ${common} ${glyphs} fill="${o.shadow}" transform="translate(${(l.size * 0.05).toFixed(1)} ${(l.size * 0.055).toFixed(1)})" aria-hidden="true">${esc(l.text)}</text>`;
    svg += `<text ${common} ${glyphs} fill="${o.color}">${esc(l.text)}</text>`;
  }
  return { svg, used: { x: box.x + (box.w - widest) / 2, y: top, w: widest, h: total } };
}
