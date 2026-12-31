import { rng, hash } from '../art/pen';
import { contrast, mix } from '../art/color';
import type { ShapeName, Stroke, ToolName } from '../lib/types';

/**
 * Strokes are kept as points with pressure, never as pixels. This file turns them back into
 * graphite, ballpoint, pencil crayon and wax, and knows how to rub them out or pick them up.
 */
export type V = [number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number };
type Hand = { size: number; thin: number; taper: number };
const HANDS: Record<Exclude<ToolName, 'highlighter'>, Hand> = { pencil: { size: 1.28, thin: 0.5, taper: 1.6 }, pen: { size: 1.2, thin: 0.3, taper: 0.7 }, coloured: { size: 1.2, thin: 0.42, taper: 0.8 }, crayon: { size: 1.12, thin: 0.2, taper: 0 } };

/* ---------- paper tooth ---------- */
const N = 168;
let tooth: Float32Array | undefined;
/** A small repeating map of how rough the paper is, so dry tools catch on some spots and skip others. */
function toothMap(): Float32Array {
  if (tooth) return tooth; const r = rng('tooth'), t = new Float32Array(N * N);
  const layer = (cells: number, amp: number) => { const g = Array.from({ length: cells * cells }, () => r()); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = (x / N) * cells, fy = (y / N) * cells, ix = Math.floor(fx), iy = Math.floor(fy), sx = fx - ix, sy = fy - iy, u = sx * sx * (3 - 2 * sx), v = sy * sy * (3 - 2 * sy), a = (i: number, j: number) => g[(j % cells) * cells + (i % cells)]; t[y * N + x] += amp * ((a(ix, iy) * (1 - u) + a(ix + 1, iy) * u) * (1 - v) + (a(ix, iy + 1) * (1 - u) + a(ix + 1, iy + 1) * u) * v); } };
  layer(84, 0.46); layer(42, 0.34); layer(12, 0.2); return (tooth = t);
}
const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GRAIN: Record<string, (t: number, n: number) => number> = { pencil: (t, n) => 0.58 + 0.4 * step(0.22, 0.56, t) * (0.7 + 0.3 * n), coloured: (t, n) => 0.12 + 0.86 * step(0.3, 0.58, t) * (0.8 + 0.2 * n), crayon: (t, n) => step(0.36, 0.5, t) * (0.86 + 0.14 * n) };
const patterns = new Map<string, CanvasPattern>();
function grain(ctx: CanvasRenderingContext2D, tool: string, color: string): CanvasPattern | string {
  const key = tool + color, hit = patterns.get(key); if (hit) return hit; if (typeof document === 'undefined') return color;
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, im = g.createImageData(N, N), t = toothMap(), f = GRAIN[tool], r = rng('n' + tool), n = parseInt(color.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  for (let i = 0; i < N * N; i++) { im.data[i * 4] = n >> 16; im.data[i * 4 + 1] = (n >> 8) & 255; im.data[i * 4 + 2] = n & 255; im.data[i * 4 + 3] = Math.round(255 * Math.min(1, f(t[i], r()))); }
  g.putImageData(im, 0, 0); const p = ctx.createPattern(c, 'repeat'); if (!p) return color; patterns.set(key, p); if (patterns.size > 60) patterns.delete(patterns.keys().next().value!); return p;
}

/* ---------- outlines ---------- */
const triples = (p: number[]): number[][] => { const o: number[][] = []; for (let i = 0; i < p.length; i += 3) o.push([p[i], p[i + 1], p[i + 2]]); return o; };
/** A line of changing thickness, as simple shapes that all wind the same way, so ink never has a hole in it where a letter doubles back. */
export type Ribbon = { polys: V[][]; dots: [number, number, number][] };
function ribbon(pts: number[][], tool: ToolName, w: number): Ribbon {
  const h = HANDS[tool === 'highlighter' ? 'crayon' : tool], R = (w * h.size) / 2, out: Ribbon = { polys: [], dots: [] }, P: number[][] = [];
  for (const p of pts) { const l = P[P.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.04) P.push([p[0], p[1], p[2] || 0.5]); }
  if (P.length < 2) { if (P.length) out.dots.push([P[0][0], P[0][1], R * 1.2]); return out; }
  const n = P.length, d: number[] = [], u: V[] = []; let len = 0; for (let i = 0; i < n - 1; i++) { const x = P[i + 1][0] - P[i][0], y = P[i + 1][1] - P[i][1], l = Math.hypot(x, y); d.push(l); u.push([x / l, y / l]); len += l; }
  /* The direction of travel through each point; a sharp corner keeps two of them. */
  const T: [V, V][] = P.map((_, i) => { if (!i) return [u[0], u[0]]; if (i === n - 1) return [u[n - 2], u[n - 2]]; const a = u[i - 1], b = u[i]; if (a[0] * b[0] + a[1] * b[1] < 0.2) return [a, b]; const x = a[0] * d[i] + b[0] * d[i - 1], y = a[1] * d[i] + b[1] * d[i - 1], l = Math.hypot(x, y) || 1; return [[x / l, y / l], [x / l, y / l]]; });
  const Q: number[][] = [], tap = Math.min(h.taper * w, len * 0.2), rad = (p: number, s: number) => R * (1 + h.thin * (p - 0.5) * 2) * (tap > 0.01 ? Math.min(1, 0.45 + (0.55 * s) / tap, 0.45 + (0.55 * (len - s)) / tap) : 1); let run = 0; Q.push([P[0][0], P[0][1], rad(P[0][2], 0)]);
  for (let i = 0; i < n - 1; i++) {
    const a = P[i], b = P[i + 1], l = d[i], ta = T[i][1], tb = T[i + 1][0], bend = ta[0] * tb[0] + ta[1] * tb[1], steps = Math.max(bend > 0.9985 ? 1 : 2, Math.min(14, Math.ceil(l / (bend > 0.9985 ? 9 : 1.5))));
    for (let k = 1; k <= steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2; Q.push([h0 * a[0] + h1 * ta[0] * l + h2 * b[0] + h3 * tb[0] * l, h0 * a[1] + h1 * ta[1] * l + h2 * b[1] + h3 * tb[1] * l, rad(a[2] + (b[2] - a[2]) * t, run + l * t)]); } run += l;
  }
  const seg: [number, number, number][] = []; for (let i = 0; i < Q.length - 1; i++) { const x = Q[i + 1][0] - Q[i][0], y = Q[i + 1][1] - Q[i][1], l = Math.hypot(x, y) || 1e-6; seg.push([x / l, y / l, l]); }
  let L: V[] = [], Z: V[] = []; const add = (q: number[], x: number, y: number) => { L.push([q[0] - y * q[2], q[1] + x * q[2]]); Z.push([q[0] + y * q[2], q[1] - x * q[2]]); }, end = () => { if (L.length > 1) out.polys.push([...L, ...Z.reverse()]); L = []; Z = []; };
  add(Q[0], seg[0][0], seg[0][1]); out.dots.push([Q[0][0], Q[0][1], Q[0][2]]);
  for (let i = 1; i < Q.length - 1; i++) { const a = seg[i - 1], b = seg[i], c = a[0] * b[0] + a[1] * b[1], s = Math.abs(a[0] * b[1] - a[1] * b[0]); if (c < 0.6 || s * Q[i][2] > Math.min(a[2], b[2]) * 0.9) { add(Q[i], a[0], a[1]); end(); out.dots.push([Q[i][0], Q[i][1], Q[i][2]]); add(Q[i], b[0], b[1]); } else { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; add(Q[i], x / l, y / l); } }
  const e = Q[Q.length - 1], z = seg[seg.length - 1]; add(e, z[0], z[1]); end(); out.dots.push([e[0], e[1], e[2]]); return out;
}
function toPath(r: Ribbon, into: Path2D): Path2D { for (const p of r.polys) { into.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) into.lineTo(p[i][0], p[i][1]); into.closePath(); } for (const [x, y, q] of r.dots) { into.moveTo(x + q, y); into.arc(x, y, q, 0, Math.PI * 2, true); into.closePath(); } return into; }
/** Takes the tremble out of raw points without moving either end. */
export function steady(p: number[]): number[] { if (p.length < 12) return p; const o = [...p]; for (let i = 3; i < p.length - 3; i++) o[i] = (p[i - 3] + 2 * p[i] + p[i + 3]) / 4; return o; }

/** A ruler would be perfect; a hand is not. The same shape always wobbles the same way. */
export function shapeLines(s: Stroke): V[][] {
  const p = s.pts, a: V = [p[0], p[1]], b: V = [p[p.length - 3], p[p.length - 2]], r = rng(String(hash(p.slice(0, 2).join() + p.slice(-3).join() + s.shape))), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, wob = Math.min(2.2, 0.5 + L * 0.006);
  const run = (u: V, v: V, over = 0): V[] => { const d = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, n = Math.max(4, Math.min(26, Math.round(d / 14))), ux = (v[0] - u[0]) / d, uy = (v[1] - u[1]) / d, bow = r.range(-1, 1) * Math.min(3, d * 0.012), out: V[] = []; for (let i = 0; i <= n; i++) { const t = i / n, q = -over + t * (d + over * 2), k = Math.sin(t * Math.PI) * bow + r.range(-0.24, 0.24) * wob; out.push([u[0] + ux * q - uy * k, u[1] + uy * q + ux * k]); } return out; };
  switch (s.shape) {
    case 'arrow': { const an = Math.atan2(b[1] - a[1], b[0] - a[0]), h = Math.max(7, Math.min(20, L * 0.22)) + s.w; const wing = (d: number): V => [b[0] - Math.cos(an + d) * h, b[1] - Math.sin(an + d) * h]; return [run(a, b), [...run(wing(0.48), b), ...run(b, wing(-0.52)).slice(1)]]; }
    case 'rect': return [run(a, [b[0], a[1]], 1.6), run([b[0], a[1]], b, 1.4), run(b, [a[0], b[1]], 1.6), run([a[0], b[1]], a, 1.4)];
    case 'circle': { const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2, from = -2.2 + r.range(-0.2, 0.2), n = 40, out: V[] = []; for (let i = 0; i <= n; i++) { const t = i / n, g = from + t * (Math.PI * 2 + 0.5), k = 1 + (t - 0.5) * 0.045 + Math.sin(g * 2 + 1) * 0.012; out.push([cx + Math.cos(g) * rx * k, cy + Math.sin(g) * ry * k]); } return [out]; }
    case 'bracket': { const tall = Math.abs(b[1] - a[1]) >= Math.abs(b[0] - a[0]), m = Math.max(5, Math.min(13, L * 0.09)); if (tall) { const x = a[0], y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), d = b[0] < a[0] - 4 ? 1 : -1; return [[...run([x - d * m, y0], [x, y0 + 1]), ...run([x, y0 + 1], [x, y1 - 1]).slice(1), ...run([x, y1 - 1], [x - d * m, y1]).slice(1)]]; } const y = a[1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]); return [[...run([x0, y + m], [x0 + 1, y]), ...run([x0 + 1, y], [x1 - 1, y]).slice(1), ...run([x1 - 1, y], [x1, y + m]).slice(1)]]; }
    default: return [run(a, b)];
  }
}
const paths = new WeakMap<Stroke, Path2D>();
function outline(s: Stroke, live: boolean): Path2D {
  const hit = !live && paths.get(s); if (hit) return hit; const out = new Path2D();
  if (s.shape) for (const l of shapeLines(s)) toPath(ribbon(l.map(([x, y], i) => [x, y, 0.5 + 0.12 * Math.sin(i * 0.9)]), s.tool, s.w), out); else toPath(ribbon(triples(live ? steady(s.pts) : s.pts), s.tool, s.w), out);
  if (!live) paths.set(s, out); return out;
}
/** Dark ink on dark paper turns pale so it can still be read. The saved colour never changes. */
export const inkOn = (color: string, paper: string) => (contrast(color, paper) < 2.1 ? mix(color, contrast('#ffffff', paper) > contrast('#000000', paper) ? '#f4ecd8' : '#1b1b2a', 0.68) : color);

export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, paper = '#ffffff', live = false) {
  const color = s.tool === 'highlighter' ? s.color : inkOn(s.color, paper); ctx.save(); ctx.globalAlpha *= s.o;
  if (s.tool === 'highlighter') {
    ctx.strokeStyle = color; ctx.lineWidth = s.w; ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.beginPath(); const p = s.shape ? shapeLines(s)[0].flatMap(([x, y]) => [x, y, 0.5]) : s.pts; ctx.moveTo(p[0], p[1]);
    if (p.length === 3) ctx.lineTo(p[0] + s.w * 0.6, p[1]); for (let i = 3; i < p.length; i += 3) { const n = i + 3 < p.length; ctx.quadraticCurveTo(p[i], p[i + 1], n ? (p[i] + p[i + 3]) / 2 : p[i], n ? (p[i + 1] + p[i + 4]) / 2 : p[i + 1]); } ctx.stroke();
  } else { const path = outline(s, live); ctx.fillStyle = s.tool === 'pen' ? color : grain(ctx, s.tool, color); ctx.fill(path); if (s.tool === 'pencil') { ctx.globalAlpha *= 0.42; ctx.fillStyle = color; ctx.fill(path); } }
  ctx.restore();
}

/* ---------- geometry ---------- */
export const boxOf = (strokes: Stroke[]): Box => { const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const s of strokes) for (let i = 0; i < s.pts.length; i += 3) { b.x0 = Math.min(b.x0, s.pts[i]); b.x1 = Math.max(b.x1, s.pts[i]); b.y0 = Math.min(b.y0, s.pts[i + 1]); b.y1 = Math.max(b.y1, s.pts[i + 1]); } return b; };
export const shift = (s: Stroke, dx: number, dy: number, k = 1): Stroke => ({ ...s, w: round(s.w * k), pts: s.pts.map((v, i) => (i % 3 === 0 ? round((v + dx) * k) : i % 3 === 1 ? round((v + dy) * k) : v)) });
export const round = (n: number) => Math.round(n * 100) / 100;
const seg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
const skeleton = (s: Stroke): number[] => (s.shape ? shapeLines(s).flatMap((l) => l.flatMap(([x, y]) => [x, y, 0.5])) : s.pts);
export function near(s: Stroke, x: number, y: number, r: number): boolean { const p = skeleton(s), R = r + s.w / 2; if (p.length === 3) return Math.hypot(p[0] - x, p[1] - y) < R; for (let i = 3; i < p.length; i += 3) if (seg(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) < R) return true; return false; }
/** Rubs out only what the eraser touches. Undefined means it touched nothing. */
export function rub(s: Stroke, x: number, y: number, r: number): Stroke[] | undefined {
  if (!near(s, x, y, r)) return undefined; if (s.shape) return [];
  const fine: number[] = [], p = s.pts, gap = Math.max(1, r * 0.4); for (let i = 0; i < p.length; i += 3) { if (i) { const d = Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]), n = Math.floor(d / gap); for (let k = 1; k <= n; k++) { const t = k / (n + 1); fine.push(p[i - 3] + (p[i] - p[i - 3]) * t, p[i - 2] + (p[i + 1] - p[i - 2]) * t, p[i - 1] + (p[i + 2] - p[i - 1]) * t); } } fine.push(p[i], p[i + 1], p[i + 2]); }
  const out: Stroke[] = []; let run: number[] = []; const end = () => { if (run.length >= 6) out.push({ ...s, pts: run.map(round) }); run = []; };
  for (let i = 0; i < fine.length; i += 3) { if (Math.hypot(fine[i] - x, fine[i + 1] - y) < r + s.w / 2) end(); else run.push(fine[i], fine[i + 1], fine[i + 2]); } end(); return out;
}
export function inside(poly: V[], x: number, y: number): boolean { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
export const caught = (s: Stroke, poly: V[]) => { const p = skeleton(s); let n = 0; for (let i = 0; i < p.length; i += 3) if (inside(poly, p[i], p[i + 1])) n++; return n / (p.length / 3) > 0.55; };
/** Drops points that say nothing new, so an afternoon of notes stays small. */
export function thin(p: number[], tol = 0.35): number[] {
  if (p.length <= 9) return p.map(round); const keep = new Uint8Array(p.length / 3); keep[0] = keep[keep.length - 1] = 1; const stack: [number, number][] = [[0, keep.length - 1]];
  while (stack.length) { const [a, b] = stack.pop()!; let far = 0, at = -1; for (let i = a + 1; i < b; i++) { const d = seg(p[i * 3], p[i * 3 + 1], p[a * 3], p[a * 3 + 1], p[b * 3], p[b * 3 + 1]) + Math.abs(p[i * 3 + 2] - (p[a * 3 + 2] + p[b * 3 + 2]) / 2) * 0.5; if (d > far) { far = d; at = i; } } if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); } }
  const out: number[] = []; for (let i = 0, last = 0; i < keep.length; i++) if (keep[i] || i - last > 7) { out.push(round(p[i * 3]), round(p[i * 3 + 1]), round(p[i * 3 + 2])); last = i; } return out;
}
export const SHAPES: { v: ShapeName; t: string }[] = [{ v: 'line', t: 'Straight line' }, { v: 'arrow', t: 'Arrow' }, { v: 'circle', t: 'Circle' }, { v: 'rect', t: 'Box' }, { v: 'bracket', t: 'Bracket' }, { v: 'underline', t: 'Underline' }];
