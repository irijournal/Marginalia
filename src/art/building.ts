import { Pen, blob, ell, path, poly, rect, rng, hash, bounds, type Pt, type Rand, type Shape } from './pen';
import { isDark, legible, mix } from './color';
import { lettering, type FaceKey, type LetterBox } from './lettering';
import { motif, type MotifColors, type MotifName } from './motifs';
import { HAIR, SKIN, type ArtPalette, type Wall } from './palette';

export type BookState = 'reading' | 'completed' | 'paused' | 'unread';
export type Plan = 'classic' | 'author' | 'vertical' | 'shop' | 'balcony' | 'ornate';
export type Crown = 'plain' | 'gable' | 'dome' | 'turret' | 'battlement' | 'mansard' | 'chimneys' | 'pediment' | 'grass';
export type WindowKind = 'sash' | 'arch' | 'round' | 'gothic' | 'ogee' | 'deco' | 'tall';
export type DoorKind = 'arch' | 'pilaster' | 'studded' | 'round' | 'double' | 'ogee' | 'tiny' | 'plain';
export type Prop = 'topiary' | 'pots' | 'bicycle' | 'crate' | 'cat' | 'bench' | 'anchor' | 'milk' | 'mushrooms' | 'sign' | 'parcel' | 'snail' | 'umbrella' | 'reeds';

export type BuildingSpec = {
  id: string; title: string; author: string;
  wall: Wall; pal: ArtPalette; state: BookState; number: number;
  face?: FaceKey; face2?: FaceKey; motif?: MotifName;
  plan?: Plan; crown?: Crown; window?: WindowKind; door?: DoorKind; props?: Prop[];
  w?: number; h?: number; texture?: number; wobble?: number; weight?: number;
};
export type Drawn = { svg: string; w: number; h: number; d: number; top: number };

/* ---------- arches ---------- */
export const archD = (x: number, y: number, w: number, h: number, rise = w / 2) =>
  `M${x} ${y + h} L${x} ${y + rise} C${x} ${y + rise * 0.45} ${x + w * 0.22} ${y} ${x + w / 2} ${y} C${x + w * 0.78} ${y} ${x + w} ${y + rise * 0.45} ${x + w} ${y + rise} L${x + w} ${y + h}Z`;
const gothicD = (x: number, y: number, w: number, h: number, rise = w * 0.85) =>
  `M${x} ${y + h} L${x} ${y + rise} C${x} ${y + rise * 0.5} ${x + w * 0.28} ${y + rise * 0.14} ${x + w / 2} ${y} C${x + w * 0.72} ${y + rise * 0.14} ${x + w} ${y + rise * 0.5} ${x + w} ${y + rise} L${x + w} ${y + h}Z`;
const ogeeD = (x: number, y: number, w: number, h: number, rise = w * 0.62) =>
  `M${x} ${y + h} L${x} ${y + rise} C${x - w * 0.02} ${y + rise * 0.62} ${x + w * 0.1} ${y + rise * 0.44} ${x + w * 0.24} ${y + rise * 0.42} C${x + w * 0.38} ${y + rise * 0.4} ${x + w * 0.46} ${y + rise * 0.2} ${x + w / 2} ${y} C${x + w * 0.54} ${y + rise * 0.2} ${x + w * 0.62} ${y + rise * 0.4} ${x + w * 0.76} ${y + rise * 0.42} C${x + w * 0.9} ${y + rise * 0.44} ${x + w * 1.02} ${y + rise * 0.62} ${x + w} ${y + rise} L${x + w} ${y + h}Z`;
const one = (d: string) => path(d)[0];

type Ctx = { p: Pen; r: Rand; wall: Wall; pal: ArtPalette; dark: string; light: string; ink: string; lit: boolean; mc: MotifColors };

/* ---------- windows ---------- */

function pane(c: Ctx, shape: Shape) {
  const { p, pal } = c;
  const b = bounds(shape);
  p.open('class="g-off"');
  p.fill(shape, pal.glass);
  p.fill(poly([[b.x + b.w * 0.12, b.y + b.h * 0.72], [b.x + b.w * 0.6, b.y + b.h * 0.12], [b.x + b.w * 0.76, b.y + b.h * 0.12], [b.x + b.w * 0.26, b.y + b.h * 0.74]]), pal.paper, { o: 0.16 });
  p.close();
  p.open('class="g-on"');
  p.fill(shape, pal.glow);
  p.fill(blob([[b.x + b.w * 0.18, b.y + b.h * 0.66], [b.x + b.w * 0.5, b.y + b.h * 0.3], [b.x + b.w * 0.82, b.y + b.h * 0.66], [b.x + b.w * 0.5, b.y + b.h * 0.95]]), pal.core, { o: 0.72 });
  p.close();
}

function bars(c: Ctx, d: string, w = 2) {
  const s = path(d);
  c.p.thin(s, w + 1.7, c.ink);
  c.p.thin(s, w, c.wall.trim);
}

type Inside = 'none' | 'curtains' | 'reader' | 'cat' | 'plant' | 'books';

function curtains(c: Ctx, x: number, y: number, w: number, h: number, closed: boolean, color: string) {
  const { p } = c;
  const k = closed ? 0.52 : 0.4;
  for (const m of [0, 1]) {
    const X = (t: number) => (m ? x + w - t * w : x + t * w);
    const s = one(`M${X(0)} ${y} L${X(k)} ${y} C${X(k * 1.02)} ${y + h * 0.34} ${X(closed ? k : 0.2)} ${y + h * 0.58} ${X(closed ? k * 0.96 : 0.1)} ${y + h * (closed ? 1 : 0.7)} L${X(0)} ${y + h * (closed ? 1 : 0.76)}Z`);
    p.draw(s, color, { w: 1 });
    p.thin(path(`M${X(k * 0.36)} ${y + 2} C${X(k * 0.36)} ${y + h * 0.3} ${X(closed ? k * 0.34 : 0.09)} ${y + h * 0.5} ${X(closed ? k * 0.34 : 0.05)} ${y + h * 0.7} M${X(k * 0.7)} ${y + 2} C${X(k * 0.72)} ${y + h * 0.26} ${X(closed ? k * 0.68 : 0.15)} ${y + h * 0.48} ${X(closed ? k * 0.66 : 0.09)} ${y + h * 0.64}`), 0.8, mix(color, c.ink, 0.45));
  }
}

function reader(c: Ctx, cx: number, base: number, s: number) {
  const { p, r, pal, ink } = c;
  const skin = r.pick(SKIN), hair = r.pick(HAIR), shirt = r.pick([...pal.ribbons, ...pal.bloom]);
  const X = (x: number) => cx + x * s, Y = (y: number) => base + y * s;
  const P = (d: string) => one(d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, a, b) => `${X(+a)} ${Y(+b)}`));
  const style = r.int(0, 3);
  if (style === 0) p.draw(P('M-8 -26 C-13 -14 -13 -2 -10 2 L10 2 C13 -4 12 -16 8 -26Z'), hair, { w: 1 });
  p.draw(P('M-15 2 C-15 -8 -8 -12 0 -12 C8 -12 15 -8 15 2Z'), shirt, { w: 1.1 });
  p.draw(P('M-3 -16 L3 -16 L4 -10 L-4 -10Z'), skin, { w: 0.7 });
  p.draw(ell(X(0), Y(-22), 7.4 * s, 8.6 * s), skin, { w: 1 });
  if (style === 0) p.draw(P('M-8 -20 C-10 -34 10 -34 8 -20 C5 -28 -2 -28 -8 -20Z'), hair, { w: 0.9 });
  if (style === 1) { p.draw(ell(X(1), Y(-34), 4.4 * s), hair, { w: 0.9 }); p.draw(P('M-8 -20 C-10 -33 10 -33 8 -19 C5 -26 -4 -27 -8 -20Z'), hair, { w: 0.9 }); }
  if (style === 2) p.draw(P('M-9 -20 C-12 -35 11 -36 9 -18 C6 -20 6 -25 2 -26 C-3 -25 -7 -26 -9 -20Z'), hair, { w: 0.9 });
  if (style === 3) p.draw(P('M-9 -22 C-11 -36 11 -36 9 -22 C4 -25 -4 -25 -9 -22Z'), r.pick(pal.ribbons), { w: 1 });
  p.thin(path(`M${X(-4.4)} ${Y(-20.6)} L${X(-1.6)} ${Y(-20)} M${X(1.8)} ${Y(-20)} L${X(4.6)} ${Y(-20.6)}`), 0.9, ink);
  p.draw(P('M-12 -5 L0 -2 L12 -5 L12 5 L0 8 L-12 5Z'), r.pick(pal.ribbons), { w: 1.1 });
  p.fill(P('M-10.5 -6 L0 -3.4 L10.5 -6 L10.5 -4.6 L0 -2 L-10.5 -4.6Z'), pal.paper); p.thin(path(`M${X(0)} ${Y(-2.6)} L${X(0)} ${Y(7.4)}`), 0.8, ink);
}

function sillCat(c: Ctx, cx: number, base: number, s: number) {
  const { p, ink, pal } = c;
  const col = c.r.pick([ink, '#d9853b', pal.paper, '#4a4660']);
  const X = (x: number) => cx + x * s, Y = (y: number) => base + y * s;
  const P = (d: string) => one(d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, a, b) => `${X(+a)} ${Y(+b)}`));
  p.draw(P('M9 -2 C16 -2 18 6 15 13 C13 16 11 14 12 11 C13 6 11 4 7 3Z'), col, { w: 0.9 });
  p.draw(P('M-8 1 C-11 -8 -8 -14 -4 -17 L-6 -26 L-2 -22 L3 -22 L7 -26 L6 -17 C11 -12 12 -6 10 1Z'), col, { w: 1 });
  const eye = isDark(col) ? pal.core : ink;
  p.fill(ell(X(-1.4), Y(-18), 0.95 * s), eye); p.fill(ell(X(3.6), Y(-18), 0.95 * s), eye);
}

function plant(c: Ctx, cx: number, base: number, s: number, color?: string) {
  const { p, r, pal } = c;
  for (let i = 0; i < 6; i++) {
    const a = -90 + (i - 2.5) * 27, len = r.range(13, 20) * s, w = 3.2 * s, x = cx, y = base - 9 * s;
    const ca = Math.cos((a * Math.PI) / 180), sa = Math.sin((a * Math.PI) / 180);
    const at = (u: number, v: number) => `${x + u * ca - v * sa} ${y + u * sa + v * ca}`;
    p.draw(one(`M${at(0, 0)} C${at(len * 0.3, -w)} ${at(len * 0.7, -w)} ${at(len, 0)} C${at(len * 0.7, w)} ${at(len * 0.3, w)} ${at(0, 0)}Z`), r.pick(pal.leaf), { w: 0.8 });
  }
  p.draw(poly([[cx - 6 * s, base - 10 * s], [cx + 6 * s, base - 10 * s], [cx + 4.6 * s, base], [cx - 4.6 * s, base]]), color ?? r.pick(pal.ribbons), { w: 1 });
}

function flowerBox(c: Ctx, x: number, y: number, w: number, bloom: boolean) {
  const { p, r, pal, ink } = c;
  const n = Math.round(w / 6.5);
  for (let i = 0; i < n * 2; i++) {
    const px = x + 2 + r() * (w - 4), py = y - r.range(-1, 6), a = r.range(200, 340), l = r.range(6, 11);
    p.thin(path(`M${px} ${y + 2} Q${px + Math.cos(a) * 3} ${py - 3} ${px + Math.cos((a * Math.PI) / 180) * l * 0.6} ${py + Math.sin((a * Math.PI) / 180) * l}`), 2.2, r.pick(pal.leaf));
  }
  if (bloom) for (let i = 0; i < n; i++) {
    const px = x + 4 + ((w - 8) * i) / Math.max(1, n - 1) + r.range(-1.6, 1.6), py = y - r.range(3, 10), col = r.pick(pal.bloom);
    for (let k = 0; k < 5; k++) { const a = (k * 72 * Math.PI) / 180 + i; p.fill(ell(px + Math.cos(a) * 2.3, py + Math.sin(a) * 2.3, 1.9), col); }
    p.fill(ell(px, py, 1.25), pal.core); p.thin(ell(px, py, 3.7), 0.5, ink, 0.55);
  }
  p.draw(poly([[x, y], [x + w, y], [x + w - 2, y + 9], [x + 2, y + 9]]), c.wall.door, { w: 1.1 });
  p.thin(path(`M${x + 4} ${y + 4.5} L${x + w - 4} ${y + 4.5}`), 0.7, c.light);
}

function windowAt(c: Ctx, kind: WindowKind, cx: number, sill: number, w: number, h: number, o: { inside?: Inside; shutters?: boolean; box?: boolean; bloom?: boolean; closed?: boolean; curtain?: string } = {}) {
  const { p, wall, ink, pal } = c;
  if (kind === 'round') { const q = Math.min(w * 1.12, h); w = q; h = q; }
  const x = cx - w / 2, y = sill - h;
  const fr = Math.max(3, w * 0.085);
  if (o.shutters) for (const m of [-1, 1]) {
    const sw = w * 0.34, sx = m < 0 ? x - fr - sw : x + w + fr;
    p.draw(rect(sx, y + 1, sw, h - 2), wall.accent, { w: 1.2 });
    p.thin(rect(sx + 3, y + 5, sw - 6, h - 10), 0.8, mix(wall.accent, ink, 0.5));
    let d = ''; for (let q = y + 9; q < sill - 7; q += 5) d += `M${sx + 4} ${q} L${sx + sw - 4} ${q + 0.6}`;
    p.thin(path(d), 0.9, mix(wall.accent, ink, 0.55));
  }
  const outer = kind === 'arch' ? archD(x - fr, y - fr, w + fr * 2, h + fr, (w + fr * 2) / 2)
    : kind === 'gothic' ? gothicD(x - fr, y - fr * 1.6, w + fr * 2, h + fr * 1.6)
    : kind === 'ogee' ? ogeeD(x - fr, y - fr * 1.8, w + fr * 2, h + fr * 1.8)
    : kind === 'round' ? '' : `M${x - fr} ${y - fr} L${x + w + fr} ${y - fr} L${x + w + fr} ${sill} L${x - fr} ${sill}Z`;
  const inner = kind === 'arch' ? archD(x, y, w, h) : kind === 'gothic' ? gothicD(x, y, w, h) : kind === 'ogee' ? ogeeD(x, y, w, h) : `M${x} ${y} L${x + w} ${y} L${x + w} ${sill} L${x} ${sill}Z`;
  const glass = kind === 'round' ? ell(cx, sill - h / 2, w / 2, h / 2) : one(inner);
  p.draw(kind === 'round' ? ell(cx, sill - h / 2, w / 2 + fr, h / 2 + fr) : one(outer), wall.trim, { w: 1.35 });
  pane(c, glass);
  const inside = o.inside ?? 'none';
  const cur = o.curtain ?? wall.accent;
  if (inside === 'books') { let bx = x + 3; while (bx < x + w - 6) { const bw = c.r.range(3, 6), bh = c.r.range(h * 0.24, h * 0.4); p.draw(rect(bx, sill - bh, bw, bh), c.r.pick([...pal.ribbons, ...pal.bloom]), { w: 0.7 }); bx += bw + 0.6; } }
  if (inside === 'reader') reader(c, cx, sill - (o.box ? 7 : 0), Math.min(w / 34, h / 52));
  if (inside === 'curtains' || o.closed) { if (kind !== 'round') curtains(c, x, kind === 'sash' || kind === 'deco' || kind === 'tall' ? y : y + h * 0.16, w, kind === 'sash' || kind === 'deco' || kind === 'tall' ? h : h * 0.84, !!o.closed, cur); }
  const busy = inside === 'reader';
  if (kind === 'sash') bars(c, busy ? `M${x} ${y + h * 0.24} L${x + w} ${y + h * 0.24} M${cx} ${y} L${cx} ${y + h * 0.24}` : `M${cx} ${y} L${cx} ${sill} M${x} ${y + h * 0.36} L${x + w} ${y + h * 0.36} M${x} ${y + h * 0.68} L${x + w} ${y + h * 0.68}`);
  if (kind === 'tall') bars(c, `M${cx} ${y} L${cx} ${sill} M${x} ${y + h * 0.22} L${x + w} ${y + h * 0.22} M${x} ${y + h * 0.48} L${x + w} ${y + h * 0.48} M${x} ${y + h * 0.74} L${x + w} ${y + h * 0.74}`);
  if (kind === 'arch') bars(c, busy ? `M${x} ${y + w * 0.5} L${x + w} ${y + w * 0.5} M${cx} ${y + w * 0.5} L${cx} ${y} M${cx} ${y + w * 0.5} L${x + w * 0.16} ${y + w * 0.16} M${cx} ${y + w * 0.5} L${x + w * 0.84} ${y + w * 0.16}` : `M${cx} ${y} L${cx} ${sill} M${x} ${y + w * 0.5} L${x + w} ${y + w * 0.5} M${cx} ${y + w * 0.5} L${x + w * 0.16} ${y + w * 0.16} M${cx} ${y + w * 0.5} L${x + w * 0.84} ${y + w * 0.16} M${x} ${y + h * 0.72} L${x + w} ${y + h * 0.72}`);
  if (kind === 'gothic') bars(c, `M${cx} ${y + h * (busy ? 0.0 : 0)} L${cx} ${busy ? y + h * 0.34 : sill} M${x} ${y + h * 0.34} L${x + w} ${y + h * 0.34}${busy ? '' : ` M${x} ${y + h * 0.66} L${x + w} ${y + h * 0.66}`} M${x} ${y + h * 0.34} Q${x + w * 0.26} ${y + h * 0.1} ${cx} ${y + h * 0.34} Q${x + w * 0.74} ${y + h * 0.1} ${x + w} ${y + h * 0.34}`, 1.5);
  if (kind === 'ogee' && !busy) {
    let d = `M${x} ${y + h * 0.44} L${x + w} ${y + h * 0.44}`;
    for (let q = 0; q < 4; q++) d += ` M${x + (w * q) / 4} ${sill} L${x + (w * (q + 1)) / 4} ${y + h * 0.44} M${x + (w * (q + 1)) / 4} ${sill} L${x + (w * q) / 4} ${y + h * 0.44}`;
    bars(c, d, 1);
  }
  if (kind === 'round') bars(c, `M${cx} ${sill - h} L${cx} ${sill} M${x} ${sill - h / 2} L${x + w} ${sill - h / 2}`);
  if (kind === 'deco') bars(c, busy ? `M${cx} ${y} L${x} ${y + h * 0.4} M${cx} ${y} L${x + w} ${y + h * 0.4}` : `M${cx} ${y} L${x} ${y + h / 2} L${cx} ${sill} L${x + w} ${y + h / 2} L${cx} ${y}`);
  p.line(glass, { w: 1.1 });
  if (inside === 'cat') sillCat(c, cx + w * 0.12, sill, Math.min(w / 34, h / 40));
  if (inside === 'plant') plant(c, cx - w * 0.16, sill, Math.min(w / 38, 1));
  if (kind !== 'round') {
    p.draw(rect(x - fr - 3.5, sill, w + fr * 2 + 7, 5), wall.trim, { w: 1.2 });
    p.fill(rect(x - fr - 1, sill + 6, w + fr * 2 + 3, 3), ink, { o: 0.22 });
    if (kind === 'sash' || kind === 'tall') p.draw(rect(x - fr - 2.5, y - fr - 5, w + fr * 2 + 5, 5), wall.trim, { w: 1.1 });
  }
  if (o.box) flowerBox(c, x - fr - 1, sill - 1, w + fr * 2 + 2, !!o.bloom);
}

/* ---------- doors ---------- */

function wallLamp(c: Ctx, x: number, y: number, flip = 1) {
  const { p, pal, ink } = c;
  p.raw(`<circle class="g-on" cx="${x}" cy="${y + 4}" r="30" fill="url(#lamp-glow)"/>`);
  p.thin(path(`M${x + 9 * flip} ${y - 10} C${x + 3 * flip} ${y - 15} ${x} ${y - 13} ${x} ${y - 8} M${x + 9 * flip} ${y - 14} L${x + 9 * flip} ${y + 6}`), 1.6, ink);
  p.open('class="g-off"').draw(poly([[x - 4, y - 3], [x + 4, y - 3], [x + 3, y + 10], [x - 3, y + 10]]), pal.glass, { w: 1 }); p.close();
  p.open('class="g-on"').draw(poly([[x - 4, y - 3], [x + 4, y - 3], [x + 3, y + 10], [x - 3, y + 10]]), pal.core, { w: 1 }); p.close();
  p.draw(poly([[x - 6, y - 3], [x, y - 9], [x + 6, y - 3]]), ink, { w: 1 }); p.fill(rect(x - 4, y + 10, 8, 2.4), ink);
}

function doorAt(c: Ctx, kind: DoorKind, cx: number, w: number, h: number, o: { number: number; ajar: boolean; wreath: boolean; lamps: boolean; steps: number }) {
  const { p, wall, pal, ink, r } = c;
  const base = -o.steps * 6;
  const x = cx - w / 2, y = base - h;
  const doorDark = mix(wall.door, ink, 0.38), doorLight = mix(wall.door, pal.paper, 0.24);
  for (let i = 0; i < o.steps; i++) {
    const s = rect(x - 9 - (o.steps - i) * 4, -(i + 1) * 6, w + 18 + (o.steps - i) * 8, 6);
    p.draw(s, mix(wall.trim, pal.pavement, 0.45), { w: 1.15 });
  }
  const leafs = (sh: Shape) => { p.fill(sh, wall.door, { dx: 0.6, dy: 0.5 }); p.dry(sh, doorLight, { n: 7, angle: 90, w: 3, o: 0.34 }); p.stipple(sh, { n: 50, dir: 'r', o: 0.45, color: ink }); };
  const knob = (kx: number, ky: number) => p.draw(ell(kx, ky, 1.9), pal.glow, { w: 0.8 });
  const panel = (px: number, py: number, pw: number, ph: number) => { p.thin(rect(px, py, pw, ph), 1, doorDark); p.thin(path(`M${px + 1.5} ${py + ph - 1} L${px + pw - 1} ${py + ph - 1} L${px + pw - 1} ${py + 2}`), 0.8, doorLight); };
  const slot = (sx: number, sy: number) => { p.draw(rect(sx - 4.5, sy, 9, 3), pal.glow, { w: 0.7 }); };

  if (kind === 'arch' || kind === 'double') {
    p.draw(one(archD(x - 8, y - 8, w + 16, h + 8, (w + 16) / 2)), wall.trim, { w: 1.5 });
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i * Math.PI) / 6; p.thin(path(`M${cx + Math.cos(a) * (w / 2 + 1)} ${y + w / 2 + Math.sin(a) * (w / 2 + 1)} L${cx + Math.cos(a) * (w / 2 + 7)} ${y + w / 2 + Math.sin(a) * (w / 2 + 7)}`), 0.8, mix(wall.trim, ink, 0.5)); }
    const s = one(archD(x, y, w, h)); leafs(s);
    const fan = one(`M${x + 3} ${y + w * 0.5} C${x + 3} ${y + w * 0.2} ${x + w * 0.24} ${y + 4} ${cx} ${y + 4} C${x + w * 0.76} ${y + 4} ${x + w - 3} ${y + w * 0.2} ${x + w - 3} ${y + w * 0.5}Z`);
    pane(c, fan); p.thin(path(`M${cx} ${y + w * 0.5} L${cx} ${y + 4} M${cx} ${y + w * 0.5} L${x + w * 0.2} ${y + w * 0.19} M${cx} ${y + w * 0.5} L${x + w * 0.8} ${y + w * 0.19}`), 1.4, wall.trim); p.line(fan, { w: 1 });
    const t = y + w * 0.5 + 6, b = base - 5;
    if (kind === 'double') { p.line(path(`M${cx} ${y + w * 0.5} L${cx} ${base}`), { w: 1.3 }); for (const m of [0, 1]) { const px = m ? cx + 3.5 : x + 4; panel(px, t, w / 2 - 7.5, (b - t) * 0.42); panel(px, t + (b - t) * 0.5, w / 2 - 7.5, (b - t) * 0.5); } knob(cx - 4, base - h * 0.34); knob(cx + 4, base - h * 0.34); }
    else { panel(x + 5, t, w / 2 - 7.5, (b - t) * 0.42); panel(cx + 2.5, t, w / 2 - 7.5, (b - t) * 0.42); panel(x + 5, t + (b - t) * 0.52, w / 2 - 7.5, (b - t) * 0.46); panel(cx + 2.5, t + (b - t) * 0.52, w / 2 - 7.5, (b - t) * 0.46); knob(x + w - 5, base - h * 0.36); slot(cx, base - h * 0.3); }
    p.line(s, { w: 1.4 });
  } else if (kind === 'pilaster' || kind === 'plain') {
    if (kind === 'pilaster') {
      for (const m of [-1, 1]) { const px = m < 0 ? x - 12 : x + w + 3; p.draw(rect(px, y - 2, 9, h + 2), wall.trim, { w: 1.2 }); p.thin(path(`M${px + 3} ${y + 4} L${px + 3} ${base - 8} M${px + 6} ${y + 4} L${px + 6} ${base - 8}`), 0.7, mix(wall.trim, ink, 0.5)); p.draw(rect(px - 1.5, base - 6, 12, 6), wall.trim, { w: 1 }); }
      if (r.chance(0.5)) { p.draw(poly([[x - 17, y - 11], [cx, y - 27], [x + w + 17, y - 11]]), wall.trim, { w: 1.4 }); p.draw(ell(cx, y - 16.5, 3.4), wall.accent, { w: 0.9 }); }
      p.draw(rect(x - 17, y - 12, w + 34, 10), wall.trim, { w: 1.4 });
      p.thin(path(`M${x - 13} ${y - 7} L${x + w + 13} ${y - 7}`), 0.8, mix(wall.trim, ink, 0.5));
    } else p.draw(rect(x - 5, y - 5, w + 10, h + 5), wall.trim, { w: 1.3 });
    const s = rect(x, y, w, h); leafs(s);
    const g = rect(x + 6, y + 6, w - 12, h * 0.26); pane(c, g); bars(c, `M${cx} ${y + 6} L${cx} ${y + 6 + h * 0.26}`, 1.2); p.line(g, { w: 1 });
    const t = y + h * 0.26 + 12; panel(x + 5, t, w / 2 - 7, (base - t) * 0.42); panel(cx + 2, t, w / 2 - 7, (base - t) * 0.42); panel(x + 5, t + (base - t) * 0.5, w / 2 - 7, (base - t) * 0.42); panel(cx + 2, t + (base - t) * 0.5, w / 2 - 7, (base - t) * 0.42);
    knob(x + w - 5, base - h * 0.42); slot(cx, base - h * 0.37); p.line(s, { w: 1.4 });
  } else if (kind === 'studded') {
    p.draw(one(archD(x - 7, y - 7, w + 14, h + 7, (w + 14) * 0.42)), wall.trim, { w: 1.5 });
    const s = one(archD(x, y, w, h, w * 0.42)); leafs(s);
    p.thin(path(`M${x + w / 4} ${y + 8} L${x + w / 4} ${base} M${cx} ${y + 2} L${cx} ${base} M${x + (w * 3) / 4} ${y + 8} L${x + (w * 3) / 4} ${base}`), 1, doorDark);
    for (const q of [0.3, 0.78]) { p.thin(path(`M${x + 1} ${y + h * q} L${x + w * 0.7} ${y + h * q}`), 3.4, ink); for (let i = 0; i < 4; i++) p.fill(ell(x + 5 + i * (w * 0.19), y + h * q, 1.1), pal.glow); }
    p.thin(ell(x + w - 8, y + h * 0.55, 3.6), 1.4, pal.glow); p.line(s, { w: 1.4 });
  } else if (kind === 'round') {
    const R = Math.min(h, w * 1.25) / 2; const cy = base - R + 4;
    p.draw(ell(cx, cy, R + 7), wall.trim, { w: 1.5 }); const s = ell(cx, cy, R); leafs(s);
    p.thin(path(`M${cx - R * 0.5} ${cy - R * 0.84} L${cx - R * 0.5} ${cy + R * 0.84} M${cx} ${cy - R} L${cx} ${cy + R} M${cx + R * 0.5} ${cy - R * 0.84} L${cx + R * 0.5} ${cy + R * 0.84}`), 1, doorDark); knob(cx, cy + 1); p.line(s, { w: 1.4 });
    p.fill(rect(cx - R - 10, -1, R * 2 + 20, 9), pal.pavement, { o: 0 });
  } else if (kind === 'ogee') {
    p.draw(rect(x - 9, y - 12, w + 18, h + 12), wall.trim, { w: 1.4 });
    for (const m of [-1, 1]) for (let i = 0; i < 2; i++) { const fx = cx + m * (w / 2 - 1 - i * 6), fy = y - 4 + i * 0.5; for (let k = 0; k < 5; k++) { const a = (k * 72 * Math.PI) / 180; p.fill(ell(fx + Math.cos(a) * 1.8, fy + Math.sin(a) * 1.8, 1.4), wall.accent); } }
    const s = one(ogeeD(x, y, w, h)); leafs(s); p.line(path(`M${cx} ${y + 8} L${cx} ${base}`), { w: 1.2 });
    for (const m of [0, 1]) for (let i = 0; i < 3; i++) { const px = (m ? cx + 3.5 : x + 3.5), py = y + h * (0.4 + i * 0.2); p.thin(rect(px, py, w / 2 - 7, h * 0.16), 0.9, doorDark); p.fill(ell(px + w / 4 - 3.5, py + h * 0.08, 1.8), wall.accent); }
    p.thin(ell(cx - 4, y + h * 0.62, 2.4), 1.1, pal.glow); p.thin(ell(cx + 4, y + h * 0.62, 2.4), 1.1, pal.glow); p.line(s, { w: 1.4 });
  } else if (kind === 'tiny') {
    const w2 = w * 0.46, h2 = h * 0.42, x2 = cx + w * 0.62;
    p.draw(one(archD(x - 6, y - 6, w + 12, h + 6, (w + 12) / 2)), wall.trim, { w: 1.4 }); const s = one(archD(x, y, w, h)); leafs(s);
    panel(x + 5, y + w * 0.5, w - 10, h * 0.2); panel(x + 5, y + h * 0.62, w - 10, h * 0.3); knob(x + w - 6, base - h * 0.42); p.line(s, { w: 1.3 });
    p.draw(one(archD(x2 - 3, base - h2 - 3, w2 + 6, h2 + 3, w2 / 2 + 3)), pal.paper, { w: 1.1 }); const t = one(archD(x2, base - h2, w2, h2)); p.draw(t, wall.accent, { w: 1.1 }); p.fill(ell(x2 + w2 - 4, base - h2 * 0.42, 1.2), pal.glow); p.thin(path(`M${x2 + 3} ${base - h2 * 0.6} L${x2 + w2 - 3} ${base - h2 * 0.6}`), 0.8, ink);
  }
  if (o.ajar) p.raw(`<g class="g-on"><ellipse cx="${cx}" cy="7" rx="${w * 1.25}" ry="10" fill="url(#lamp-glow)"/></g>`);
  if (o.wreath && kind !== 'round') {
    const wy = y + h * (kind === 'arch' ? 0.52 : 0.3), R = Math.min(9, w * 0.22);
    p.thin(ell(cx, wy, R), 5.4, ink); p.thin(ell(cx, wy, R), 3.8, pal.leaf[0]);
    for (let i = 0; i < 7; i++) { const a = (i * 51 * Math.PI) / 180; p.fill(ell(cx + Math.cos(a) * R, wy + Math.sin(a) * R, 1.35), pal.bloom[i % pal.bloom.length]); }
    p.draw(one(`M${cx} ${wy + R - 1} L${cx - 6} ${wy + R + 5} L${cx - 5} ${wy + R - 3}Z M${cx} ${wy + R - 1}`), pal.ribbons[0], { w: 0.7 }); p.draw(one(`M${cx} ${wy + R - 1} L${cx + 6} ${wy + R + 5} L${cx + 5} ${wy + R - 3}Z`), pal.ribbons[0], { w: 0.7 });
  }
  if (o.lamps) for (const m of [-1, 1]) wallLamp(c, cx + m * (w / 2 + (kind === 'pilaster' ? 27 : 21)), y + h * 0.28, -m);
  return { x, y, base };
}

/* ---------- things on the pavement ---------- */

export function prop(c: Ctx, kind: Prop, x: number) {
  const { p, r, pal, ink, wall } = c;
  switch (kind) {
    case 'topiary': {
      p.draw(poly([[x - 9, -19], [x + 9, -19], [x + 6.5, 0], [x - 6.5, 0]]), r.pick(['#c4552d', ...pal.ribbons]), { w: 1.2 }); p.draw(rect(x - 11, -23, 22, 5), mix('#c4552d', pal.paper, 0.15), { w: 1.1 });
      p.thin(path(`M${x} -23 L${x} -34`), 2.4, ink);
      for (const [dy, R] of r.chance(0.5) ? [[-44, 13]] : [[-42, 11.5], [-61, 8.5]]) { const pts: Pt[] = []; for (let i = 0; i < 11; i++) { const a = (i * Math.PI * 2) / 11, q = R * (i % 2 ? 1.12 : 0.92); pts.push([x + Math.cos(a) * q, dy + Math.sin(a) * q]); } const b = blob(pts); p.draw(b, pal.leaf[0], { w: 1.2 }); p.stipple(b, { n: 70, dir: 'b', o: 0.6 }); for (let i = 0; i < 5; i++) p.raw(`<circle class="g-on" cx="${(x + r.range(-R * 0.7, R * 0.7)).toFixed(1)}" cy="${(dy + r.range(-R * 0.7, R * 0.7)).toFixed(1)}" r="1.2" fill="${pal.core}"/>`); }
      break;
    }
    case 'pots': for (const [dx, s] of [[0, 1], [15, 0.72], [-13, 0.62]] as const) { const col = r.pick(pal.ribbons); plant(c, x + dx, 0, s * 1.05, col); if (r.chance(0.7)) for (let i = 0; i < 3; i++) p.draw(ell(x + dx + r.range(-6, 6) * s, -r.range(16, 26) * s, 2.5 * s), r.pick(pal.bloom), { w: 0.6 }); } break;
    case 'bicycle': {
      const col = r.pick(pal.ribbons);
      for (const wx of [-16, 17]) { p.thin(ell(x + wx, -12, 11.5), 1.8, ink); let d = ''; for (let i = 0; i < 6; i++) { const a = (i * 30 * Math.PI) / 180; d += `M${x + wx - Math.cos(a) * 11} ${-12 - Math.sin(a) * 11} L${x + wx + Math.cos(a) * 11} ${-12 + Math.sin(a) * 11}`; } p.thin(path(d), 0.45, ink, 0.7); }
      const f = path(`M${x - 16} -12 L${x - 6} -29 L${x + 12} -29 L${x} -12 L${x - 16} -12 M${x - 8} -34 L${x} -12 M${x + 17} -12 L${x + 11} -35 L${x + 5} -36`); p.thin(f, 3, ink); p.thin(f, 1.6, col);
      p.thin(path(`M${x - 13} -35 L${x - 4} -35`), 3, ink); p.draw(poly([[x + 11, -36], [x + 25, -36], [x + 23, -25], [x + 13, -25]]), pal.paper, { w: 1 }); p.hatch(poly([[x + 11, -36], [x + 25, -36], [x + 23, -25], [x + 13, -25]]), { angle: 45, gap: 3, w: 0.5 }); p.draw(rect(x + 15, -43, 4, 7), r.pick(pal.bloom), { w: 0.7 }); p.draw(rect(x + 19, -41, 3, 5), r.pick(pal.ribbons), { w: 0.7 });
      break;
    }
    case 'crate': {
      let bx = x - 13; for (let i = 0; i < 6; i++) { const bw = r.range(3.4, 5.4), bh = r.range(15, 23); p.draw(rect(bx, -bh, bw, bh - 4), r.pick([...pal.ribbons, ...pal.bloom, pal.paper]), { w: 0.8 }); bx += bw; }
      const s = rect(x - 16, -12, 32, 12); p.draw(s, '#c08a55', { w: 1.2 }); p.thin(path(`M${x - 16} -6 L${x + 16} -6 M${x - 11} -12 L${x - 11} 0 M${x + 11} -12 L${x + 11} 0`), 0.8, mix('#c08a55', ink, 0.55)); break;
    }
    case 'cat': { p.raw(`<g transform="translate(0 0)">`); sillCat(c, x, 0, 1.12); p.raw('</g>'); break; }
    case 'bench': { const wood = '#b87a45'; for (const q of [-17, -24]) p.draw(rect(x - 27, q - 5, 54, 5), wood, { w: 1 }); p.draw(rect(x - 29, -12, 58, 5), wood, { w: 1.1 }); p.thin(path(`M${x - 24} 0 L${x - 24} -30 M${x + 24} 0 L${x + 24} -30`), 2.6, ink); p.draw(poly([[x + 6, -12], [x + 18, -14], [x + 20, -12], [x + 8, -10]]), pal.ribbons[0], { w: 0.8 }); break; }
    case 'anchor': { p.thin(ell(x, -46, 4.6), 2.8, ink); const d = path(`M${x} -41 L${x} -6 M${x - 9} -34 L${x + 9} -34 M${x - 16} -18 C${x - 14} -4 ${x + 14} -4 ${x + 16} -18`); p.thin(d, 5, ink); p.thin(d, 2.6, mix(wall.accent, pal.paper, 0.2)); p.fill(poly([[x - 20, -14], [x - 15, -24], [x - 11, -14]]), ink); p.fill(poly([[x + 20, -14], [x + 15, -24], [x + 11, -14]]), ink); break; }
    case 'milk': for (const dx of [-5, 5]) { p.draw(one(`M${x + dx - 3.6} 0 L${x + dx - 3.6} -11 C${x + dx - 3.6} -15 ${x + dx - 1.8} -15 ${x + dx - 1.8} -19 L${x + dx + 1.8} -19 C${x + dx + 1.8} -15 ${x + dx + 3.6} -15 ${x + dx + 3.6} -11 L${x + dx + 3.6} 0Z`), '#fffaf0', { w: 1 }); p.fill(rect(x + dx - 2.2, -21, 4.4, 2.6), pal.ribbons[0]); } break;
    case 'mushrooms': for (const [dx, s, i] of [[0, 1, 0], [13, 0.66, 1], [-11, 0.55, 2]] as const) { p.draw(one(`M${x + dx - 3.4 * s} 0 L${x + dx - 2.6 * s} ${-13 * s} L${x + dx + 2.6 * s} ${-13 * s} L${x + dx + 3.4 * s} 0Z`), pal.paper, { w: 1 }); p.draw(one(`M${x + dx - 12 * s} ${-12 * s} C${x + dx - 11 * s} ${-29 * s} ${x + dx + 11 * s} ${-29 * s} ${x + dx + 12 * s} ${-12 * s} C${x + dx + 5 * s} ${-9 * s} ${x + dx - 5 * s} ${-9 * s} ${x + dx - 12 * s} ${-12 * s}Z`), pal.bloom[i % pal.bloom.length], { w: 1.1 }); p.fill(ell(x + dx - 4 * s, -18 * s, 1.9 * s), pal.paper); p.fill(ell(x + dx + 4 * s, -20 * s, 1.5 * s), pal.paper); } break;
    case 'sign': { p.thin(path(`M${x - 9} 0 L${x - 4} -30 M${x + 9} 0 L${x + 4} -30`), 2.4, ink); const s = poly([[x - 11, -4], [x - 7, -34], [x + 7, -34], [x + 11, -4]]); p.draw(s, '#2c3a52', { w: 1.2 }); p.thin(path(`M${x - 5} -27 L${x + 5} -27 M${x - 6} -21 L${x + 4} -21 M${x - 7} -15 L${x + 6} -15 M${x - 4} -9 C${x - 1} -13 ${x + 2} -6 ${x + 5} -10`), 1, pal.paper); break; }
    case 'parcel': { const s = rect(x - 9, -13, 18, 13); p.draw(s, '#cf9f68', { w: 1.1 }); p.thin(path(`M${x} -13 L${x} 0 M${x - 9} -7 L${x + 9} -7`), 1.3, pal.ribbons[0]); p.thin(path(`M${x} -13 C${x - 6} -19 ${x - 7} -13 ${x} -13 C${x + 6} -19 ${x + 7} -13 ${x} -13`), 1.2, pal.ribbons[0]); p.draw(poly([[x + 2, -12], [x + 7.5, -12], [x + 7.5, -8.4], [x + 2, -8.4]]), pal.paper, { w: 0.5 }); break; }
    case 'snail': { p.draw(one(`M${x - 14} 0 C${x - 8} -4 ${x} -4 ${x + 6} -4 C${x + 10} -4 ${x + 10} -10 ${x + 14} -10 C${x + 17} -8 ${x + 14} 0 ${x + 8} 0Z`), '#d9b48a', { w: 1 }); p.draw(ell(x - 2, -9, 8), pal.bloom[0], { w: 1.1 }); p.thin(path(`M${x - 2} -9 C${x} -11 ${x + 2} -8 ${x - 1} -6 C${x - 5} -4 ${x - 8} -9 ${x - 5} -13`), 0.9, ink); p.thin(path(`M${x + 13} -10 L${x + 12} -16 M${x + 15} -9 L${x + 18} -14`), 0.9, ink); break; }
    case 'umbrella': { p.draw(one(`M${x - 7} -22 L${x + 7} -22 L${x + 5.6} 0 L${x - 5.6} 0Z`), wall.accent, { w: 1.1 }); for (const [dx, col] of [[-3, 0], [3, 1]] as const) { p.draw(one(`M${x + dx - 2.6} -18 L${x + dx} -48 L${x + dx + 2.6} -18Z`), pal.ribbons[col % pal.ribbons.length], { w: 0.9 }); p.thin(path(`M${x + dx} -47 L${x + dx} -52 C${x + dx} -57 ${x + dx + 5} -57 ${x + dx + 5} -53`), 1.7, ink); } break; }
    case 'reeds': for (let i = 0; i < 9; i++) { const dx = (i - 4) * 3.6, h = r.range(20, 44); p.thin(path(`M${x + dx} 0 Q${x + dx + r.range(-2, 2)} ${-h * 0.6} ${x + dx + r.range(-6, 6)} ${-h}`), r.range(1.6, 2.6), r.pick(pal.leaf)); } break;
  }
}

/* ---------- roofs ---------- */

function crownOn(c: Ctx, kind: Crown, W: number, D: number, yL: number, H: number) {
  const { p, r, wall, pal, ink, dark } = c;
  const roof = mix(wall.door, wall.base, 0.12);
  const top = -H;
  if (kind === 'gable' || kind === 'mansard') {
    const hh = kind === 'gable' ? W * 0.36 : 40;
    const s = kind === 'gable' ? poly([[-9, yL + 7], [W / 2, yL - hh], [W + 9, yL + 7]]) : poly([[-7, yL + 7], [12, yL - hh], [W - 12, yL - hh], [W + 7, yL + 7]]);
    p.draw(kind === 'gable' ? poly([[W / 2, yL - hh], [W + 9, yL + 7], [W + D + 7, yL + 13], [W / 2 + D * 0.7, yL - hh + 9]]) : poly([[W - 12, yL - hh], [W + 7, yL + 7], [W + D + 5, yL + 13], [W - 12 + D * 0.7, yL - hh + 7]]), mix(roof, ink, 0.4), { w: 1.3 });
    p.fill(s, roof); let d = '';
    for (let q = yL - hh + 9; q < yL + 4; q += 8) { const t = (q - (yL - hh)) / (hh + 7); const xa = kind === 'gable' ? W / 2 - (W / 2 + 9) * t : 12 - 19 * t, xb = kind === 'gable' ? W / 2 + (W / 2 + 9) * t : W - 12 + 19 * t; for (let xx = xa + 2; xx < xb - 5; xx += 9) d += `M${xx} ${q} Q${xx + 4.5} ${q + 6} ${Math.min(xb, xx + 9)} ${q}`; }
    p.thin(path(d), 0.85, mix(roof, ink, 0.55)); p.dry(s, mix(roof, pal.paper, 0.35), { n: 6, angle: 4, w: 4, o: 0.3 }); p.line(s, { w: 1.7 });
    if (kind === 'mansard') { const cx = W / 2; p.draw(poly([[cx - 14, yL + 2], [cx - 14, yL - 20], [cx, yL - 32], [cx + 14, yL - 20], [cx + 14, yL + 2]]), wall.trim, { w: 1.3 }); const g = one(archD(cx - 8, yL - 21, 16, 21)); pane(c, g); bars(c, `M${cx} ${yL - 21} L${cx} ${yL} M${cx - 8} ${yL - 10} L${cx + 8} ${yL - 10}`, 1.1); p.line(g, { w: 1 }); }
    return kind === 'gable' ? hh : hh;
  }
  if (kind === 'dome') {
    const cx = W / 2; p.draw(rect(cx - W * 0.3, yL - 14, W * 0.6, 18), wall.trim, { w: 1.3 });
    for (let i = 0; i < 4; i++) { const g = one(ogeeD(cx - W * 0.26 + i * W * 0.132, yL - 11, W * 0.1, 13)); pane(c, g); p.line(g, { w: 0.9 }); }
    const s = one(`M${cx - W * 0.29} ${yL - 14} C${cx - W * 0.4} ${yL - 34} ${cx - W * 0.2} ${yL - 50} ${cx} ${yL - 66} C${cx + W * 0.2} ${yL - 50} ${cx + W * 0.4} ${yL - 34} ${cx + W * 0.29} ${yL - 14}Z`);
    p.draw(s, wall.accent, { w: 1.6 }); p.thin(path(`M${cx} ${yL - 64} C${cx - W * 0.1} ${yL - 46} ${cx - W * 0.13} ${yL - 30} ${cx - W * 0.1} ${yL - 15} M${cx} ${yL - 64} C${cx + W * 0.1} ${yL - 46} ${cx + W * 0.13} ${yL - 30} ${cx + W * 0.1} ${yL - 15}`), 0.9, mix(wall.accent, ink, 0.5)); p.stipple(s, { dir: 'r', n: 80 }); p.thin(path(`M${cx} ${yL - 66} L${cx} ${yL - 82}`), 1.8, ink); p.draw(ell(cx, yL - 74, 3), pal.glow, { w: 0.9 }); p.draw(ell(cx, yL - 81, 2), pal.glow, { w: 0.8 });
    return 82;
  }
  if (kind === 'turret') {
    const cx = W * 0.72, w = W * 0.4; p.draw(rect(cx - w / 2, yL - 34, w, 42), wall.base, { w: 1.4 }); const g = one(archD(cx - 6, yL - 26, 12, 20)); p.draw(one(archD(cx - 8.5, yL - 28.5, 17, 23)), wall.trim, { w: 1 }); pane(c, g); p.line(g, { w: 1 });
    const s = poly([[cx - w / 2 - 6, yL - 32], [cx, yL - 88], [cx + w / 2 + 6, yL - 32]]); p.draw(s, roof, { w: 1.6 }); p.hatch(s, { angle: 6, gap: 7, w: 0.8, o: 0.6 }); p.thin(path(`M${cx} ${yL - 88} L${cx} ${yL - 104}`), 1.5, ink); p.draw(poly([[cx, yL - 104], [cx + 17, yL - 99], [cx, yL - 94]]), pal.ribbons[0], { w: 1 });
    return 104;
  }
  if (kind === 'battlement') { const n = Math.max(4, Math.round(W / 24)), bw = W / (n * 2 - 1); for (let i = 0; i < n; i++) { p.draw(rect(i * 2 * bw, yL - 13, bw, 18), wall.base, { w: 1.4 }); } p.draw(rect(-3, yL + 2, W + 6, 7), wall.trim, { w: 1.3 }); return 14; }
  if (kind === 'pediment') { p.draw(rect(-6, yL - 3, W + 12, 11), wall.trim, { w: 1.4 }); const s = poly([[-6, yL - 3], [W / 2, yL - 34], [W + 6, yL - 3]]); p.draw(s, wall.trim, { w: 1.6 }); p.draw(poly([[14, yL - 7], [W / 2, yL - 27], [W - 14, yL - 7]]), wall.base, { w: 1 }); p.draw(ell(W / 2, yL - 14, 4.6), pal.glow, { w: 1 }); let d = ''; for (let x = 0; x < W; x += 9) d += `M${x} ${yL + 1} L${x + 4} ${yL + 1} L${x + 4} ${yL + 6}`; p.thin(path(d), 0.9, ink); return 34; }
  if (kind === 'chimneys') { for (const [x, h] of [[W * 0.2, 30], [W * 0.74, 22]]) { p.draw(rect(x - 8, yL - h, 16, h + 8), mix(wall.base, '#b5583c', 0.55), { w: 1.3 }); p.draw(rect(x - 10, yL - h - 5, 20, 6), wall.trim, { w: 1.2 }); p.draw(rect(x - 5, yL - h - 13, 4, 8), '#c4552d', { w: 0.9 }); p.draw(rect(x + 1.5, yL - h - 11, 4, 6), '#c4552d', { w: 0.9 }); } p.thin(path(`M${W * 0.2 - 3} ${yL - 46} C${W * 0.2 - 12} ${yL - 56} ${W * 0.2 + 8} ${yL - 60} ${W * 0.2 - 2} ${yL - 72}`), 1.6, pal.cloudLine, 0.8, 'smoke'); return 44; }
  if (kind === 'grass') { for (let i = 0; i < W / 3; i++) { const x = r() * W, h = r.range(8, 24); p.thin(path(`M${x} ${yL + 2} Q${x + r.range(-2, 2)} ${yL - h * 0.6} ${x + r.range(-7, 7)} ${yL - h}`), r.range(1.4, 2.6), r.pick(pal.leaf)); } for (let i = 0; i < 4; i++) { const x = W * 0.14 + r() * W * 0.72, y = yL - r.range(12, 22); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; p.fill(ell(x + Math.cos(a) * 2.8, y + Math.sin(a) * 2.8, 1.8), pal.paper); } p.fill(ell(x, y, 1.6), pal.glow); } return 22; }
  void top; void dark;
  return 0;
}

/* ---------- ornament ---------- */

function rule(c: Ctx, y: number, x0: number, x1: number, color: string, mark: 'none' | 'diamond' | 'dots' | 'star' = 'none') {
  const { p } = c; const cx = (x0 + x1) / 2;
  if (mark === 'none') { p.line(path(`M${x0} ${y} L${x1} ${y}`), { w: 1.5, color }); return; }
  p.line(path(`M${x0} ${y} L${cx - 8} ${y} M${cx + 8} ${y} L${x1} ${y}`), { w: 1.4, color });
  if (mark === 'diamond') p.fill(poly([[cx, y - 4.6], [cx + 4.4, y], [cx, y + 4.6], [cx - 4.4, y]]), color);
  if (mark === 'dots') for (const d of [-4.6, 0, 4.6]) p.fill(ell(cx + d, y, 1.5), color);
  if (mark === 'star') { const pts: Pt[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 2.3 : 5.4; pts.push([cx + Math.cos(a) * q, y + Math.sin(a) * q]); } p.fill(poly(pts), color); }
}
const flourish = (c: Ctx, cx: number, y: number, w: number, color: string, flip = 1) => c.p.thin(path(`M${cx} ${y} C${cx - w * 0.16} ${y - 7 * flip} ${cx - w * 0.36} ${y - 6 * flip} ${cx - w * 0.44} ${y} C${cx - w * 0.5} ${y + 6 * flip} ${cx - w * 0.38} ${y + 7 * flip} ${cx - w * 0.38} ${y + 2 * flip} M${cx} ${y} C${cx + w * 0.16} ${y - 7 * flip} ${cx + w * 0.36} ${y - 6 * flip} ${cx + w * 0.44} ${y} C${cx + w * 0.5} ${y + 6 * flip} ${cx + w * 0.38} ${y + 7 * flip} ${cx + w * 0.38} ${y + 2 * flip}`), 1.5, color);

function band(c: Ctx, W: number, D: number, y: number, color: string) {
  const { p, ink } = c;
  const s = one(`M-2 ${y} C${W * 0.3} ${y + 3.4} ${W * 0.7} ${y + 3.4} ${W + 2} ${y} L${W + 2} ${y + 8} C${W * 0.7} ${y + 11.4} ${W * 0.3} ${y + 11.4} -2 ${y + 8}Z`);
  p.draw(poly([[W + 2, y], [W + D, y + 4], [W + D, y + 11], [W + 2, y + 8]]), mix(color, ink, 0.34), { w: 1 });
  p.draw(s, color, { w: 1.2 }); p.thin(path(`M2 ${y + 3.6} C${W * 0.3} ${y + 6.6} ${W * 0.7} ${y + 6.6} ${W - 2} ${y + 3.6}`), 0.9, mix(color, '#ffffff', 0.35));
}

/* ---------- the whole building ---------- */

/** Plot size, worked out before anything is drawn, so the street can be laid out cheaply. */
function plot(spec: BuildingSpec) {
  const seed = spec.id + '|' + spec.title;
  const r = rng(seed + 'plan');
  const words = spec.title.split(/\s+/).length;
  const plan: Plan = spec.plan ?? (spec.title.length > 34 || words > 6 ? 'author' : r.pick(['classic', 'author', 'balcony', 'ornate', 'classic', ...(spec.title.length < 16 ? (['vertical'] as Plan[]) : []), 'shop']));
  const W = spec.w ?? Math.round({ classic: r.range(134, 160), author: r.range(136, 162), vertical: r.range(92, 106), shop: r.range(178, 204), balcony: r.range(146, 170), ornate: r.range(118, 138) }[plan]);
  const H = spec.h ?? Math.round({ classic: r.range(440, 540), author: r.range(470, 560), vertical: r.range(420, 540), shop: r.range(410, 480), balcony: r.range(450, 540), ornate: r.range(460, 560) }[plan]);
  const D = Math.round(r.range(17, 26));
  return { seed, r, plan, W, H, D };
}
export const measureBuilding = (spec: BuildingSpec) => { const { W, H, D } = plot(spec); return { w: W, h: H, d: D }; };

export function drawBuilding(spec: BuildingSpec): Drawn {
  const { wall, pal, state } = spec;
  const { seed, r, plan, W, H, D } = plot(spec);
  const ink = pal.line;
  const p = new Pen({ seed, ink, weight: spec.weight ?? 1.7, texture: spec.texture ?? 1, wobble: spec.wobble ?? 1 });
  const dark = mix(wall.base, ink, 0.34), light = mix(wall.base, pal.paper, 0.26);
  const mc: MotifColors = { a: wall.accent, b: wall.trim, c: pal.glow, paper: pal.paper, ink: isDark(wall.base) ? mix(ink, '#000', 0.2) : ink };
  const c: Ctx = { p, r, wall, pal, dark, light, ink, lit: state === 'reading', mc };
  const type = legible(wall.base, wall.type, pal.paper, ink);
  const type2 = mix(type, wall.base, 0.12);

  const rise = r.range(7, 14);
  const yL = -(H - rise);
  const front = one(`M0 2 L0 ${yL} C${W * 0.22} ${-(H + rise * 0.3)} ${W * 0.78} ${-(H + rise * 0.3)} ${W} ${yL} L${W} 2 C${W * 0.7} 6.5 ${W * 0.3} 6.5 0 2Z`);
  const side = poly([[W, 2], [W, yL], [W + D, yL + 9], [W + D, -3]]);
  const crown: Crown = spec.crown ?? r.pick(['plain', 'plain', 'chimneys', 'gable', 'mansard', 'battlement', 'plain']);
  const early = crown === 'chimneys' || crown === 'dome' || crown === 'turret' || crown === 'grass';
  let extra = early ? crownOn(c, crown, W, D, yL, H) : 0;

  p.fill(side, dark); p.dry(side, mix(dark, ink, 0.4), { n: 9, angle: 89, w: 5, o: 0.4 }); p.stipple(side, { n: 90, dir: 'r', o: 0.5 }); p.line(side, { w: 1.6 });
  p.fill(front, wall.base, { dx: 0.8, dy: 0.6 });
  p.dry(front, light, { n: 26, angle: 90, w: 9, o: 0.24, len: 0.34 }); p.dry(front, dark, { n: 18, angle: 90, w: 8, o: 0.17, len: 0.3 });
  p.stipple(front, { n: 260, dir: 'r', o: 0.32, r: 1.15, power: 3 }); p.stipple(front, { n: 110, dir: 'b', o: 0.28, r: 1.1 }); p.stipple(front, { n: 80, dir: 'l', color: pal.paper, o: 0.24, r: 0.95, power: 2.6 });
  p.thin(path(`M7 ${yL + 4} L7 -2 M${W - 7} ${yL + 4} L${W - 7} -2`), 0.8, dark, 0.65);
  p.line(front, { w: 2.1 });
  if (!early) extra = crownOn(c, crown, W, D, yL, H);

  const m = 13, cx = W / 2;
  const lit = state === 'reading';
  const ribboned = state === 'paused' || (state === 'reading' && r.chance(0.35));
  const rw = Math.min(21, W * 0.145);
  const x0 = m, x1 = W - m, iw = x1 - x0;
  if (ribboned) {
    const rx = W - rw - 7, rl = state === 'paused' ? H * r.range(0.19, 0.25) : H * 0.075, col = legible(wall.base, ...pal.ribbons);
    const s = one(`M${rx} ${yL - 3} C${rx + rw * 0.3} ${yL - 6} ${rx + rw * 0.7} ${yL - 5} ${rx + rw} ${yL - 1} C${rx + rw + 3} ${yL + rl * 0.4} ${rx + rw - 2} ${yL + rl * 0.7} ${rx + rw + 1} ${yL + rl} L${rx + rw * 0.5} ${yL + rl - 9} L${rx - 1} ${yL + rl + 3} C${rx - 3} ${yL + rl * 0.66} ${rx + 2} ${yL + rl * 0.36} ${rx} ${yL - 3}Z`);
    p.fill(s, ink, { dx: 3, dy: 3, o: 0.24 }); p.draw(s, col, { w: 1.5 }); p.dry(s, mix(col, pal.paper, 0.4), { n: 5, angle: 90, w: 3, o: 0.4 }); p.stipple(s, { n: 34, dir: 'r' });
  }
  /** Room for lettering near the roof, minus the ribbon if one is hanging there. */
  const tw = state === 'paused' ? iw - rw + 1 : iw;
  const inside = (): Inside => (state === 'reading' ? 'reader' : state === 'completed' ? r.pick(['plant', 'cat', 'curtains', 'books']) : state === 'paused' ? r.pick(['cat', 'curtains', 'plant']) : 'curtains');
  const wk: WindowKind = spec.window ?? r.pick(['sash', 'arch', 'sash', 'deco', 'tall', 'gothic']);
  const dk: DoorKind = spec.door ?? r.pick(['arch', 'pilaster', 'double', 'studded', 'arch', 'plain']);
  const face: FaceKey = spec.face ?? r.pick(['londrina', 'amarante', 'grover', 'berkshire', 'abril', 'emily', 'griffy', 'barriecito', 'ribeye', 'surfer', 'almendra']);
  const face2: FaceKey = spec.face2 ?? r.pick(['savers', 'sue', 'kelly', 'hand', 'fell', 'almendra']);
  const doorOpts = { number: spec.number, ajar: lit, wreath: state === 'completed', lamps: false, steps: r.int(1, 2) };
  const blooms = state === 'completed';
  const put = (text: string, box: LetterBox, f: FaceKey, o: Partial<Parameters<typeof lettering>[3]> = {}) => { const l = lettering(r, text, box, { face: f, color: type, ...o }); p.raw(l.svg); return l.used; };
  const plaque = (x: number, y: number) => { p.draw(rect(x - 8, y - 6, 16, 12), wall.trim, { w: 1.1 }); p.raw(lettering(r, String(spec.number), { x: x - 7, y: y - 5, w: 14, h: 10 }, { face: 'londrina', color: legible(wall.trim, ink, pal.paper), max: 10, valign: 'middle', jitter: 0 }).svg); };
  const topY = yL + 17;
  const doorH = Math.min(116, H * 0.215);

  if (plan === 'vertical') {
    band(c, W, D, topY - 5, wall.trim);
    const tz = H * 0.5;
    p.raw(`<g transform="translate(${cx} ${topY + 14 + tz / 2}) rotate(90)">`);
    p.raw(lettering(r, spec.title, { x: -tz / 2, y: -W * 0.34, w: tz, h: W * 0.68 }, { face, color: type, max: W * 0.62, lines: spec.title.length > 13 ? 2 : 1, valign: 'middle' }).svg); p.raw('</g>');
    band(c, W, D, topY + 18 + tz, wall.trim);
    const wy = topY + tz + 26;
    const rem = -wy - doorH - 26;
    windowAt(c, wk === 'tall' ? 'sash' : wk, cx, wy + Math.min(64, rem * 0.86) + 6, W * 0.42, Math.min(58, rem * 0.8), { inside: inside(), closed: state === 'unread', box: blooms, bloom: true });
    doorAt(c, dk === 'double' ? 'arch' : dk, cx, W * 0.42, doorH, doorOpts); plaque(W - 17, -doorH * 0.62);
  } else if (plan === 'shop') {
    const fas = -H * 0.335;
    const u = put(spec.title, { x: x0, y: topY + 6, w: tw, h: H * 0.27 }, face, { max: 58, lines: 4 });
    rule(c, u.y + u.h + 10, x0 + 16, x1 - 16, type2, 'diamond');
    put(spec.author, { x: x0 + 14, y: u.y + u.h + 18, w: iw - 28, h: 20 }, face2, { max: 18, lines: 1 });
    const wTop = u.y + u.h + 48, wh = Math.min(74, fas - 26 - wTop);
    if (wh > 26) for (const q of [0.27, 0.73]) windowAt(c, wk === 'tall' ? 'sash' : wk, W * q, wTop + wh, W * 0.22, wh, { inside: q < 0.5 ? inside() : 'curtains', closed: state === 'unread', box: true, bloom: blooms });
    const sw = W * 0.55, sx = x0 + 1, sh = -fas - 40;
    p.draw(rect(-3, fas - 4, W + 6, 15), wall.trim, { w: 1.4 });
    const g = rect(sx, fas + 18, sw, sh); p.draw(rect(sx - 4, fas + 14, sw + 8, sh + 8), wall.door, { w: 1.4 }); pane(c, g);
    let bx = sx + 6; while (bx < sx + sw - 9) { const bw = r.range(6, 11), bh = r.range(sh * 0.34, sh * 0.62); p.draw(rect(bx, fas + 18 + sh - bh, bw, bh), r.pick([...pal.ribbons, ...pal.bloom, pal.paper]), { w: 0.9 }); p.thin(path(`M${bx + 2} ${fas + 18 + sh - bh * 0.76} L${bx + bw - 2} ${fas + 18 + sh - bh * 0.76}`), 0.7, ink); bx += bw + r.range(0, 5); }
    bars(c, `M${sx + sw / 2} ${fas + 18} L${sx + sw / 2} ${fas + 18 + sh} M${sx} ${fas + 18 + sh * 0.27} L${sx + sw} ${fas + 18 + sh * 0.27}`, 1.8); p.line(g, { w: 1.2 });
    doorAt(c, 'plain', W - m - 23, 40, -fas - 30, { ...doorOpts, steps: 1 });
    const n = Math.round(W / 15), aw = (W + 14) / n;
    for (let i = 0; i < n; i++) { const ax = -7 + i * aw; p.draw(one(`M${ax + aw * 0.12 + (n / 2 - i) * 0.9} ${fas + 8} L${ax + aw * 0.88 + (n / 2 - i) * 0.9} ${fas + 8} L${ax + aw} ${fas + 30} C${ax + aw} ${fas + 39} ${ax} ${fas + 39} ${ax} ${fas + 30}Z`), i % 2 ? pal.paper : wall.accent, { w: 1.1 }); }
  } else if (plan === 'author') {
    band(c, W, D, topY - 6, wall.trim);
    const a = put(spec.author, { x: x0, y: topY + 14, w: tw, h: H * 0.13 }, face, { max: 32, lines: 3 });
    rule(c, a.y + a.h + 8, x0 + 4, x1 - 4, type2, r.pick(['none', 'dots', 'star', 'diamond']));
    const t = put(spec.title, { x: x0 + 2, y: a.y + a.h + 18, w: iw - 4, h: H * 0.2 }, face2, { max: 30, lines: 6 });
    rule(c, t.y + t.h + 9, x0 + 14, x1 - 14, type2);
    const from = t.y + t.h + 24, to = -doorH - 38, each = (to - from) / 2;
    if (each > 64) { for (const i of [0, 1]) windowAt(c, i ? wk : wk, cx, from + each * (i + 1) - 14, Math.min(W * 0.36, 54), each - 30, { inside: i === 1 ? inside() : 'curtains', closed: state === 'unread', shutters: i === 1 && W > 140, box: i === 1 && blooms, bloom: true }); }
    else windowAt(c, wk, cx, to - 6, W * 0.42, Math.max(46, to - from - 16), { inside: inside(), closed: state === 'unread', shutters: true, box: blooms, bloom: true });
    doorAt(c, dk, cx, W * 0.31, doorH, { ...doorOpts, lamps: W > 146 }); plaque(W - 20, -doorH - 14);
  } else if (plan === 'balcony') {
    const onLabel = legible(wall.trim, wall.type, wall.door, ink);
    const t = lettering(r, spec.title, { x: x0 + 6, y: topY + 15, w: iw - 12, h: H * 0.23 }, { face, color: onLabel, max: 48, lines: 5 });
    const by = lettering(r, spec.author, { x: x0 + 8, y: t.used.y + t.used.h + 9, w: iw - 16, h: 17 }, { face: face2, color: legible(wall.trim, ink, pal.paper), max: 15, lines: 1 });
    const box = { x: x0, y: topY + 4, w: iw, h: by.used.y + by.used.h + 11 - (topY + 4) };
    const lab = one(`M${x0 - 5} ${box.y - 3} L${x1 + 5} ${box.y - 3} L${x1 + 5} ${box.y + box.h + 3} L${x0 - 5} ${box.y + box.h + 3}Z`);
    p.draw(lab, wall.trim, { w: 1.5 }); p.dry(lab, mix(wall.trim, '#ffffff', 0.4), { n: 7, angle: 3, w: 6, o: 0.3 }); p.stipple(lab, { n: 60, dir: 'b', o: 0.25 }); p.thin(rect(x0 - 1, box.y + 1, iw + 2, box.h - 2), 1, mix(wall.trim, ink, 0.55));
    p.raw(t.svg).raw(by.svg);
    const wTop = box.y + box.h + 32, wB = -doorH - 46, wh = wB - wTop;
    motif(p, spec.motif ?? 'sprig', c.mc, { x: cx, y: box.y + box.h + 17, s: 0.2 });
    windowAt(c, wk === 'round' ? 'arch' : wk, cx, wB, W * 0.36, Math.max(56, wh), { inside: inside(), closed: state === 'unread', shutters: true });
    p.draw(rect(cx - W * 0.4, wB - 1, W * 0.8, 6), wall.trim, { w: 1.3 }); for (const q of [-0.3, 0.3]) p.draw(one(`M${cx + W * q - 5} ${wB + 5} L${cx + W * q + 5} ${wB + 5} L${cx + W * q} ${wB + 16}Z`), wall.trim, { w: 1 });
    let d = `M${cx - W * 0.39} ${wB - 24} L${cx + W * 0.39} ${wB - 24}`; const nb = 11; for (let i = 0; i <= nb; i++) { const bx = cx - W * 0.38 + (W * 0.76 * i) / nb; d += ` M${bx} ${wB - 24} C${bx + 3} ${wB - 16} ${bx - 3} ${wB - 9} ${bx} ${wB}`; } p.thin(path(d), 1.6, ink);
    for (const q of [-0.32, 0.3]) plant(c, cx + W * q, wB - 20, 0.72);
    if (blooms) for (let i = 0; i < 12; i++) p.draw(ell(cx - W * 0.36 + r() * W * 0.72, wB - 22 + r.range(-4, 12), 2.6), r.pick(pal.bloom), { w: 0.6 });
    doorAt(c, dk, cx, W * 0.32, doorH, { ...doorOpts, lamps: true }); plaque(20, -doorH - 12);
  } else if (plan === 'ornate') {
    const panel = (y: number, h: number) => { flourish(c, cx, y + 6, iw * 0.9, type2); flourish(c, cx, y + h - 6, iw * 0.9, type2, -1); p.thin(path(`M${cx - iw * 0.34} ${y + 14} C${cx - iw * 0.2} ${y + h * 0.4} ${cx - iw * 0.2} ${y + h * 0.6} ${cx - iw * 0.34} ${y + h - 14} M${cx + iw * 0.34} ${y + 14} C${cx + iw * 0.2} ${y + h * 0.4} ${cx + iw * 0.2} ${y + h * 0.6} ${cx + iw * 0.34} ${y + h - 14}`), 1.5, type2); motif(p, spec.motif ?? 'rhododendron', c.mc, { x: cx, y: y + h / 2, s: Math.min(iw * 0.46, h * 0.62) / 100 }); };
    if (state !== 'paused') panel(topY + 2, H * 0.145); else motif(p, spec.motif ?? 'rhododendron', c.mc, { x: x0 + tw / 2, y: topY + 2 + H * 0.07, s: 0.66 });
    const u = put(spec.title, { x: x0, y: topY + H * 0.145 + 14, w: tw, h: H * 0.2 }, face, { max: 42, lines: 5 });
    rule(c, u.y + u.h + 9, x0 + 8, x1 - 8, type2, 'star');
    const a = put(spec.author, { x: x0 + 4, y: u.y + u.h + 19, w: iw - 8, h: 30 }, face2, { max: 17, lines: 2 });
    const wTop = a.y + a.h + 24, wB = -doorH - 34;
    windowAt(c, wk === 'sash' ? 'arch' : wk, cx, wB, W * 0.4, Math.max(48, Math.min(96, wB - wTop)), { inside: inside(), closed: state === 'unread', box: blooms, bloom: true });
    doorAt(c, dk, cx, W * 0.38, doorH, { ...doorOpts, lamps: false }); plaque(cx, -doorH - 20);
  } else {
    const u = put(spec.title, { x: x0, y: topY + 8, w: tw, h: H * 0.25 }, face, { max: 50, lines: 5 });
    rule(c, u.y + u.h + 11, x0 + 6, x1 - 6, type2, r.pick(['diamond', 'dots', 'star']));
    const a = put(spec.author, { x: x0 + 6, y: u.y + u.h + 21, w: iw - 12, h: 30 }, face2, { max: 17, lines: 2 });
    let from = a.y + a.h + 14;
    const to = -doorH - 34;
    if (to - from > 150) { motif(p, spec.motif ?? 'stars', c.mc, { x: cx, y: from + 27, s: 0.5 }); from += 62; }
    windowAt(c, wk, cx, to, W * 0.42, Math.max(50, Math.min(104, to - from - 8)), { inside: inside(), closed: state === 'unread', shutters: W > 138, box: true, bloom: blooms });
    doorAt(c, dk, cx, W * 0.32, doorH, { ...doorOpts, lamps: true }); plaque(W - 20, -doorH - 14);
  }

  const props = spec.props ?? (state === 'unread' ? ['parcel'] : r.chance(0.7) ? [r.pick(['topiary', 'pots', 'cat', 'crate', 'milk', 'umbrella', 'sign'] as Prop[])] : []);
  props.forEach((q, i) => prop(c, q, i === 0 ? r.range(13, 20) : i === 1 ? W - r.range(12, 18) : W * 0.5));
  if (state === 'unread' && spec.props && !spec.props.includes('parcel')) prop(c, 'parcel', cx + W * 0.27);
  if (state === 'completed') {
    const sx = plan === 'vertical' || plan === 'ornate' ? W - 17 : 19, sy = -doorH - (plan === 'vertical' ? 20 : 15);
    p.draw(ell(sx, sy, 9.5), pal.glow, { w: 1.2 }); p.thin(ell(sx, sy, 7), 0.7, mix(pal.glow, ink, 0.55));
    const pts: Pt[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 2 : 4.8; pts.push([sx + Math.cos(a) * q, sy + Math.sin(a) * q]); } p.fill(poly(pts), mix(pal.glow, ink, 0.7));
  }
  return { svg: p.toString(), w: W, h: H + rise + extra, d: D, top: -(H + rise + extra) };
}

export const seedNumber = (s: string) => hash(s);
