import { Pen, blob, ell, path, poly, rect, rng, type Pt, type Rand, type Shape } from './pen';
import { alpha, isDark, legible, mix, toRgb } from './color';
import { lettering, type FaceKey } from './lettering';
import { motif, starShape, type MotifColors } from './motifs';
import { HAIR, SKIN, type ArtPalette } from './palette';

export type Piece = { svg: string; w: number; h: number };
const one = (d: string) => path(d)[0];
const colors = (pal: ArtPalette): MotifColors => ({ a: pal.walls[0].accent, b: pal.walls[1 % pal.walls.length].trim, c: pal.glow, paper: pal.paper, ink: pal.line });
const pen = (pal: ArtPalette, seed: string, weight = 1.9, texture = 1) => new Pen({ seed, ink: pal.line, weight, texture });

/* ---------- sky ---------- */

/** Paints the sky on a canvas: a field of loaded-brush strokes that follow the weather. */
export function paintSky(cv: HTMLCanvasElement, pal: ArtPalette, w: number, h: number, seed = 'sky') {
  const c = cv.getContext('2d'); if (!c) return;
  cv.width = Math.round(w); cv.height = Math.round(h);
  const r = rng(seed + pal.skyStyle), st = pal.sky, style = pal.skyStyle;
  const at = (t: number) => { const k = Math.max(0, Math.min(0.9999, t)) * (st.length - 1), i = Math.floor(k); return mix(st[i], st[Math.min(st.length - 1, i + 1)], k - i); };
  const ramp = Array.from({ length: 40 }, (_, i) => at(i / 39));
  const g = c.createLinearGradient(0, 0, 0, h); ramp.forEach((q, i) => g.addColorStop(i / 39, q)); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (style === 'paper') {
    c.strokeStyle = alpha(pal.line, 0.08); c.lineWidth = 1;
    for (let i = 0; i < 60; i++) { const y = r.range(0, h * 0.7), x = r.range(-40, w); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 60, y - 4, x + 140, y + 5, x + r.range(120, 320), y); c.stroke(); }
    return;
  }
  const nw = Math.max(3, Math.round(w / 330));
  const whirls = style === 'starry' ? Array.from({ length: nw }, (_, i) => ({ x: ((i + r.range(0.2, 0.8)) / nw) * w, y: r.range(0.08, 0.6) * h, k: r.chance(0.5) ? 1 : -1, s: r.range(0.09, 0.19) * h + 34 })) : [];
  const f1 = r.range(0, 9), f2 = r.range(0, 9);
  const angle = (x: number, y: number) => {
    let vx = 1, vy = Math.sin(x / 210 + f1) * 0.3 + Math.sin(y / 80 + f2 + x / 700) * 0.2;
    for (const q of whirls) { const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy) + 1, f = Math.exp(-((d / (q.s * 1.5)) ** 2)) * 5; vx += (-dy / d) * f * q.k; vy += (dx / d) * f * q.k; }
    return Math.atan2(vy, vx);
  };
  const lively = style === 'starry', n = Math.round((w * h) / (lively ? 330 : 620));
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = r.range(-30, w + 10), y = r.range(-10, h + 10);
    const tone = ramp[Math.max(0, Math.min(39, Math.round((y / h + r.range(-0.15, 0.15)) * 39)))];
    const lift = r();
    c.strokeStyle = alpha(lift > 0.86 ? mix(tone, pal.paper, lively ? 0.42 : 0.3) : lift < 0.2 ? mix(tone, pal.line, lively ? 0.3 : 0.12) : tone, lively ? r.range(0.4, 0.85) : r.range(0.1, 0.34));
    c.lineWidth = lively ? r.range(1.6, 4.6) : r.range(5, 19);
    c.beginPath(); c.moveTo(x, y);
    const steps = lively ? 5 : 6, len = lively ? r.range(4, 9) : r.range(8, 24);
    for (let k = 0; k < steps; k++) { const a = angle(x, y); x += Math.cos(a) * len; y += Math.sin(a) * len; c.lineTo(x, y); }
    c.stroke();
  }
  if (style === 'starry' || pal.orb === 'moon') {
    const stars = Math.round(w / (lively ? 105 : 170));
    for (let i = 0; i < stars; i++) {
      const x = r.range(0, w), y = r.range(8, h * 0.56), R = r.range(3, lively ? 9 : 5);
      if (lively) for (let k = 3; k > 0; k--) { c.strokeStyle = alpha(k === 1 ? pal.core : pal.orbColor, 0.2 + 0.14 * (3 - k)); c.lineWidth = 2.4; for (let a = 0; a < 6.28; a += 0.62) { const q = R + k * 5.4, j = r.range(-0.2, 0.2); c.beginPath(); c.arc(x, y, q, a + j, a + j + 0.36); c.stroke(); } }
      c.fillStyle = pal.core; c.beginPath(); c.arc(x, y, R * 0.62, 0, 6.3); c.fill();
    }
  }
}

/** Sun or moon, inked, with its face turned a little away. */
export function orb(pal: ArtPalette): Piece {
  const p = pen(pal, 'orb' + pal.orb, 1.8);
  if (pal.orb === 'moon') {
    for (const q of [66, 54]) p.fill(ell(80, 80, q), pal.orbColor, { o: 0.12 });
    const m = one('M92 38 C60 36 38 58 40 84 C42 110 66 124 94 118 C74 110 64 96 65 78 C66 60 76 46 92 38Z');
    p.draw(m, pal.orbColor); p.dry(m, mix(pal.orbColor, pal.paper, 0.5), { n: 9, angle: 80, w: 5, o: 0.5 }); p.stipple(m, { n: 70, dir: 'l', o: 0.35 });
    p.thin(path('M57 74 Q61 71 65 74 M55 95 Q60 99 66 94'), 1.4);
  } else {
    p.fill(ell(80, 80, 62), pal.orbColor, { o: 0.14 }); p.fill(ell(80, 80, 51), pal.orbColor, { o: 0.16 });
    const s = ell(80, 80, 37); p.draw(s, pal.orbColor); p.dry(s, mix(pal.orbColor, pal.core, 0.55), { n: 12, angle: 24, w: 6, o: 0.55 }); p.stipple(s, { n: 90, dir: 'b', o: 0.35 });
  }
  return { svg: p.toString(), w: 160, h: 160 };
}

/** One scalloped cloud, the kind you would cut out of paper. */
export function cloud(pal: ArtPalette, seed: string, w = 260): Piece {
  const r = rng(seed), p = pen(pal, seed, 1.7), h = w * 0.36;
  const bumps = Math.max(4, Math.round(w / 46)), base = h * 0.86;
  let d = `M${w * 0.05} ${base}`; let x = w * 0.05;
  for (let i = 0; i < bumps; i++) { const nx = w * (0.05 + (0.9 * (i + 1)) / bumps), t = (i + 0.5) / bumps, up = Math.sin(t * Math.PI) * h * r.range(0.5, 0.86) + 13, y0 = i === 0 ? base : base - Math.sin((i / bumps) * Math.PI) * h * 0.42, y1 = i === bumps - 1 ? base : base - Math.sin(((i + 1) / bumps) * Math.PI) * h * 0.42; d += ` C${x - 7} ${y0 - up * 0.72} ${nx + 7} ${y1 - up * 0.72} ${nx} ${y1}`; x = nx; }
  d += ` C${w * 0.7} ${base + 6} ${w * 0.3} ${base + 5} ${w * 0.05} ${base}Z`;
  const s = one(d);
  p.fill(s, pal.cloud, { dx: 1, dy: 1 }); p.dry(s, pal.paper, { n: 13, angle: -4, w: 9, o: 0.5 }); p.dry(s, mix(pal.cloud, pal.sky[0], 0.5), { n: 7, angle: 2, w: 6, o: 0.35 });
  p.line(s, { w: 1.5, over: 0.4 });
  for (let i = 0; i < 3; i++) { const cx = w * r.range(0.24, 0.72), cy = base - h * r.range(0.14, 0.42), q = r.range(8, 15); p.thin(path(`M${cx} ${cy} C${cx + 3} ${cy - q} ${cx + q * 1.7} ${cy - q} ${cx + q * 1.9} ${cy - 1}`), 1.1); }
  return { svg: p.toString(), w, h: h + 6 };
}

/* ---------- the far side of town ---------- */
export function skyline(pal: ArtPalette, w: number, h: number, seed = 'far', near = false): string {
  const r = rng(seed), col = near ? pal.far[1] : pal.far[0], ink = mix(col, pal.line, near ? 0.5 : 0.36), p = new Pen({ seed, ink, weight: 1.2, texture: 0.7 });
  const lit = legible(col, pal.core, pal.glow);
  let x = -14;
  while (x < w + 10) {
    const bw = r.range(20, 58), bh = r.range(h * 0.24, h * 0.72), y = h - bh, k = r.int(0, 7);
    const s = rect(x, y, bw, bh + 6); p.fill(s, col); p.line(poly([[x, h], [x, y], [x + bw, y], [x + bw, h]], false));
    if (k === 0) { const t = poly([[x - 2, y], [x + bw / 2, y - bw * 1.35], [x + bw + 2, y]]); p.fill(t, col); p.line(t); }
    else if (k === 1) { const t = ell(x + bw / 2, y, bw * 0.42, bw * 0.46, Math.PI, Math.PI * 2); p.fill(t, col); p.line(t); p.thin(path(`M${x + bw / 2} ${y - bw * 0.46} v-9`), 1.2); }
    else if (k === 2) { const t = one(`M${x} ${y} L${x + bw * 0.24} ${y - 12} L${x + bw * 0.76} ${y - 12} L${x + bw} ${y}Z`); p.fill(t, col); p.line(t); }
    else if (k === 3) { p.fill(rect(x + bw * 0.62, y - 13, 7, 14), col); p.line(poly([[x + bw * 0.62, y], [x + bw * 0.62, y - 13], [x + bw * 0.62 + 7, y - 13], [x + bw * 0.62 + 7, y]], false)); }
    else p.thin(path(`M${x + 3} ${y + 6} L${x + bw - 3} ${y + 6}${bw > 34 ? ` M${x + 3} ${y + 10} L${x + bw - 3} ${y + 10}` : ''}`), 0.9);
    for (let yy = y + 17; yy < h - 14; yy += r.range(14, 22)) for (let xx = x + 7; xx < x + bw - 8; xx += 12) if (r.chance(0.46)) p.fill(rect(xx, yy, 4.6, 7), lit, { o: r.chance(0.5) ? 0.9 : 0.4 });
    x += bw + r.range(-3, 5);
  }
  return p.toString();
}
/** Soft trees and hills between the two rows, so the street feels like it is somewhere. */
export function hills(pal: ArtPalette, w: number, h: number, seed = 'hills'): string {
  const r = rng(seed), a = mix(pal.leaf[1], pal.sky[2], 0.42), p = new Pen({ seed, ink: mix(a, pal.line, 0.5), weight: 1.3 });
  const pts: Pt[] = []; for (let x = -20; x <= w + 20; x += 40) pts.push([x, h * 0.42 + Math.sin(x / 210) * h * 0.18 + r.range(-7, 7)]);
  const s = poly([...pts, [w + 20, h + 10], [-20, h + 10]]); p.fill(s, a); p.dry(s, mix(a, pal.paper, 0.35), { n: Math.round(w / 70), angle: -5, w: 9, o: 0.32, len: 0.06 }); p.line({ edges: [pts], closed: false }, { taper: 0 });
  for (let x = 10; x < w; x += r.range(28, 90)) { const y = h * 0.42 + Math.sin(x / 210) * h * 0.18 + 9, q = r.range(9, 20), t = blob([[x - q, y], [x - q * 0.7, y - q], [x, y - q * 1.5], [x + q * 0.8, y - q * 0.9], [x + q, y]]); p.fill(t, mix(pal.leaf[r.int(0, 2)], pal.sky[1], 0.26)); p.line(t); }
  return p.toString();
}

/** Pavement and road: one tile, laid end to end. */
export function road(pal: ArtPalette, w: number, h: number): string {
  const p = pen(pal, 'road', 1.8), r = rng('road2'), ph = h * 0.34;
  const pav = rect(-4, 0, w + 8, ph), rd = rect(-4, ph + 9, w + 8, h - ph);
  p.fill(pav, pal.pavement); p.dry(pav, mix(pal.pavement, pal.paper, 0.35), { n: 26, angle: 0, w: 6, o: 0.32, len: 0.14 }); p.stipple(pav, { n: 260, dir: 'b', o: 0.3 });
  for (let x = 20; x < w; x += r.range(66, 120)) p.thin(path(`M${x} 3 L${x - 9} ${ph - 1}`), 1.1, mix(pal.pavement, pal.line, 0.45));
  p.thin(path(`M0 ${ph * 0.47} L${w} ${ph * 0.47}`), 1, mix(pal.pavement, pal.line, 0.4));
  p.fill(rd, pal.road); p.dry(rd, mix(pal.road, pal.paper, 0.16), { n: 30, angle: 0.6, w: 7, o: 0.4, len: 0.16 }); p.dry(rd, mix(pal.road, '#000010', 0.4), { n: 22, angle: -0.6, w: 8, o: 0.3, len: 0.18 });
  const kb = rect(-4, ph, w + 8, 9); p.fill(kb, pal.kerb); p.thin(path(`M-4 ${ph} L${w + 4} ${ph} M-4 ${ph + 9} L${w + 4} ${ph + 9}`), 1.6);
  for (let x = 40; x < w; x += 150) p.thin(path(`M${x} ${ph} v9`), 1);
  const my = ph + 9 + (h - ph - 9) * 0.52; for (let x = 22; x < w - 20; x += 100) { const d = one(`M${x} ${my} L${x + 52} ${my - 1} L${x + 50} ${my + 6} L${x - 2} ${my + 7}Z`); p.fill(d, pal.dash, { o: 0.9 }); }
  return p.toString();
}

/* ---------- street furniture; ground is y = 0 ---------- */
export function streetLamp(pal: ArtPalette, seed: string, moon = false): Piece {
  const p = pen(pal, seed), iron = isDark(pal.line) ? pal.line : '#1b2140', soft = mix(iron, pal.paper, 0.25), H = 224, x = 44;
  p.raw(`<g class="glow"><circle cx="${x}" cy="${-H + 20}" r="66" fill="url(#lamp-glow)"/></g>`);
  p.draw(poly([[x - 4, 0], [x + 4, 0], [x + 2.6, -H + 48], [x - 2.6, -H + 48]]), iron, { w: 1.2 }); p.draw(one(`M${x - 13} 0 L${x + 13} 0 L${x + 9} -10 L${x + 5} -14 L${x + 5} -30 L${x - 5} -30 L${x - 5} -14 L${x - 9} -10Z`), iron, { w: 1.2 });
  p.thin(path(`M${x - 2} -34 L${x - 1} ${-H + 60}`), 1.1, soft); for (const y of [-52, -120, -H + 58]) p.draw(ell(x, y, 5.6, 2.7), iron, { w: 1 });
  p.thin(path(`M${x - 17} ${-H + 62} C${x - 20} ${-H + 72} ${x - 6} ${-H + 74} ${x} ${-H + 62} C${x + 6} ${-H + 74} ${x + 20} ${-H + 72} ${x + 17} ${-H + 62}`), 2.2, iron);
  if (moon) {
    /* A small moon in an iron cradle, for those who asked the lamplighter for one. */
    const m = one(`M${x + 6} ${-H + 2} C${x - 14} ${-H + 2} ${x - 21} ${-H + 18} ${x - 17} ${-H + 33} C${x - 12} ${-H + 48} ${x + 6} ${-H + 52} ${x + 18} ${-H + 42} C${x + 4} ${-H + 42} ${x - 4} ${-H + 34} ${x - 3} ${-H + 22} C${x - 2} ${-H + 12} ${x + 1} ${-H + 6} ${x + 6} ${-H + 2}Z`);
    p.fill(ell(x - 1, -H + 26, 27), pal.glow, { o: 0.28 }); p.draw(m, pal.core, { w: 1.6 }); p.dry(m, pal.glow, { n: 6, angle: 74, w: 3.4, o: 0.6 }); p.thin(path(`M${x - 17} ${-H + 40} C${x - 10} ${-H + 58} ${x + 12} ${-H + 58} ${x + 19} ${-H + 41}`), 2, iron); p.fill(starShape(x + 12, -H + 20, 4.6, 5, 0.5), pal.glow);
  } else {
    const g = poly([[x - 9, -H + 46], [x + 9, -H + 46], [x + 14, -H + 8], [x - 14, -H + 8]]); p.fill(g, pal.glow); p.fill(ell(x, -H + 29, 6.5, 11), pal.core); p.line(g, { w: 1.8 }); p.thin(path(`M${x} ${-H + 8} L${x} ${-H + 46}`), 1);
    p.draw(one(`M${x - 18} ${-H + 9} L${x + 18} ${-H + 9} C${x + 12} ${-H - 2} ${x + 6} ${-H - 6} ${x} ${-H - 12} C${x - 6} ${-H - 6} ${x - 12} ${-H - 2} ${x - 18} ${-H + 9}Z`), iron, { w: 1.2 }); p.draw(ell(x, -H - 15, 3), pal.glow, { w: 1.1 });
  }
  return { svg: p.toString(), w: 88, h: H + 40 };
}

export function tree(pal: ArtPalette, seed: string, blossom = false): Piece {
  const p = pen(pal, seed), r = rng(seed), H = r.range(190, 262), W = 156, cx = W / 2, bark = mix('#6b4a37', pal.line, 0.25);
  const t = one(`M${cx - 9} 2 C${cx - 5} ${-H * 0.16} ${cx - 7} ${-H * 0.3} ${cx - 22} ${-H * 0.5} L${cx - 15} ${-H * 0.52} C${cx - 7} ${-H * 0.44} ${cx - 2} ${-H * 0.42} ${cx - 1} ${-H * 0.56} L${cx + 5} ${-H * 0.56} C${cx + 5} ${-H * 0.42} ${cx + 11} ${-H * 0.44} ${cx + 22} ${-H * 0.5} L${cx + 27} ${-H * 0.46} C${cx + 13} ${-H * 0.34} ${cx + 8} ${-H * 0.2} ${cx + 12} 2Z`);
  p.draw(t, bark); p.dry(t, mix(bark, pal.paper, 0.35), { n: 7, angle: 88, w: 3, o: 0.4 }); p.hatch(t, { angle: 80, gap: 4, w: 0.7, o: 0.4, skip: 0.5 });
  const c1 = blossom ? pal.bloom[2 % pal.bloom.length] : pal.leaf[r.int(0, 2)], clumps: [number, number, number][] = [[cx - 36, -H * 0.6, 34], [cx + 36, -H * 0.6, 34], [cx, -H * 0.7, 42], [cx - 23, -H * 0.83, 31], [cx + 24, -H * 0.85, 30], [cx, -H * 0.94, 25]];
  for (const [x, y, q] of clumps) {
    const n = 9, pts: Pt[] = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = q * r.range(0.86, 1.12); return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.88]; });
    const s = blob(pts), col = mix(c1, r.chance(0.5) ? pal.paper : pal.line, r.range(0.02, 0.16)); p.draw(s, col, { w: 1.5 }); p.dry(s, mix(col, pal.paper, 0.4), { n: 7, angle: r.range(-40, 40), w: 6, o: 0.4 }); p.stipple(s, { n: 60, dir: 'b', o: 0.42 });
    for (let i = 0; i < 7; i++) { const a = r.range(0, 6.28), k = q * r.range(0.2, 0.75), lx = x + Math.cos(a) * k, ly = y + Math.sin(a) * k * 0.86; if (blossom && r.chance(0.6)) p.fill(starShape(lx, ly, 4.4, 5, 0.6), pal.paper, { o: 0.92 }); else p.thin(path(`M${lx - 4} ${ly} Q${lx} ${ly - 5} ${lx + 4} ${ly}`), 1.1); }
  }
  p.thin(path(`M${cx - 26} 1 Q${cx - 18} -7 ${cx - 13} 1 M${cx + 15} 1 Q${cx + 20} -8 ${cx + 27} 1`), 1.6, pal.leaf[0]);
  return { svg: p.toString(), w: W, h: H + 34 };
}

export function person(pal: ArtPalette, seed: string): Piece {
  const p = pen(pal, seed, 1.4, 0.8), r = rng(seed), skin = r.pick(SKIN), hair = r.pick(HAIR), coat = r.pick([...pal.ribbons, pal.walls[0].base, pal.walls[2 % pal.walls.length].base]), k = r.int(0, 3), x = 38;
  p.thin(path(`M${x - 5} -30 L${x - 8} -3 M${x + 5} -30 L${x + 8} -3`), 4.4, mix(coat, pal.line, 0.6)); p.draw(ell(x - 10, -2, 6, 3), pal.line, { w: 0.8 }); p.draw(ell(x + 10, -2, 6, 3), pal.line, { w: 0.8 });
  const c = one(`M${x - 11} -72 C${x - 17} -54 ${x - 18} -38 ${x - 19} -24 L${x + 19} -24 C${x + 18} -38 ${x + 17} -54 ${x + 11} -72Z`); p.draw(c, coat); p.dry(c, mix(coat, pal.paper, 0.4), { n: 6, angle: 88, w: 4, o: 0.4 }); p.stipple(c, { n: 44, dir: 'r' });
  p.draw(rect(x - 3, -78, 6, 8), skin, { w: 0.8 }); p.draw(ell(x, -87, 9.4, 10.6), skin, { w: 1.1 });
  if (k === 0) { p.draw(one(`M${x - 11} -84 C${x - 13} -103 ${x + 13} -104 ${x + 11} -82 C${x + 9} -93 ${x - 4} -95 ${x - 11} -84Z`), hair, { w: 1 }); p.draw(ell(x + 2, -103, 5.6), hair, { w: 1 }); }
  else if (k === 1) { p.draw(one(`M${x - 11} -80 C${x - 15} -104 ${x + 15} -104 ${x + 12} -78 L${x + 9} -70 C${x + 11} -90 ${x + 1} -95 ${x - 8} -91Z`), hair, { w: 1 }); }
  else if (k === 2) { p.draw(one(`M${x - 17} -92 L${x + 17} -92 L${x + 11} -96 C${x + 10} -108 ${x - 10} -108 ${x - 11} -96Z`), r.pick(pal.ribbons), { w: 1.1 }); p.draw(one(`M${x - 10} -91 L${x + 10} -91 L${x + 10} -85 C${x + 5} -90 ${x - 5} -90 ${x - 10} -85Z`), hair, { w: 0.8 }); }
  else p.draw(one(`M${x - 12} -74 C${x - 16} -104 ${x + 16} -104 ${x + 12} -74 C${x + 12} -92 ${x + 4} -96 ${x - 4} -95 C${x - 9} -92 ${x - 11} -84 ${x - 12} -74Z`), r.pick(pal.bloom), { w: 1 });
  p.thin(path(`M${x - 5} -87 L${x - 2} -86.5 M${x + 3} -86.5 L${x + 6} -87 M${x - 2} -81 Q${x + 1} -79 ${x + 4} -81.5`), 1.1);
  const bk = r.pick(pal.ribbons); p.thin(path(`M${x - 13} -64 C${x - 20} -54 ${x - 13} -48 ${x - 6} -50 M${x + 13} -64 C${x + 21} -54 ${x + 13} -48 ${x + 7} -50`), 4.2, mix(coat, pal.line, 0.25));
  p.draw(one(`M${x - 12} -58 L${x} -54 L${x + 12} -58 L${x + 12} -44 L${x} -40 L${x - 12} -44Z`), bk, { w: 1.2 }); p.thin(path(`M${x} -54 L${x} -40`), 1);
  return { svg: p.toString(), w: 76, h: 116 };
}

function sign(p: Pen, r: Rand, pal: ArtPalette, text: string, x: number, y: number, w: number, h: number, bg: string, face: FaceKey = 'amarante') {
  const s = rect(x, y, w, h); p.draw(s, bg, { w: 1.6 }); p.stipple(s, { n: 40, dir: 'b', o: 0.25 }); p.thin(rect(x + 3, y + 3, w - 6, h - 6), 0.8, mix(bg, legible(bg, pal.paper, pal.line), 0.55));
  p.raw(lettering(r, text, { x: x + 6, y: y + 3, w: w - 12, h: h - 6 }, { face, color: legible(bg, pal.paper, pal.line), max: h * 0.68, lines: 1, valign: 'middle' }).svg);
}
function books(p: Pen, r: Rand, pal: ArtPalette, x: number, y: number, w: number, n: number, th = 15) {
  for (let i = 0; i < n; i++) {
    const wall = pal.walls[(i * 3 + 2) % pal.walls.length], q = w - i * r.range(4, 9), bx = x + (w - q) / 2 + r.range(-5, 5), by = y - (i + 1) * th;
    p.draw(rect(bx + 5, by + 2, q - 8, th - 4), pal.paper, { w: 1 }); p.thin(path(`M${bx + 8} ${by + 6} L${bx + q - 6} ${by + 6} M${bx + 8} ${by + 9} L${bx + q - 6} ${by + 9}`), 0.6, mix(pal.paper, pal.line, 0.4));
    const c = one(`M${bx + q} ${by} L${bx + 4} ${by} C${bx - 3} ${by} ${bx - 3} ${by + th} ${bx + 4} ${by + th} L${bx + q} ${by + th} L${bx + q} ${by + th - 3} L${bx + 7} ${by + th - 3} C${bx + 3} ${by + th - 3} ${bx + 3} ${by + 3} ${bx + 7} ${by + 3} L${bx + q} ${by + 3}Z`); p.draw(c, wall.base, { w: 1.4 });
    p.fill(rect(bx + 13, by, 4, 3), wall.trim); p.fill(rect(bx + q - 24, by, 4, 3), wall.trim);
  }
}
function door(p: Pen, pal: ArtPalette, x: number, w: number, h: number, col: string, trim: string, lit = true) {
  p.draw(one(`M${x - 5} 0 L${x - 5} ${-h + w / 2} C${x - 5} ${-h - 2} ${x + w * 0.24} ${-h - 7} ${x + w / 2} ${-h - 7} C${x + w * 0.76} ${-h - 7} ${x + w + 5} ${-h - 2} ${x + w + 5} ${-h + w / 2} L${x + w + 5} 0Z`), trim, { w: 1.6 });
  const s = one(`M${x} 0 L${x} ${-h + w / 2} C${x} ${-h + 4} ${x + w * 0.25} ${-h} ${x + w / 2} ${-h} C${x + w * 0.75} ${-h} ${x + w} ${-h + 4} ${x + w} ${-h + w / 2} L${x + w} 0Z`); p.draw(s, col, { w: 1.5 }); p.dry(s, mix(col, pal.paper, 0.35), { n: 5, angle: 88, w: 4, o: 0.4 });
  p.draw(ell(x + w / 2, -h + w * 0.42, w * 0.2), lit ? pal.glow : pal.glass, { w: 1.2 }); p.thin(rect(x + 5, -h * 0.5, w - 10, h * 0.4), 1.1); p.draw(ell(x + w - 7, -h * 0.4, 2), pal.glow, { w: 0.8 });
  p.draw(rect(x - 11, -5, w + 22, 6), pal.kerb, { w: 1.3 });
}

export type Civic = 'observatory' | 'club' | 'garden' | 'pavilion' | 'post' | 'clock' | 'board';

/** The seven places in town that are not books. Each opens a room. */
export function civic(kind: Civic, pal: ArtPalette): Piece {
  const p = pen(pal, kind, 2), r = rng(kind), mc = colors(pal), wl = (i: number) => pal.walls[i % pal.walls.length], stone = mix(pal.pavement, pal.paper, 0.52);
  if (kind === 'observatory') {
    const W = 236, H = 350; books(p, r, pal, 8, 0, W - 16, 4, 20);
    const b = rect(46, -190, W - 92, 111); p.draw(b, stone); p.dry(b, mix(stone, pal.paper, 0.5), { n: 14, angle: 88, w: 8, o: 0.4 }); p.stipple(b, { n: 190, dir: 'r', o: 0.4 }); p.hatch(b, { angle: 0, gap: 16, w: 0.7, o: 0.24, skip: 0.35 });
    p.raw('<g transform="translate(0 -80)">'); door(p, pal, W / 2 - 17, 34, 66, wl(4).base, pal.paper); p.raw('</g>');
    for (const x of [62, W - 84]) { const w = one(`M${x} -122 L${x} -148 C${x} -160 ${x + 22} -160 ${x + 22} -148 L${x + 22} -122Z`); p.draw(w, pal.glow, { w: 1.6 }); p.thin(path(`M${x + 11} -157 L${x + 11} -122 M${x} -139 L${x + 22} -139`), 1.2); }
    p.draw(rect(36, -202, W - 72, 13), pal.paper, { w: 1.7 });
    const dc = wl(6).base, dome = one(`M44 -202 C44 -290 ${W - 44} -290 ${W - 44} -202Z`); p.draw(dome, dc); p.dry(dome, mix(dc, pal.paper, 0.35), { n: 14, angle: 58, w: 9, o: 0.4 }); p.stipple(dome, { n: 190, dir: 'r' });
    p.thin(path(`M78 -204 C80 -234 94 -254 ${W / 2} -268 M${W - 78} -204 C${W - 80} -234 ${W - 94} -254 ${W / 2} -268`), 1.2);
    const slit = one(`M${W / 2 - 6} -204 C${W / 2 - 6} -236 ${W / 2 + 2} -258 ${W / 2 + 13} -266 L${W / 2 + 34} -258 C${W / 2 + 26} -246 ${W / 2 + 22} -230 ${W / 2 + 22} -204Z`); p.draw(slit, mix(dc, pal.line, 0.72), { w: 1.6 }); p.fill(starShape(W / 2 + 10, -226, 4, 5), pal.core); p.fill(starShape(W / 2 + 15, -242, 3, 4), pal.core);
    p.raw(`<g transform="translate(${W / 2 + 18} -232) rotate(-38)">`); p.draw(rect(-10, -9, 62, 18), pal.glow, { w: 1.7 }); p.draw(rect(48, -12, 34, 24), mix(pal.glow, pal.line, 0.22), { w: 1.7 }); p.draw(ell(83, 0, 4.6, 12), pal.glass, { w: 1.4 }); p.thin(path('M4 -9 L4 9 M10 -9 L10 9'), 1.1); p.raw('</g>');
    sign(p, r, pal, 'Observatory', W / 2 - 58, -103 + 26, 116, 21, wl(4).base);
    p.thin(path(`M${W / 2} -268 L${W / 2} -300`), 1.8); p.draw(starShape(W / 2, -306, 11, 5), pal.glow, { w: 1.3 });
    return { svg: p.toString(), w: W, h: H };
  }
  if (kind === 'club') {
    const W = 232, H = 316, bc = wl(2).base, b = rect(30, -168, W - 60, 168); p.draw(b, bc); p.dry(b, mix(bc, pal.paper, 0.3), { n: 16, angle: 88, w: 9, o: 0.3 }); p.stipple(b, { n: 220, dir: 'r' });
    for (const [m, x] of [[-1, 0], [1, 0]] as const) { void x; const cx = W / 2, pg = one(`M${cx} -262 C${cx + m * 40} -250 ${cx + m * 78} -214 ${cx + m * 110} -166 L${cx + m * 92} -156 C${cx + m * 62} -196 ${cx + m * 34} -218 ${cx} -226Z`); p.draw(pg, pal.paper, { w: 1.8 }); for (let i = 1; i < 6; i++) p.thin(path(`M${cx} ${-226 - i * 6} C${cx + m * 36} ${-218 - i * 6} ${cx + m * 66} ${-196 - i * 4} ${cx + m * (93 + i * 3)} ${-157 - i * 1.6}`), 0.8, mix(pal.paper, pal.line, 0.5)); const cv = one(`M${cx} -272 C${cx + m * 44} -262 ${cx + m * 84} -224 ${cx + m * 119} -169 L${cx + m * 110} -163 C${cx + m * 78} -212 ${cx + m * 40} -248 ${cx} -262Z`); p.draw(cv, wl(4).base, { w: 1.8 }); }
    p.draw(rect(W / 2 - 4, -276, 8, 16), pal.glow, { w: 1.4 });
    motif(p, 'fig', mc, { x: W / 2, y: -187, s: 0.42 });
    sign(p, r, pal, 'Bookworm’s Club', 38, -158, W - 76, 27, wl(4).base);
    door(p, pal, W / 2 - 21, 42, 88, wl(8).base, pal.paper);
    for (const x of [42, W - 78]) { const w = ell(x + 18, -66, 19); p.draw(w, pal.glow, { w: 2 }); p.fill(ell(x + 18, -62, 11), pal.core); p.thin(path(`M${x} -66 L${x + 36} -66 M${x + 18} -85 L${x + 18} -47`), 1.4); }
    for (let i = 0; i < 9; i++) { const x = 30 + i * 21.5, y = -126 + Math.sin((i / 8) * Math.PI) * 9; p.draw(poly([[x, y], [x + 17, y + 0.6], [x + 8.5, y + 15]]), [pal.bloom[0], pal.glow, pal.paper, wl(0).base][i % 4], { w: 1 }); }
    return { svg: p.toString(), w: W, h: H };
  }
  if (kind === 'garden') {
    const W = 274, H = 272, gl = mix(pal.sky[2], pal.paper, 0.32), fr = mix(pal.leaf[2], pal.line, 0.2), b = rect(22, -136, W - 44, 126); p.draw(b, gl, { w: 1.8 });
    const roof = one(`M12 -136 C60 -146 78 -204 ${W / 2} -218 C${W - 78} -204 ${W - 60} -146 ${W - 12} -136Z`); p.draw(roof, mix(gl, pal.paper, 0.25), { w: 1.8 });
    for (let i = 0; i < 13; i++) { const x = 38 + i * 16.5, h = r.range(30, 92); p.thin(path(`M${x} -12 C${x + r.range(-9, 9)} ${-h * 0.5} ${x + r.range(-9, 9)} ${-h * 0.8} ${x + r.range(-7, 7)} ${-h}`), 2.6, r.pick(pal.leaf)); for (let k = 0; k < 4; k++) { const y = -h * (0.34 + k * 0.2), m = k % 2 ? 1 : -1; p.draw(one(`M${x} ${y} C${x + m * 7} ${y - 11} ${x + m * 17} ${y - 9} ${x + m * 21} ${y - 3} C${x + m * 14} ${y + 4} ${x + m * 6} ${y + 4} ${x} ${y}Z`), r.pick(pal.leaf), { w: 1 }); } if (r.chance(0.72)) { const fx = x + r.range(-5, 5), col = r.pick(pal.bloom); for (let k = 0; k < 6; k++) p.fill(ell(fx + Math.cos(k * 1.05) * 6, -h - 4 + Math.sin(k * 1.05) * 6, 4.4), col); p.draw(ell(fx, -h - 4, 3), pal.glow, { w: 0.9 }); } }
    const trims: Shape[] = path(`M22 -92 L${W - 22} -92 M66 -136 L66 -10 M110 -136 L110 -10 M${W - 110} -136 L${W - 110} -10 M${W - 66} -136 L${W - 66} -10 M66 -144 C82 -176 100 -196 ${W / 2} -218 M${W - 66} -144 C${W - 82} -176 ${W - 100} -196 ${W / 2} -218 M40 -140 C74 -156 100 -190 ${W / 2} -218 M${W - 40} -140 C${W - 74} -156 ${W - 100} -190 ${W / 2} -218`); p.thin(trims, 5, pal.line); p.thin(trims, 3, pal.paper);
    for (const [x, y] of [[74, -126], [150, -116], [196, -72]]) p.fill(poly([[x, y + 26], [x + 14, y], [x + 21, y], [x + 7, y + 26]]), pal.paper, { o: 0.5 });
    p.draw(rect(14, -14, W - 28, 15), stone, { w: 1.7 }); p.draw(rect(8, -141, W - 16, 8), pal.paper, { w: 1.6 });
    door(p, pal, W / 2 - 20, 40, 82, fr, pal.paper); sign(p, r, pal, 'Idea Garden', W / 2 - 58, -128, 116, 24, fr);
    p.thin(path(`M${W / 2} -218 L${W / 2} -238`), 1.8); motif(p, 'bee', mc, { x: W / 2, y: -249, s: 0.26 });
    return { svg: p.toString(), w: W, h: H };
  }
  if (kind === 'pavilion') {
    const W = 230, H = 326; for (const [i, y] of [0, 10, 20].entries()) p.draw(rect(12 + i * 9, -y - 11, W - 24 - i * 18, 11), mix(stone, pal.paper, 0.2 * i), { w: 1.6 });
    p.fill(rect(44, -176, W - 88, 145), mix(pal.sky[1], pal.line, 0.42), { o: 0.32 });
    p.draw(one(`M${W / 2 - 16} -31 L${W / 2 - 5} -76 L${W / 2 + 5} -76 L${W / 2 + 16} -31Z`), wl(8).base, { w: 1.5 }); p.draw(one(`M${W / 2 - 30} -80 L${W / 2} -72 L${W / 2 + 30} -80 L${W / 2 + 30} -96 L${W / 2} -88 L${W / 2 - 30} -96Z`), pal.paper, { w: 1.5 }); p.thin(path(`M${W / 2} -88 L${W / 2} -72 M${W / 2 - 24} -88 L${W / 2 - 6} -83 M${W / 2 + 6} -83 L${W / 2 + 24} -88`), 1);
    motif(p, 'swallow', mc, { x: W / 2 + 34, y: -138, s: 0.42, r: -14 }); motif(p, 'swallow', mc, { x: W / 2 - 30, y: -122, s: 0.28, sx: -1 });
    for (const x of [38, 82, W - 90, W - 46]) { const c = rect(x, -172, 9, 141); p.draw(c, pal.paper, { w: 1.6 }); p.stipple(c, { n: 26, dir: 'r' }); p.draw(rect(x - 4, -178, 17, 7), pal.paper, { w: 1.3 }); p.draw(rect(x - 4, -37, 17, 7), pal.paper, { w: 1.3 }); }
    p.thin(path(`M47 -52 L82 -52 M47 -40 L82 -40 M${W - 82} -52 L${W - 46} -52 M${W - 82} -40 L${W - 46} -40`), 2.2); for (const x of [55, 64, 73, W - 73, W - 64, W - 55]) p.thin(path(`M${x} -52 L${x} -40`), 1.4);
    const c = wl(3).base, d = one(`M22 -186 C36 -244 74 -262 ${W / 2} -276 C${W - 74} -262 ${W - 36} -244 ${W - 22} -186Z`); p.draw(d, c); p.dry(d, mix(c, pal.paper, 0.42), { n: 12, angle: 62, w: 9, o: 0.4 }); p.stipple(d, { n: 170, dir: 'r' });
    for (const x of [62, 90, W - 90, W - 62]) p.thin(path(`M${x} -186 C${x + (W / 2 - x) * 0.18} -226 ${x + (W / 2 - x) * 0.5} -258 ${W / 2} -276`), 1.2);
    for (let i = 0; i < 9; i++) { const x = 20 + i * 21.2; p.draw(one(`M${x} -188 L${x + 21} -188 C${x + 21} -170 ${x} -170 ${x} -188Z`), i % 2 ? pal.paper : wl(4).base, { w: 1.3 }); }
    p.draw(rect(16, -194, W - 32, 8), pal.paper, { w: 1.6 }); sign(p, r, pal, 'Poetry', W / 2 - 40, -222, 80, 24, wl(4).base);
    p.thin(path(`M${W / 2} -276 L${W / 2} -296`), 1.8); motif(p, 'quill', mc, { x: W / 2 + 4, y: -307, s: 0.34, r: 14 });
    for (const x of [18, W - 34]) { p.draw(one(`M${x} -18 L${x + 18} -18 L${x + 15} 0 L${x + 3} 0Z`), wl(8).base, { w: 1.3 }); for (let k = 0; k < 6; k++) { const a = -2.6 + k * 0.42; p.draw(ell(x + 9 + Math.cos(a) * 11, -23 + Math.sin(a) * 11, 5), k % 2 ? pal.bloom[2 % pal.bloom.length] : pal.leaf[1], { w: 0.9 }); } }
    return { svg: p.toString(), w: W, h: H };
  }
  if (kind === 'post') {
    const W = 88, H = 158, red = pal.ribbons[0], cx = W / 2; p.draw(rect(14, -8, 60, 9), mix(red, pal.line, 0.62), { w: 1.5 });
    const b = one('M18 -8 L18 -116 L70 -116 L70 -8Z'); p.draw(b, red); p.dry(b, mix(red, pal.paper, 0.35), { n: 8, angle: 88, w: 6, o: 0.4 }); p.stipple(b, { n: 130, dir: 'r' });
    p.draw(one('M11 -115 L77 -115 L74 -125 C66 -142 22 -142 14 -125Z'), mix(red, pal.line, 0.12)); p.thin(path('M14 -120 L74 -120'), 1.1, mix(red, pal.paper, 0.5));
    p.draw(one('M27 -103 L61 -103 L61 -95 L27 -95Z'), pal.line, { w: 1.2 }); p.raw('<g transform="rotate(-9 52 -106)">'); p.draw(rect(34, -121, 32, 21), pal.paper, { w: 1.3 }); p.thin(path('M34 -121 L50 -109 L66 -121'), 1.1); p.raw('</g>'); p.fill(rect(27, -103, 34, 4), pal.line);
    const pl = rect(27, -84, 34, 28); p.draw(pl, pal.paper, { w: 1.3 }); p.raw(lettering(r, 'Letters', { x: 29, y: -82, w: 30, h: 12 }, { face: 'fell', color: pal.line, max: 11, lines: 1 }).svg); p.thin(path('M32 -67 L56 -67 M32 -62 L50 -62'), 0.9);
    p.thin(rect(24, -48, 40, 34), 1.2, mix(red, pal.line, 0.55)); p.draw(ell(cx + 13, -31, 2.4), pal.glow, { w: 0.9 });
    p.draw(one('M34 -140 C34 -152 54 -152 54 -140Z'), pal.glow, { w: 1.4 }); motif(p, 'swallow', mc, { x: cx + 5, y: -162, s: 0.24 });
    return { svg: p.toString(), w: W, h: H + 16 };
  }
  if (kind === 'clock') {
    const W = 116, H = 268, cx = W / 2, iron = isDark(pal.line) ? pal.line : '#1b2140'; p.draw(one(`M${cx - 24} 0 L${cx + 24} 0 L${cx + 17} -12 L${cx + 10} -16 L${cx + 8} -58 L${cx - 8} -58 L${cx - 10} -16 L${cx - 17} -12Z`), iron, { w: 1.4 }); p.draw(rect(cx - 4.5, -170, 9, 113), iron, { w: 1.2 }); p.thin(path(`M${cx - 2} -62 L${cx - 2} -164`), 1.1, mix(iron, pal.paper, 0.3));
    p.thin(path(`M${cx - 4} -150 C${cx - 26} -146 ${cx - 28} -166 ${cx - 14} -166 M${cx + 4} -150 C${cx + 26} -146 ${cx + 28} -166 ${cx + 14} -166`), 2.4, iron);
    p.raw(`<g class="glow"><circle cx="${cx}" cy="-210" r="62" fill="url(#lamp-glow)"/></g>`); p.draw(ell(cx, -210, 43), wl(4).base, { w: 2 }); const f = ell(cx, -210, 34); p.draw(f, pal.paper, { w: 1.6 }); p.stipple(f, { n: 60, dir: 'b', o: 0.25 });
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, q = i % 3 ? 29 : 27; p.thin(path(`M${cx + Math.sin(a) * q} ${-210 - Math.cos(a) * q} L${cx + Math.sin(a) * 31.5} ${-210 - Math.cos(a) * 31.5}`), i % 3 ? 1.2 : 2.6); }
    p.draw(one(`M${cx - 20} -251 C${cx - 14} -263 ${cx + 14} -263 ${cx + 20} -251Z`), iron, { w: 1.3 }); p.draw(ell(cx, -264, 4), pal.glow, { w: 1.1 }); sign(p, r, pal, 'Almanac', cx - 41, -114, 82, 22, wl(4).base);
    return { svg: p.toString(), w: W, h: H + 6 };
  }
  const W = 138, H = 158, wood = mix('#8a5a38', pal.line, 0.16); for (const x of [18, W - 26]) p.draw(rect(x, -128, 8, 128), wood, { w: 1.4 });
  const b = rect(8, -124, W - 16, 78); p.draw(b, mix(wood, pal.paper, 0.4)); p.stipple(b, { n: 120, dir: 'b' }); p.draw(one(`M2 -124 L${W / 2} -150 L${W - 2} -124Z`), wl(4).base, { w: 1.7 });
  p.raw('<g transform="rotate(-4 44 -90)">'); p.draw(rect(18, -114, 50, 56), pal.paper, { w: 1.2 }); motif(p, 'key', mc, { x: 43, y: -92, s: 0.32 }); p.thin(path('M26 -72 L60 -72 M26 -66 L52 -66'), 0.9); p.raw('</g>'); p.raw('<g transform="rotate(5 96 -90)">'); p.draw(rect(76, -112, 40, 34), pal.bloom[2 % pal.bloom.length], { w: 1.2 }); p.thin(path('M82 -103 L110 -103 M82 -97 L108 -97 M82 -91 L100 -91'), 0.9); p.raw('</g>'); p.draw(ell(43, -114, 2.8), pal.ribbons[0], { w: 0.9 }); p.draw(ell(96, -112, 2.8), pal.ribbons[1 % pal.ribbons.length], { w: 0.9 });
  p.draw(rect(80, -73, 34, 20), pal.glow, { w: 1.1 });
  return { svg: p.toString(), w: W, h: H };
}

/** Defs shared by everything drawn on the page. */
export const sharedDefs = (pal: ArtPalette) => { const [a, b, c] = toRgb(pal.glow), [d, e, f] = toRgb(pal.core); return `<radialGradient id="lamp-glow"><stop offset="0" stop-color="rgb(${d},${e},${f})" stop-opacity=".8"/><stop offset="1" stop-color="rgb(${a},${b},${c})" stop-opacity="0"/></radialGradient>`; };
