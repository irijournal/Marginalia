import { rng } from '../../art/pen';
import { WIDTH, tallOf } from '../../lib/garden';
import type { Board, BoardEdge, BoardNode, Id, Layout } from '../../lib/types';

export type Size = { w: number; h: number };
export type Sizes = Map<Id, Size>;
export const LAYOUTS: { v: Layout; t: string; d: string }[] = [
  { v: 'mind', t: 'Mind map', d: 'One thought in the middle, branches on both sides' }, { v: 'cluster', t: 'Clusters', d: 'Things that belong together stand together' }, { v: 'graph', t: 'Connections', d: 'Whatever is joined is drawn close' }, { v: 'timeline', t: 'Timeline', d: 'Dated cards along a road' },
  { v: 'argument', t: 'Argument map', d: 'A claim, what supports it and what opposes it' }, { v: 'index', t: 'Index cards', d: 'Rows of cards to sort through' }, { v: 'scrapbook', t: 'Scrapbook', d: 'Pictures and scraps, a little crooked' }, { v: 'free', t: 'Open ground', d: 'Nothing moves unless you move it' },
];
type Spot = { x: number; y: number; r?: number };
const GAP = 34;

/** The year, month and day in whatever way someone writes a date, as a number that sorts. */
export function dated(s?: string): number { if (!s) return Infinity; const bc = /\b(bc|bce)\b/i.test(s), y = /(\d{1,4})/.exec(s.replace(/\b\d{1,2}(st|nd|rd|th)\b/gi, '').replace(/\b\d{1,2}\b(?=.*\b\d{3,4}\b)/g, '')), c = /(\d{1,2})(st|nd|rd|th) century/i.exec(s), iso = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s); if (iso) return +iso[1] + (+iso[2] - 1) / 12 + (iso[3] ? +iso[3] / 372 : 0); if (c) return (bc ? -1 : 1) * (+c[1] * 100 - 50); if (!y) return Infinity; const m = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].findIndex((q) => s.toLowerCase().includes(q)); return (bc ? -1 : 1) * +y[1] + Math.max(0, m) / 12; }

/** Works out where everything should stand. Nothing is lost and nothing overlaps. */
export function arrange(layout: Layout, nodes: BoardNode[], edges: BoardEdge[], sizes: Sizes): Map<Id, Spot> {
  const out = new Map<Id, Spot>(), S = (n: BoardNode): Size => sizes.get(n.id) ?? { w: n.w, h: tallOf(n) }, by = new Map(nodes.map((n) => [n.id, n])), next = new Map<Id, Id[]>(nodes.map((n) => [n.id, []])); if (!nodes.length || layout === 'free') return out;
  for (const e of edges) if (by.has(e.a) && by.has(e.b)) { next.get(e.a)!.push(e.b); next.get(e.b)!.push(e.a); }
  const grid = (list: BoardNode[], x0: number, y0: number, cols: number) => { let y = y0; for (let i = 0; i < list.length; i += cols) { const row = list.slice(i, i + cols), h = Math.max(...row.map((n) => S(n).h)), w = row.reduce((s, n) => s + S(n).w, 0) + GAP * (row.length - 1); let x = x0 - w / 2; for (const n of row) { out.set(n.id, { x: x + S(n).w / 2, y: y + S(n).h / 2 }); x += S(n).w + GAP; } y += h + GAP; } return y; };
  const low = () => Math.max(0, ...[...out].map(([id, p]) => p.y + S(by.get(id)!).h / 2));
  const left = () => nodes.filter((n) => !out.has(n.id));

  if (layout === 'index') { grid(nodes, 0, 0, Math.max(2, Math.ceil(Math.sqrt(nodes.length * 1.2)))); return centre(out); }
  if (layout === 'scrapbook') { const cols = Math.max(2, Math.ceil(Math.sqrt(nodes.length))); grid(nodes, 0, 0, cols); for (const [id, p] of out) { const r = rng('scrap' + id); p.x += r.range(-22, 22); p.y += r.range(-16, 16); p.r = +r.range(-5, 5).toFixed(1); } return centre(out); }
  if (layout === 'timeline') {
    const on = nodes.filter((n) => dated(n.date) < Infinity).sort((a, b) => dated(a.date) - dated(b.date)); let x = 0; on.forEach((n, i) => { const s = S(n), up = i % 2 === 0; out.set(n.id, { x, y: (up ? -1 : 1) * (46 + s.h / 2) }); x += Math.max(150, (s.w + S(on[i + 1] ?? n).w) / 4 + 60); }); const mid = x / 2 - 75; for (const p of out.values()) p.x -= mid;
    const rest = left(); if (rest.length) grid(rest, 0, low() + 90, 5); return out;
  }
  if (layout === 'mind') {
    const root = nodes.find((n) => n.kind === 'title' && next.get(n.id)!.length) ?? [...nodes].sort((a, b) => next.get(b.id)!.length - next.get(a.id)!.length)[0], kids = new Map<Id, Id[]>(), seen = new Set([root.id]), line = [root.id]; while (line.length) { const id = line.shift()!, c = next.get(id)!.filter((x) => !seen.has(x)); c.forEach((x) => seen.add(x)); kids.set(id, c); line.push(...c); }
    const tall = (id: Id): number => { const c = kids.get(id)!, own = S(by.get(id)!).h + 20; return Math.max(own, c.reduce((s, x) => s + tall(x), 0)); };
    const branch = (id: Id, x: number, y: number, dir: 1 | -1) => { out.set(id, { x, y }); const c = kids.get(id)!, sum = c.reduce((s, q) => s + tall(q), 0); let at = y - sum / 2; for (const q of c) { const h = tall(q); branch(q, x + dir * (S(by.get(id)!).w / 2 + 66 + S(by.get(q)!).w / 2), at + h / 2, dir); at += h; } };
    out.set(root.id, { x: 0, y: 0 }); const c = kids.get(root.id)!, right: Id[] = [], lefts: Id[] = []; let R = 0, L = 0; for (const q of c) { const h = tall(q); if (R <= L) { right.push(q); R += h; } else { lefts.push(q); L += h; } }
    for (const [list, sum, dir] of [[right, R, 1], [lefts, L, -1]] as const) { let at = -sum / 2; for (const q of list) { const h = tall(q); branch(q, dir * (S(root).w / 2 + 80 + S(by.get(q)!).w / 2), at + h / 2, dir); at += h; } }
    const rest = left(); if (rest.length) grid(rest, 0, low() + 80, 4); return out;
  }
  if (layout === 'argument') {
    const under = new Map<Id, Id[]>(nodes.map((n) => [n.id, []])), up = new Set<Id>(); for (const e of edges) if (by.has(e.a) && by.has(e.b) && e.a !== e.b && !up.has(e.a)) { under.get(e.b)!.push(e.a); up.add(e.a); }
    const side = (id: Id) => { const e = edges.find((x) => x.a === id); return e?.kind === 'opposes' || by.get(id)!.kind === 'objection' ? 1 : 0; }, roots = nodes.filter((n) => !up.has(n.id) && (under.get(n.id)!.length || n.kind === 'claim')), seen = new Set<Id>();
    const wide = (id: Id, d = 0): number => (d > 12 ? 0 : Math.max(S(by.get(id)!).w + 30, under.get(id)!.reduce((s, q) => s + wide(q, d + 1), 0)));
    const set = (id: Id, x: number, y: number) => { if (seen.has(id)) return; seen.add(id); const h = S(by.get(id)!).h; out.set(id, { x, y: y + h / 2 }); const c = [...under.get(id)!].sort((a, b) => side(a) - side(b)), sum = c.reduce((s, q) => s + wide(q), 0); let at = x - sum / 2; for (const q of c) { const w = wide(q); set(q, at + w / 2, y + h + 82); at += w; } };
    let x = 0; for (const r of roots) { const w = wide(r.id); set(r.id, x + w / 2, 0); x += w + 60; } const rest = left(); if (rest.length) grid(rest, x / 2, low() + 80, 4); return centre(out);
  }
  if (layout === 'cluster') {
    const comp = new Map<Id, string>(); nodes.forEach((n) => { if (comp.has(n.id)) return; const line = [n.id]; comp.set(n.id, n.id); while (line.length) for (const q of next.get(line.pop()!)!) if (!comp.has(q)) { comp.set(q, n.id); line.push(q); } });
    const colours = new Set(nodes.map((n) => n.color ?? '')), key = (n: BoardNode) => n.group ?? (colours.size > 1 ? n.color ?? '' : edges.length ? comp.get(n.id)! : n.kind), m = new Map<string, BoardNode[]>(); nodes.forEach((n) => m.set(key(n), [...(m.get(key(n)) ?? []), n]));
    const groups = [...m.values()].sort((a, b) => b.length - a.length).map((l) => { const was = new Map(out); out.clear(); grid(l, 0, 0, Math.max(1, Math.ceil(Math.sqrt(l.length * 0.9)))); const c = centre(new Map(out)), xs = l.map((n) => [c.get(n.id)!.x - S(n).w / 2, c.get(n.id)!.x + S(n).w / 2]).flat(), ys = l.map((n) => [c.get(n.id)!.y - S(n).h / 2, c.get(n.id)!.y + S(n).h / 2]).flat(); out.clear(); was.forEach((v, k) => out.set(k, v)); return { c, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; });
    const cols = Math.max(1, Math.round(Math.sqrt(groups.length))); let y = 0; for (let i = 0; i < groups.length; i += cols) { const row = groups.slice(i, i + cols), h = Math.max(...row.map((g) => g.h)); let x = 0; for (const g of row) { g.c.forEach((p, id) => out.set(id, { x: p.x + x + g.w / 2, y: p.y + y + h / 2 })); x += g.w + 130; } y += h + 130; } return centre(out);
  }
  /* Joined things pull, everything else pushes, until it settles. */
  const P = nodes.map((n, i) => { const r = rng('g' + n.id), a = i * 2.4; return { n, x: Math.cos(a) * 90 * Math.sqrt(i + 1) + r.range(-9, 9), y: Math.sin(a) * 90 * Math.sqrt(i + 1) + r.range(-9, 9), vx: 0, vy: 0, ...S(n) }; }), at = new Map(P.map((p) => [p.n.id, p]));
  const steps = Math.min(320, 26000 / Math.max(1, nodes.length)); for (let t = 0; t < steps; t++) { const cool = 1 - t / steps; for (let i = 0; i < P.length; i++) { const a = P[i]; for (let j = i + 1; j < P.length; j++) { const b = P[j]; let dx = a.x - b.x, dy = a.y - b.y; if (!dx && !dy) dx = 1; const d2 = dx * dx + dy * dy, d = Math.sqrt(d2), f = 52000 / d2; a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f; } a.vx -= a.x * 0.012; a.vy -= a.y * 0.018; } for (const e of edges) { const a = at.get(e.a), b = at.get(e.b); if (!a || !b) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - 210) * 0.05; a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f; } for (const p of P) { p.x += Math.max(-40, Math.min(40, p.vx)) * cool; p.y += Math.max(-40, Math.min(40, p.vy)) * cool; p.vx *= 0.5; p.vy *= 0.5; } }
  for (let t = 0; t < 90; t++) { let moved = false; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j], ox = (a.w + b.w) / 2 + 24 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 24 - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0) continue; moved = true; if (ox < oy) { const s = (a.x < b.x ? -1 : 1) * ox * 0.51; a.x += s; b.x -= s; } else { const s = (a.y < b.y ? -1 : 1) * oy * 0.51; a.y += s; b.y -= s; } } if (!moved) break; }
  P.forEach((p) => out.set(p.n.id, { x: p.x, y: p.y })); return centre(out);
}
function centre(m: Map<Id, Spot>): Map<Id, Spot> { const l = [...m.values()]; if (!l.length) return m; const x = (Math.min(...l.map((p) => p.x)) + Math.max(...l.map((p) => p.x))) / 2, y = (Math.min(...l.map((p) => p.y)) + Math.max(...l.map((p) => p.y))) / 2; l.forEach((p) => { p.x -= x; p.y -= y; }); return m; }

/** The ground a board covers, drawing included. */
export function ground(b: Pick<Board, 'nodes' | 'strokes'>, sizes?: Sizes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const n of b.nodes) { const s = sizes?.get(n.id) ?? { w: n.w, h: tallOf(n) }; x0 = Math.min(x0, n.x - s.w / 2); x1 = Math.max(x1, n.x + s.w / 2); y0 = Math.min(y0, n.y - s.h / 2); y1 = Math.max(y1, n.y + s.h / 2); }
  for (const s of b.strokes) for (let i = 0; i < s.pts.length; i += 3) { x0 = Math.min(x0, s.pts[i]); x1 = Math.max(x1, s.pts[i]); y0 = Math.min(y0, s.pts[i + 1]); y1 = Math.max(y1, s.pts[i + 1]); } return x0 === Infinity ? null : { x0, y0, x1, y1 };
}
/** A line between two cards, bent a little by hand, stopping at the edge of the second. */
export function string(a: BoardNode, b: BoardNode, id: Id, size: (n: BoardNode) => Size, straight = false) {
  const r = rng(id), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, bend = straight ? 0 : r.range(-0.09, 0.09) * d, mx = (a.x + b.x) / 2 - (dy / d) * bend, my = (a.y + b.y) / 2 + (dx / d) * bend;
  const edge = (n: BoardNode, fx: number, fy: number) => { const s = size(n), vx = fx - n.x, vy = fy - n.y, t = Math.min((s.w / 2 + 6) / Math.max(0.01, Math.abs(vx)), (s.h / 2 + 6) / Math.max(0.01, Math.abs(vy))); return t >= 1 ? [n.x, n.y] : [n.x + vx * t, n.y + vy * t]; };
  const [ax, ay] = edge(a, mx, my), [bx, by] = edge(b, mx, my), an = Math.atan2(by - my, bx - mx); return { ax, ay, bx, by, mx, my, an, tx: (ax + 2 * mx + bx) / 4, ty: (ay + 2 * my + by) / 4, path: `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}` };
}
export const head = (s: { bx: number; by: number; an: number }, k = 12) => `M${(s.bx - Math.cos(s.an - 0.46) * k).toFixed(1)} ${(s.by - Math.sin(s.an - 0.46) * k).toFixed(1)}L${s.bx.toFixed(1)} ${s.by.toFixed(1)}L${(s.bx - Math.cos(s.an + 0.42) * k).toFixed(1)} ${(s.by - Math.sin(s.an + 0.42) * k).toFixed(1)}`;
export const fresh = (kind: BoardNode['kind'], layout: Layout) => (layout === 'mind' && (kind === 'card' || kind === 'sticky') ? 170 : WIDTH[kind]);
