import { Pen, blob, ell, path, poly, rect, rng, type Pt } from './pen';
import { contrast, isDark, legible, mix } from './color';
import { FACES, faceFor, graphemes, isDeva, lettering, width100, type FaceKey } from './lettering';
import { motif, starShape, type MotifColors, type MotifName } from './motifs';
import type { ArtPalette, Wall } from './palette';

export type CoverLayout = 'vignette' | 'poster' | 'scene' | 'label' | 'folk' | 'arch';
export const COVER_LAYOUTS: CoverLayout[] = ['vignette', 'poster', 'scene', 'label', 'folk', 'arch'];
export type CoverSpec = {
  id: string; title: string; author: string; wall: Wall; pal: ArtPalette;
  face: FaceKey; face2: FaceKey; motif: MotifName; layout: CoverLayout; texture?: number;
};
export const COVER_W = 300;
export const COVER_H = 440;

const colorsOf = (w: Wall, pal: ArtPalette): MotifColors => ({ a: w.accent, b: w.trim, c: pal.glow, paper: pal.paper, ink: pal.line });
const one = (d: string) => path(d)[0];

function cloth(p: Pen, w: number, h: number, base: string, pal: ArtPalette) {
  const s = rect(-6, -6, w + 12, h + 12);
  p.fill(s, base);
  p.dry(s, mix(base, pal.paper, 0.3), { n: 34, angle: 86, w: 15, o: 0.2, len: 0.4 });
  p.dry(s, mix(base, pal.line, 0.3), { n: 22, angle: 92, w: 13, o: 0.15, len: 0.35 });
  p.stipple(s, { n: 420, dir: 'b', o: 0.26, r: 1.3, power: 2.4 });
  p.stipple(s, { n: 260, dir: 'r', o: 0.26, r: 1.3, power: 3 });
}

/** Front board. */
export function drawCover(spec: CoverSpec): string {
  const { wall, pal } = spec;
  const W = COVER_W, H = COVER_H;
  const p = new Pen({ seed: spec.id + spec.title + spec.layout, ink: pal.line, weight: 2, texture: spec.texture ?? 1, wobble: 1.15 });
  const r = rng(spec.id + 'cover' + spec.layout);
  const mc = colorsOf(wall, pal);
  const type = legible(wall.base, wall.type, pal.paper, pal.line);
  const put = (text: string, x: number, y: number, w: number, h: number, face: FaceKey, o: Partial<Parameters<typeof lettering>[3]> = {}) => { const l = lettering(r, text, { x, y, w, h }, { face, color: type, ...o }); p.raw(l.svg); return l.used; };
  const cx = W / 2;

  if (spec.layout === 'poster') {
    const ground = wall.trim, pale = mix(pal.paper, wall.trim, 0.08), big = contrast(wall.base, pale) < 1.7 ? wall.door : pale;
    cloth(p, W, H, wall.base, pal); void ground;
    const face = FACES[faceFor(spec.title, spec.face)];
    const letters = graphemes(spec.title.replace(/^(the|a|an)\s+/i, '').replace(/[^\p{L}\p{N}\p{M}\u200c\u200d]/gu, '')).slice(0, isDeva(spec.title) ? 4 : 6);
    const cols = letters.length <= 2 ? letters.length : 2, rows = Math.ceil(letters.length / cols), ch = (H - 104) / rows, cw = (W - 34) / cols;
    letters.forEach((l, i) => {
      const L = l.toUpperCase(), w100 = width100(L, face.family), size = Math.min(ch * 1.22, (cw / w100) * 100 * 1.04), gx = 17 + (i % cols) * cw + (cw - (w100 * size) / 100) / 2, gy = 26 + Math.floor(i / cols) * ch + ch * 0.86;
      p.raw(`<text font-family="'${face.family}', serif" font-size="${size.toFixed(0)}" x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" fill="${big}" transform="rotate(${r.range(-2, 2).toFixed(1)} ${gx.toFixed(0)} ${gy.toFixed(0)})">${L}</text>`);
    });
    motif(p, spec.motif, { ...mc, paper: pal.paper }, { x: cx + 8, y: H * 0.45, s: 2.5, r: r.range(-7, 7) });
    p.draw(rect(0, H - 68, W, 80), wall.door, { w: 1.6 });
    put(spec.title, 16, H - 60, W - 32, 30, spec.face2, { max: 25, lines: 1, valign: 'middle', color: legible(wall.door, pal.paper, pal.line) });
    put(spec.author, 16, H - 30, W - 32, 19, spec.face2, { max: 15, lines: 1, valign: 'middle', color: legible(wall.door, pal.glow, pal.paper, pal.line) });
  } else if (spec.layout === 'scene') {
    const dayish = !isDark(wall.base);
    cloth(p, W, H, wall.base, pal);
    const tones = [mix(wall.base, pal.paper, 0.14), mix(wall.base, pal.paper, 0.26), mix(wall.base, wall.accent, 0.35)];
    tones.forEach((t, i) => { const y = H * (0.4 + i * 0.085); p.fill(one(`M-8 ${y} C${W * 0.2} ${y - 14} ${W * 0.4} ${y + 13} ${W * 0.6} ${y - 4} C${W * 0.8} ${y - 18} ${W * 0.92} ${y + 7} ${W + 8} ${y - 5} L${W + 8} ${H} L-8 ${H}Z`), t); });
    p.draw(ell(W * 0.75, H * 0.44, 34), pal.glow, { w: 1.8 });
    for (let i = 0; i < 16; i++) { const x = r.range(14, W - 14), y = r.range(12, H * 0.4); p.fill(starShape(x, y, r.range(2, 5), r.chance(0.5) ? 4 : 5, 0.4), dayish ? pal.paper : pal.core, { o: 0.85 }); }
    const hill = (y: number, a: number, col: string, hatch: boolean) => { const s = one(`M-8 ${y} C${W * 0.22} ${y - a} ${W * 0.42} ${y - a * 0.5} ${W * 0.58} ${y + a * 0.24} C${W * 0.78} ${y + a * 0.7} ${W * 0.9} ${y - a * 0.2} ${W + 8} ${y - a * 0.3} L${W + 8} ${H + 8} L-8 ${H + 8}Z`); p.draw(s, col, { w: 1.8 }); p.dry(s, mix(col, pal.paper, 0.35), { n: 12, angle: -8, w: 8, o: 0.3 }); if (hatch) p.hatch(s, { angle: 62, gap: 13, w: 0.9, o: 0.32, skip: 0.45 }); p.stipple(s, { n: 170, dir: 'b', o: 0.4 }); };
    hill(H * 0.69, 30, mix(wall.accent, wall.base, 0.3), false); hill(H * 0.79, 24, wall.door, true);
    motif(p, spec.motif, { ...mc, a: legible(wall.door, wall.accent, wall.trim, pal.paper) }, { x: W * 0.46, y: H * 0.7, s: 1.72 });
    for (let i = 0; i < 9; i++) { const x = r.range(8, W - 8), y = H - r.range(4, 34); p.thin(path(`M${x} ${y} Q${x + 2} ${y - 9} ${x + r.range(-7, 7)} ${y - r.range(14, 24)}`), 2.2, mix(pal.leaf[1], pal.paper, 0.15)); }
    const u = put(spec.title, 22, 30, W - 44, H * 0.26, spec.face, { max: 70, lines: 5 });
    put(spec.author, 30, u.y + u.h + 9, W - 60, 24, spec.face2, { max: 21, lines: 1 });
  } else if (spec.layout === 'label') {
    cloth(p, W, H, wall.base, pal);
    const faint = mix(wall.base, legible(wall.base, wall.trim, wall.accent), 0.62);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 5; col++) {
      const x = 30 + col * 60 + (row % 2 ? 30 : 0), y = 28 + row * 56;
      if (x > W + 10) continue;
      if ((row + col) % 2) motif(p, spec.motif, { a: faint, b: mix(faint, wall.base, 0.35), c: faint, paper: mix(faint, pal.paper, 0.35), ink: mix(wall.base, pal.line, 0.65) }, { x, y, s: 0.36, r: r.range(-12, 12) });
      else p.fill(starShape(x, y, 6, 4, 0.36, r.range(-90, -60)), faint);
    }
    const t = lettering(r, spec.title, { x: 62, y: H * 0.27, w: W - 124, h: 120 }, { face: spec.face, color: legible(pal.paper, wall.base, wall.door, pal.line), max: 46, lines: 5 });
    const a = lettering(r, spec.author, { x: 66, y: t.used.y + t.used.h + 25, w: W - 132, h: 22 }, { face: spec.face2, color: pal.line, max: 18, lines: 1 });
    const ly = t.used.y - 19, lh = a.used.y + a.used.h + 16 - ly;
    const lab = one(`M42 ${ly + 12} C48 ${ly + 12} 54 ${ly + 6} 54 ${ly} L${W - 54} ${ly} C${W - 54} ${ly + 6} ${W - 48} ${ly + 12} ${W - 42} ${ly + 12} L${W - 42} ${ly + lh - 12} C${W - 48} ${ly + lh - 12} ${W - 54} ${ly + lh - 6} ${W - 54} ${ly + lh} L54 ${ly + lh} C54 ${ly + lh - 6} 48 ${ly + lh - 12} 42 ${ly + lh - 12}Z`);
    p.fill(lab, pal.line, { dx: 4, dy: 5, o: 0.25 }); p.draw(lab, pal.paper, { w: 2 }); p.stipple(lab, { n: 130, dir: 'b', o: 0.2 });
    p.thin(rect(56, ly + 9, W - 112, lh - 18), 1.1, wall.base); p.line(path(`M${cx - 34} ${t.used.y + t.used.h + 13} L${cx + 34} ${t.used.y + t.used.h + 13}`), { w: 1.4 }); p.raw(t.svg).raw(a.svg);
  } else if (spec.layout === 'folk') {
    cloth(p, W, H, wall.base, pal);
    const stem = legible(wall.base, pal.leaf[0], pal.leaf[1], wall.trim);
    for (const m of [-1, 1]) {
      p.thin(path(`M${cx + m * 12} ${H - 24} C${cx + m * 132} ${H - 60} ${cx + m * 150} ${H * 0.55} ${cx + m * 108} ${H * 0.36} C${cx + m * 90} ${H * 0.24} ${cx + m * 120} ${H * 0.16} ${cx + m * 104} 46`), 3.4, stem);
      for (const [q, y, a] of [[118, 0.8, -40], [138, 0.63, -80], [122, 0.44, 200], [96, 0.29, -30], [116, 0.18, 210]] as const) { const x = cx + m * q, yy = H * y, an = ((m > 0 ? a : 180 - a) * Math.PI) / 180, L = 27, wd = 8, c = Math.cos(an), s = Math.sin(an); const at = (u: number, v: number) => `${x + u * c - v * s} ${yy + u * s + v * c}`; p.draw(one(`M${at(0, 0)} C${at(L * 0.3, -wd)} ${at(L * 0.7, -wd)} ${at(L, 0)} C${at(L * 0.7, wd)} ${at(L * 0.3, wd)} ${at(0, 0)}Z`), stem, { w: 1.3 }); }
      for (const [q, y, R, col] of [[108, 44, 21, wall.accent], [126, H * 0.52, 24, pal.bloom[0]], [94, H * 0.75, 19, pal.bloom[3 % pal.bloom.length]], [70, H - 52, 15, wall.trim]] as const) {
        const x = cx + m * q; for (let k = 0; k < 7; k++) { const a = (k * 360) / 7 + m * 8, c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); const pts: Pt[] = [[x + c * R * 0.25 - s * R * 0.16, y + s * R * 0.25 + c * R * 0.16], [x + c * R * 0.72 - s * R * 0.36, y + s * R * 0.72 + c * R * 0.36], [x + c * R, y + s * R], [x + c * R * 0.72 + s * R * 0.36, y + s * R * 0.72 - c * R * 0.36], [x + c * R * 0.25 + s * R * 0.16, y + s * R * 0.25 - c * R * 0.16]]; p.draw(blob(pts), col, { w: 1.2 }); }
        p.draw(ell(x, y, R * 0.3), pal.glow, { w: 1.1 }); p.stipple(ell(x, y, R * 0.8), { n: 20, dir: 'all', o: 0.4 });
      }
    }
    motif(p, spec.motif, mc, { x: cx, y: H * 0.66, s: 1.24 });
    const u = put(spec.title, 62, H * 0.14, W - 124, H * 0.29, spec.face, { max: 52, lines: 6, valign: 'middle' });
    put(spec.author, 66, u.y + u.h + 9, W - 132, 24, spec.face2, { max: 18, lines: 1 });
  } else if (spec.layout === 'arch') {
    cloth(p, W, H, wall.base, pal);
    const ax = 44, aw = W - 88, ay = H * 0.32, ah = H * 0.56;
    const arch = (g: number) => one(`M${ax - g} ${ay + ah + g} L${ax - g} ${ay + aw * 0.42} C${ax - g} ${ay + aw * 0.1} ${ax + aw * 0.24} ${ay - g} ${cx} ${ay - g} C${ax + aw * 0.76} ${ay - g} ${ax + aw + g} ${ay + aw * 0.1} ${ax + aw + g} ${ay + aw * 0.42} L${ax + aw + g} ${ay + ah + g}Z`);
    p.draw(arch(9), wall.trim, { w: 2 }); const s = arch(0); const inside = isDark(wall.base) ? mix(wall.accent, pal.paper, 0.62) : mix(wall.door, wall.base, 0.12);
    p.draw(s, inside, { w: 1.7 }); p.dry(s, mix(inside, pal.paper, 0.35), { n: 18, angle: 70, w: 11, o: 0.3 }); p.stipple(s, { n: 260, dir: 'b', o: 0.35 });
    for (let i = 0; i < 9; i++) p.fill(starShape(r.range(ax + 22, ax + aw - 22), r.range(ay + 34, ay + ah * 0.4), r.range(2.5, 5), 4, 0.36), pal.glow);
    motif(p, spec.motif, { ...mc, a: legible(inside, wall.accent, wall.door, wall.base) }, { x: cx, y: ay + ah * 0.6, s: 1.75 });
    for (const m of [-1, 1]) motif(p, 'sprig', { ...mc, a: pal.leaf[1] }, { x: cx + m * (aw / 2 + 2), y: ay + ah - 14, s: 0.62, r: m * 12 });
    put(spec.title, 26, 24, W - 52, ay - 46, spec.face, { max: 56, lines: 4, valign: 'middle' });
    put(spec.author, 40, H - 38, W - 80, 24, spec.face2, { max: 19, lines: 1, valign: 'middle' });
  } else {
    cloth(p, W, H, wall.base, pal);
    const fr = legible(wall.base, wall.trim, pal.glow);
    p.line(rect(16, 16, W - 32, H - 32), { w: 2.4, color: fr }); p.thin(rect(22, 22, W - 44, H - 44), 1, fr);
    for (const [x, y] of [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]]) { p.draw(ell(x, y, 8.5), wall.accent, { w: 1.4 }); p.fill(starShape(x, y, 6, 5, 0.45), pal.glow); }
    const oy = H * 0.565, disc = ell(cx, oy, 86, 92); p.draw(disc, mix(pal.paper, wall.trim, 0.25), { w: 2 }); p.stipple(disc, { n: 190, dir: 'b', o: 0.28 }); p.thin(ell(cx, oy, 79, 85), 1.1, wall.accent);
    motif(p, spec.motif, { ...mc, paper: pal.paper, a: legible(pal.paper, wall.accent, wall.base) }, { x: cx, y: oy, s: 1.36 });
    put(spec.title, 34, 36, W - 68, H * 0.265, spec.face, { max: 54, lines: 5, valign: 'middle' });
    put(spec.author, 44, H - 76, W - 88, 36, spec.face2, { max: 21, lines: 2, valign: 'middle' });
  }
  p.thin(path(`M9 -4 L9 ${H + 4}`), 1.4, mix(wall.base, pal.line, 0.45), 0.6);
  return p.toString();
}

/** Backstrip. Width follows the length of the book. */
export function drawSpine(spec: CoverSpec, w: number): string {
  const { wall, pal } = spec;
  const H = COVER_H;
  const p = new Pen({ seed: spec.id + spec.title + 'spine', ink: pal.line, weight: 1.7, texture: spec.texture ?? 1 });
  const r = rng(spec.id + 'spine');
  const s = rect(0, 0, w, H);
  p.fill(rect(-5, -5, w + 10, H + 10), wall.base);
  p.dry(s, mix(wall.base, pal.paper, 0.32), { n: 14, angle: 90, w: 6, o: 0.26, len: 0.4 });
  p.dry(s, mix(wall.base, pal.line, 0.36), { n: 12, angle: 90, w: 6, o: 0.2, len: 0.4 });
  p.stipple(s, { n: 170, dir: 'r', o: 0.4, power: 2.2 }); p.stipple(s, { n: 80, dir: 'l', o: 0.3, power: 3 });
  const type = legible(wall.base, wall.type, pal.paper, pal.line);
  const bandC = legible(wall.base, wall.trim, wall.accent);
  const style = r.int(0, 3);
  const bands = style === 0 ? [26, 36, H - 92, H - 82] : style === 1 ? [22, H - 86, H - 26] : style === 2 ? [18, 24, H - 98, H - 30, H - 24] : [40, H - 80];
  for (const y of bands) { const b = rect(-3, y, w + 6, style === 1 ? 7 : 3.6); p.fill(b, bandC); p.thin(path(`M-2 ${y} L${w + 2} ${y} M-2 ${y + (style === 1 ? 7 : 3.6)} L${w + 2} ${y + (style === 1 ? 7 : 3.6)}`), 0.9); }
  const top = Math.max(...bands.filter((b) => b < 100)) + 14, bottom = Math.min(...bands.filter((b) => b > 200)) - 8;
  const long = bottom - top;
  if (style === 3) { const lab = rect(3.5, top - 4, w - 7, long + 6); p.draw(lab, legible(wall.base, wall.trim, pal.paper), { w: 1.2 }); }
  const col = style === 3 ? legible(legible(wall.base, wall.trim, pal.paper), wall.door, pal.line, pal.paper) : type;
  const words = spec.title.split(/\s+/);
  const stackable = w >= 46 && words.every((q) => q.length <= 7) && words.length <= 4;
  if (stackable) {
    const u = lettering(r, spec.title, { x: 6, y: top + 6, w: w - 12, h: long * 0.6 }, { face: spec.face, color: col, max: 26, lines: 6 }); p.raw(u.svg);
    p.raw(`<g transform="translate(${w / 2} ${u.used.y + u.used.h + 14}) rotate(90)">${lettering(r, spec.author, { x: 0, y: -w * 0.18, w: Math.max(20, bottom - (u.used.y + u.used.h) - 20), h: w * 0.36 }, { face: spec.face2, color: col, max: 15, lines: 1, align: 'start', valign: 'middle' }).svg}</g>`);
  } else {
    p.raw(`<g transform="translate(${w / 2} ${top}) rotate(90)">`);
    const t = lettering(r, spec.title, { x: 4, y: -w * 0.33, w: long * 0.66, h: w * 0.66 }, { face: spec.face, color: col, max: w * 0.6, lines: w > 40 && spec.title.length > 18 ? 2 : 1, align: 'start', valign: 'middle' });
    p.raw(t.svg); const from = Math.min(long * 0.72, t.used.w + 20);
    const a = lettering(r, spec.author, { x: 0, y: -w * 0.24, w: long - from - 4, h: w * 0.48 }, { face: spec.face2, color: col, max: Math.min(17, w * 0.38), lines: 1, align: 'start', valign: 'middle' });
    p.raw(`<g transform="translate(${long - a.used.w - 6} 0)">${a.svg}</g></g>`);
  }
  motif(p, spec.motif, colorsOf(wall, pal), { x: w / 2, y: H - 55, s: Math.min(0.42, (w - 10) / 100) });
  p.thin(path(`M2.4 -4 L2.4 ${H + 4} M${w - 2.4} -4 L${w - 2.4} ${H + 4}`), 1, mix(wall.base, pal.line, 0.5), 0.6);
  return p.toString();
}

export const spineWidth = (words: number) => Math.round(Math.max(26, Math.min(66, 24 + Math.sqrt(Math.max(0, words)) * 0.105)));
