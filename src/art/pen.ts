/**
 * The pen. Every drawing in Marginalia goes through here.
 *
 * Shapes are written as ordinary geometry, then pushed through a slow noise field
 * so nothing comes out ruler-straight. Fills get dry-brush and stipple; outlines are
 * drawn as filled ribbons whose width swells and thins the way a nib does.
 */

export type Pt = readonly [number, number];
/** A run of points per smooth edge. Corners fall between edges, so they stay crisp. */
export type Shape = { edges: Pt[][]; closed: boolean };

const n1 = (v: number) => Math.round(v * 10) / 10;

export function hash(s: string | number): number {
  const str = String(s);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type Rand = {
  (): number;
  range(a: number, b: number): number;
  int(a: number, b: number): number;
  pick<T>(list: readonly T[]): T;
  chance(p: number): boolean;
};

export function rng(seed: string | number): Rand {
  let a = hash(seed) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = next as Rand;
  r.range = (lo, hi) => lo + (hi - lo) * next();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * next());
  r.pick = (list) => list[Math.floor(next() * list.length)];
  r.chance = (p) => next() < p;
  return r;
}

function noise2(seed: number) {
  const r = rng(seed);
  const g: number[] = [];
  for (let i = 0; i < 512; i++) g.push(r() * 2 - 1);
  const at = (x: number, y: number) => g[(x * 57 + y * 113 + 100000) & 511];
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
}

/* ---------- geometry ---------- */

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function subdivide(a: Pt, b: Pt, step = 7): Pt[] {
  const len = dist(a, b);
  const n = Math.max(1, Math.round(len / Math.max(step, Math.min(17, len / 20))));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  return out;
}

export function poly(points: Pt[], closed = true): Shape {
  const edges: Pt[][] = [];
  const n = points.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) edges.push(subdivide(points[i], points[(i + 1) % n]));
  return { edges, closed };
}

export const line = (x1: number, y1: number, x2: number, y2: number): Shape =>
  poly([[x1, y1], [x2, y2]], false);

export const rect = (x: number, y: number, w: number, h: number): Shape =>
  poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

export function ell(cx: number, cy: number, rx: number, ry = rx, a0 = 0, a1 = Math.PI * 2): Shape {
  const full = Math.abs(a1 - a0) >= Math.PI * 2 - 0.001;
  const n = Math.max(8, Math.round(((Math.abs(a1 - a0) * (rx + ry)) / 2) / 4.5));
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { edges: [pts], closed: full };
}

/** Closed shape through points, no corners: petals, clouds, bodies. */
export function blob(points: Pt[], closed = true): Shape {
  const n = points.length;
  const out: Pt[] = [];
  const at = (i: number): Pt => (closed ? points[(i + n * 4) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const steps = Math.max(2, Math.round(dist(p1, p2) / 4));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (closed) out.push(out[0]);
  else out.push(points[n - 1]);
  return { edges: [out], closed };
}

const cubic = (p0: Pt, p1: Pt, p2: Pt, p3: Pt): Pt[] => {
  const len = dist(p0, p1) + dist(p1, p2) + dist(p2, p3);
  const n = Math.max(3, Math.round(len / 4));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
};

export type Xf = { x?: number; y?: number; s?: number; sx?: number; sy?: number; r?: number };

function applyXf(p: Pt, t?: Xf): Pt {
  if (!t) return p;
  const s = t.s ?? 1;
  const x = p[0] * s * (t.sx ?? 1);
  const y = p[1] * s * (t.sy ?? 1);
  const a = ((t.r ?? 0) * Math.PI) / 180;
  const c = Math.cos(a), d = Math.sin(a);
  return [x * c - y * d + (t.x ?? 0), x * d + y * c + (t.y ?? 0)];
}

export function move(shape: Shape, t: Xf): Shape {
  return { closed: shape.closed, edges: shape.edges.map((e) => e.map((p) => applyXf(p, t))) };
}

/** Reads SVG path data (M L H V C S Q T Z, absolute and relative) into shapes. */
export function path(d: string, t?: Xf): Shape[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const shapes: Shape[] = [];
  let i = 0;
  let cmd = '';
  let cur: Pt = [0, 0];
  let start: Pt = [0, 0];
  let ctrl: Pt | null = null;
  let edges: Pt[][] = [];
  const num = () => parseFloat(tokens[i++]);
  const flush = (closed: boolean) => {
    if (edges.length) shapes.push({ edges: mergeSmooth(edges).map((e) => e.map((p) => applyXf(p, t))), closed });
    edges = [];
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const o: Pt = rel ? cur : [0, 0];
    switch (cmd.toUpperCase()) {
      case 'M':
        flush(false);
        cur = [num() + o[0], num() + o[1]];
        start = cur;
        cmd = rel ? 'l' : 'L';
        ctrl = null;
        break;
      case 'L': { const p: Pt = [num() + o[0], num() + o[1]]; edges.push(subdivide(cur, p, 5)); cur = p; ctrl = null; break; }
      case 'H': { const p: Pt = [num() + o[0], cur[1]]; edges.push(subdivide(cur, p, 5)); cur = p; ctrl = null; break; }
      case 'V': { const p: Pt = [cur[0], num() + o[1]]; edges.push(subdivide(cur, p, 5)); cur = p; ctrl = null; break; }
      case 'C': {
        const a: Pt = [num() + o[0], num() + o[1]], b: Pt = [num() + o[0], num() + o[1]], p: Pt = [num() + o[0], num() + o[1]];
        edges.push(cubic(cur, a, b, p)); cur = p; ctrl = b; break;
      }
      case 'S': {
        const a: Pt = ctrl ? [2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]] : cur;
        const b: Pt = [num() + o[0], num() + o[1]], p: Pt = [num() + o[0], num() + o[1]];
        edges.push(cubic(cur, a, b, p)); cur = p; ctrl = b; break;
      }
      case 'Q': {
        const q: Pt = [num() + o[0], num() + o[1]], p: Pt = [num() + o[0], num() + o[1]];
        edges.push(cubic(cur, [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])], [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], p));
        cur = p; ctrl = q; break;
      }
      case 'T': {
        const q: Pt = ctrl ? [2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]] : cur;
        const p: Pt = [num() + o[0], num() + o[1]];
        edges.push(cubic(cur, [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])], [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], p));
        cur = p; ctrl = q; break;
      }
      case 'Z':
        if (dist(cur, start) > 0.5) edges.push(subdivide(cur, start, 5));
        cur = start;
        flush(true);
        ctrl = null;
        break;
      default:
        i++;
    }
  }
  flush(false);
  return shapes;
}

function mergeSmooth(edges: Pt[][]): Pt[][] {
  const out: Pt[][] = [];
  for (const e of edges) {
    const prev = out[out.length - 1];
    if (prev && prev.length > 1 && e.length > 1) {
      const a = prev[prev.length - 2], b = prev[prev.length - 1], c = e[1];
      const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])), Math.cos(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]))));
      if (turn < 0.5) { prev.push(...e.slice(1)); continue; }
    }
    out.push([...e]);
  }
  return out;
}

export const flat = (s: Shape): Pt[] => s.edges.flat();

export function bounds(s: Shape) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of flat(s)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Where a line (given in rotated space) crosses the outline, as sorted pairs. */
function crossings(pts: Pt[], y: number): number[] {
  const xs: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
  }
  return xs.sort((m, n) => m - n);
}

/* ---------- the pen itself ---------- */

export type PenOptions = {
  seed: string | number;
  /** 0 is a ruler, 1 is a steady hand, 2 is a tram journey. */
  wobble?: number;
  ink?: string;
  weight?: number;
  /** 0..1: how much dry-brush and stipple to lay down. */
  texture?: number;
};

type Style = { fill?: string; stroke?: string; sw?: number; o?: number; cap?: string; cls?: string };

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export class Pen {
  readonly r: Rand;
  readonly ink: string;
  readonly weight: number;
  readonly texture: number;
  private readonly wob: number;
  private readonly nx: (x: number, y: number) => number;
  private readonly ny: (x: number, y: number) => number;
  private readonly nw: (x: number, y: number) => number;
  private parts: string[] = [];
  private pending: { key: string; attrs: string; d: string[] } | null = null;

  constructor(o: PenOptions) {
    const h = hash(o.seed);
    this.r = rng(h);
    this.ink = o.ink ?? 'var(--line)';
    this.weight = o.weight ?? 1.5;
    this.wob = o.wobble ?? 1;
    this.texture = o.texture ?? 1;
    this.nx = noise2(h ^ 0x9e37);
    this.ny = noise2(h ^ 0x51ab);
    this.nw = noise2(h ^ 0x1234);
  }

  /** The slow drift applied to everything, so fills and outlines still agree. */
  warp = (p: Pt): Pt => {
    const [x, y] = p;
    const a = this.wob;
    return [
      x + a * (this.nx(x / 74, y / 74) * 1.7 + this.nx(x / 13 + 9, y / 13) * 0.55),
      y + a * (this.ny(x / 74, y / 74) * 1.7 + this.ny(x / 13 + 9, y / 13) * 0.55),
    ];
  };

  private emit(d: string, st: Style) {
    if (!d) return;
    const attrs =
      (st.fill ? ` fill="${st.fill}"` : ' fill="none"') +
      (st.stroke ? ` stroke="${st.stroke}" stroke-width="${st.sw ?? 1}" stroke-linecap="${st.cap ?? 'round'}" stroke-linejoin="round"` : '') +
      (st.o !== undefined && st.o < 1 ? ` opacity="${st.o}"` : '') +
      (st.cls ? ` class="${st.cls}"` : '');
    if (this.pending && this.pending.key === attrs && (st.o === undefined || st.o === 1)) {
      this.pending.d.push(d);
      return;
    }
    this.flush();
    this.pending = { key: attrs, attrs, d: [d] };
  }

  private flush() {
    if (this.pending) this.parts.push(`<path${this.pending.attrs} d="${this.pending.d.join('')}"/>`);
    this.pending = null;
  }

  raw(svg: string) { this.flush(); this.parts.push(svg); return this; }
  open(attrs = '') { return this.raw(`<g${attrs ? ' ' + attrs : ''}>`); }
  close() { return this.raw('</g>'); }
  toString() { this.flush(); return this.parts.join(''); }

  private toD(shape: Shape, dx = 0, dy = 0): string {
    let out = '';
    shape.edges.forEach((edge, i) => {
      const p = edge.map((q) => { const w = this.warp(q); return [w[0] + dx, w[1] + dy] as Pt; });
      out += i === 0 ? `M${n1(p[0][0])} ${n1(p[0][1])}` : `L${n1(p[0][0])} ${n1(p[0][1])}`;
      if (p.length === 2) { out += `L${n1(p[1][0])} ${n1(p[1][1])}`; return; }
      for (let k = 1; k < p.length - 1; k++) {
        const last = k === p.length - 2;
        const mx = last ? p[k + 1][0] : (p[k][0] + p[k + 1][0]) / 2;
        const my = last ? p[k + 1][1] : (p[k][1] + p[k + 1][1]) / 2;
        out += `Q${n1(p[k][0])} ${n1(p[k][1])} ${n1(mx)} ${n1(my)}`;
      }
    });
    return out + (shape.closed ? 'Z' : '');
  }

  fill(shape: Shape | Shape[], color: string, o: { dx?: number; dy?: number; o?: number; cls?: string } = {}) {
    for (const s of Array.isArray(shape) ? shape : [shape]) this.emit(this.toD(s, o.dx, o.dy), { fill: color, o: o.o, cls: o.cls });
    return this;
  }

  /** A plain warped stroke. For small detail where a swelling nib would only add noise. */
  thin(shape: Shape | Shape[], w = 1, color = this.ink, o?: number, cls?: string) {
    for (const s of Array.isArray(shape) ? shape : [shape]) this.emit(this.toD(s), { stroke: color, sw: w, o, cls });
    return this;
  }

  /** The proper outline: a filled ribbon that swells, thins, overshoots a little at corners. */
  line(shape: Shape | Shape[], o: { w?: number; color?: string; over?: number; taper?: number; o?: number; cls?: string } = {}) {
    const w = o.w ?? this.weight;
    const color = o.color ?? this.ink;
    for (const s of Array.isArray(shape) ? shape : [shape]) {
      const smoothLoop = s.closed && s.edges.length === 1;
      for (const edge of s.edges) {
        const d = this.ribbon(edge, w, smoothLoop ? 0.6 : (o.over ?? 0.9), smoothLoop ? 0.15 : (o.taper ?? 0.55));
        this.emit(d, { fill: color, o: o.o, cls: o.cls });
      }
    }
    return this;
  }

  private ribbon(edge: Pt[], w: number, over: number, taper: number): string {
    let pts = edge.map(this.warp);
    if (pts.length < 2) return '';
    const jx = this.r.range(-0.3, 0.3) * this.wob, jy = this.r.range(-0.3, 0.3) * this.wob;
    const a = pts[0], b = pts[1], y = pts[pts.length - 2], z = pts[pts.length - 1];
    const ext = (p: Pt, q: Pt, k: number): Pt => { const l = dist(p, q) || 1; return [p[0] + ((p[0] - q[0]) / l) * k, p[1] + ((p[1] - q[1]) / l) * k]; };
    pts = [ext(a, b, over * this.r.range(0.2, 1.5)), ...pts.slice(1, -1), ext(z, y, over * this.r.range(0.2, 1.5))].map((p) => [p[0] + jx, p[1] + jy] as Pt);
    if (pts.length === 2) pts = [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1]];
    const n = pts.length;
    const L: Pt[] = [], R: Pt[] = [];
    const s0 = this.r.range(0, 40);
    for (let i = 0; i < n; i++) {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)];
      const l = dist(p, q) || 1;
      const nxv = -(q[1] - p[1]) / l, nyv = (q[0] - p[0]) / l;
      const t = i / (n - 1);
      const end = Math.min(1, Math.min(t, 1 - t) * n * 0.45 + (1 - taper));
      const half = (w / 2) * (0.82 + 0.38 * this.nw(s0 + i * 0.42, s0)) * end;
      L.push([pts[i][0] + nxv * half, pts[i][1] + nyv * half]);
      R.push([pts[i][0] - nxv * half, pts[i][1] - nyv * half]);
    }
    const run = (q: Pt[], first: boolean) => {
      let d = first ? `M${n1(q[0][0])} ${n1(q[0][1])}` : `L${n1(q[0][0])} ${n1(q[0][1])}`;
      for (let k = 1; k < q.length - 1; k++) {
        const last = k === q.length - 2;
        d += `Q${n1(q[k][0])} ${n1(q[k][1])} ${n1(last ? q[k + 1][0] : (q[k][0] + q[k + 1][0]) / 2)} ${n1(last ? q[k + 1][1] : (q[k][1] + q[k + 1][1]) / 2)}`;
      }
      return d;
    };
    return run(L, true) + run(R.reverse(), false) + 'Z';
  }

  /** Fill plus outline, with the colour sitting a hair off the line like a cheap print. */
  draw(shape: Shape | Shape[], color: string, o: { w?: number; off?: number; line?: string } = {}) {
    const off = o.off ?? 0.7;
    this.fill(shape, color, { dx: off, dy: off * 0.8 });
    return this.line(shape, { w: o.w, color: o.line });
  }

  private scan(shape: Shape, angle: number) {
    const a = (angle * Math.PI) / 180;
    const c = Math.cos(-a), s = Math.sin(-a);
    const pts = flat(shape).map(([x, y]) => [x * c - y * s, x * s + y * c] as Pt);
    const ys = pts.map((p) => p[1]);
    const back = (x: number, y: number): Pt => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    return { pts, y0: Math.min(...ys), y1: Math.max(...ys), back };
  }

  hatch(shape: Shape, o: { angle?: number; gap?: number; w?: number; color?: string; o?: number; skip?: number; from?: number; to?: number } = {}) {
    const { pts, y0, y1, back } = this.scan(shape, o.angle ?? 35);
    const gap = o.gap ?? 5;
    let d = '';
    for (let y = y0 + gap * this.r.range(0.2, 0.9); y < y1; y += gap * this.r.range(0.75, 1.25)) {
      const xs = crossings(pts, y);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        if (this.r.chance(o.skip ?? 0.08)) continue;
        const len = xs[k + 1] - xs[k];
        const f = o.from ?? 0, t = o.to ?? 1;
        const xa = xs[k] + len * f + this.r.range(0, Math.min(3, len * 0.12));
        const xb = xs[k] + len * t - this.r.range(0, Math.min(5, len * 0.2));
        if (xb - xa < 1.5) continue;
        const A = this.warp(back(xa, y)), B = this.warp(back(xb, y + this.r.range(-0.6, 0.6)));
        const M = [(A[0] + B[0]) / 2 + this.r.range(-0.5, 0.5), (A[1] + B[1]) / 2 + this.r.range(-0.5, 0.5)];
        d += `M${n1(A[0])} ${n1(A[1])}Q${n1(M[0])} ${n1(M[1])} ${n1(B[0])} ${n1(B[1])}`;
      }
    }
    this.emit(d, { stroke: o.color ?? this.ink, sw: o.w ?? 0.8, o: o.o ?? 0.55 });
    return this;
  }

  /** Dry-brush: long tapering marks that stay inside the shape. */
  dry(shape: Shape, color: string, o: { n?: number; angle?: number; w?: number; o?: number; len?: number } = {}) {
    if (this.texture <= 0) return this;
    const { pts, y0, y1, back } = this.scan(shape, o.angle ?? 88);
    const n = Math.round((o.n ?? 10) * this.texture);
    let d = '';
    for (let i = 0; i < n; i++) {
      const y = this.r.range(y0, y1);
      const xs = crossings(pts, y);
      if (xs.length < 2) continue;
      const k = this.r.int(0, Math.floor(xs.length / 2) - 1) * 2;
      const span = xs[k + 1] - xs[k];
      const len = span * Math.min(1, (o.len ?? 0.6) * this.r.range(0.4, 1.3));
      const x0 = xs[k] + this.r.range(0, span - len);
      const w = (o.w ?? 4) * this.r.range(0.45, 1.25);
      const seg = 5;
      const top: Pt[] = [], bot: Pt[] = [];
      for (let q = 0; q <= seg; q++) {
        const t = q / seg;
        const h = (w / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.94, Math.max(0.06, t))), 0.55) * this.r.range(0.7, 1.1);
        const px = x0 + len * t;
        const py = y + Math.sin(t * 3 + i) * 0.8;
        top.push(this.warp(back(px, py - h)));
        bot.push(this.warp(back(px, py + h)));
      }
      const all = [...top, ...bot.reverse()];
      d += `M${n1(all[0][0])} ${n1(all[0][1])}` + all.slice(1).map((p) => `L${n1(p[0])} ${n1(p[1])}`).join('') + 'Z';
    }
    this.emit(d, { fill: color, o: o.o ?? 0.3 });
    return this;
  }

  /** Stippled shade, denser towards one side. dir: where the shadow gathers. */
  stipple(shape: Shape, o: { n?: number; dir?: 'l' | 'r' | 't' | 'b' | 'all'; color?: string; o?: number; r?: number; power?: number } = {}) {
    if (this.texture <= 0) return this;
    const b = bounds(shape);
    const pts = flat(shape);
    const n = Math.round((o.n ?? 120) * this.texture);
    const pw = o.power ?? 2.4;
    let d = '';
    for (let i = 0; i < n; i++) {
      const u = 1 - Math.pow(this.r(), 1 / pw), v = this.r();
      const g = 1 - u;
      let x = b.x + b.w * v, y = b.y + b.h * this.r();
      if (o.dir === 'r' || !o.dir) { x = b.x + b.w * g; y = b.y + b.h * v; }
      if (o.dir === 'l') { x = b.x + b.w * (1 - g); y = b.y + b.h * v; }
      if (o.dir === 'b') { y = b.y + b.h * g; x = b.x + b.w * v; }
      if (o.dir === 't') { y = b.y + b.h * (1 - g); x = b.x + b.w * v; }
      const xs = crossings(pts, y);
      let inside = false;
      for (let k = 0; k + 1 < xs.length; k += 2) if (x >= xs[k] && x <= xs[k + 1]) inside = true;
      if (!inside) continue;
      const p = this.warp([x, y]);
      d += `M${n1(p[0])} ${n1(p[1])}h.1`;
    }
    this.emit(d, { stroke: o.color ?? this.ink, sw: o.r ?? 1.1, o: o.o ?? 0.4 });
    return this;
  }
}
