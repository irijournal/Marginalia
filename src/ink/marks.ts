import { rng, type Rand } from '../art/pen';
import { inkOn } from './strokes';
import type { RangeStyle } from '../lib/types';

/** Marks that belong to words rather than places: drawn afresh from wherever the words are now. */
export type R = { x: number; y: number; w: number; h: number };
const poly = (ctx: CanvasRenderingContext2D, p: [number, number][], close = false) => { ctx.beginPath(); ctx.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); ctx.lineTo(...p[p.length - 1]); if (close) ctx.closePath(); };
const hand = (r: Rand, x0: number, x1: number, y: number, amp: number, every = 22): [number, number][] => { const n = Math.max(2, Math.round((x1 - x0) / every)), sag = r.range(-0.6, 0.9); return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y + Math.sin((i / n) * Math.PI) * sag + r.range(-amp, amp)]); };

/** Joins the little boxes a browser reports into one box for each line of text. */
export function lines(rects: R[]): R[] {
  const out: R[] = []; for (const r of rects) { if (r.w < 0.5 || r.h < 2) continue; const l = out[out.length - 1]; if (l && Math.abs(l.y + l.h / 2 - r.y - r.h / 2) < Math.max(l.h, r.h) * 0.45 && r.x < l.x + l.w + r.h * 1.4 && r.x + r.w > l.x - 2) { const x = Math.min(l.x, r.x), y = Math.min(l.y, r.y); l.w = Math.max(l.x + l.w, r.x + r.w) - x; l.h = Math.max(l.y + l.h, r.y + r.h) - y; l.x = x; l.y = y; } else out.push({ ...r }); } return out;
}
export const isUnder = (s?: RangeStyle) => !s || s === 'highlight';
export function drawRange(ctx: CanvasRenderingContext2D, style: RangeStyle, ls: R[], color: string, seed: string, k: number, paper: string, dark: boolean) {
  if (!ls.length) return; const r = rng(seed); ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const ink = inkOn(color, paper);
  if (style === 'highlight') {
    ctx.fillStyle = color; ctx.globalAlpha = dark ? 0.34 : 0.46;
    for (const l of ls) { const top = l.y + l.h * 0.1, bot = l.y + l.h * 0.93, a = hand(r, l.x - r.range(1, 4) * k, l.x + l.w + r.range(1, 5) * k, top, 0.8 * k), b = hand(r, l.x - r.range(0, 3) * k, l.x + l.w + r.range(0, 4) * k, bot, 0.9 * k).reverse(); poly(ctx, [...a, ...b], true); ctx.fill(); ctx.save(); ctx.globalAlpha *= 0.38; const y = l.y + l.h * r.range(0.5, 0.72); poly(ctx, [...hand(r, l.x + r.range(0, l.w * 0.1), l.x + l.w - r.range(0, l.w * 0.16), y, k), ...hand(r, l.x, l.x + l.w * r.range(0.8, 1), bot, k).reverse()], true); ctx.fill(); ctx.restore(); }
  } else if (style === 'underline' || style === 'strike') { ctx.strokeStyle = ink; for (const l of ls) { const y = style === 'strike' ? l.y + l.h * 0.56 : l.y + l.h * 0.96; for (let n = 0; n < 2; n++) { ctx.lineWidth = (n ? 0.8 : 1.7) * k; ctx.globalAlpha = n ? 0.5 : 0.92; poly(ctx, hand(r, l.x - r.range(0, 2) * k, l.x + l.w + r.range(0, 3) * k, y + n * 0.7 * k, 0.55 * k, 30)); ctx.stroke(); } } }
  else if (style === 'wavy') { ctx.strokeStyle = ink; ctx.lineWidth = 1.5 * k; for (const l of ls) { const p: [number, number][] = [], s = 5.2 * k; for (let i = 0, x = l.x; x <= l.x + l.w + s; i++, x += s) p.push([x, l.y + l.h * 0.98 + (i % 2 ? 2 : -2) * k + r.range(-0.4, 0.4) * k]); poly(ctx, p); ctx.stroke(); } }
  else if (style === 'circle') { ctx.strokeStyle = ink; ctx.lineWidth = 1.7 * k; ctx.globalAlpha = 0.92; for (const l of ls) { const cx = l.x + l.w / 2, cy = l.y + l.h / 2, rx = l.w / 2 + Math.min(7, 4 + l.w * 0.025) * k, ry = l.h / 2 + 2.2 * k, a0 = -2.4 + r.range(-0.3, 0.2), n = 36, p: [number, number][] = []; for (let i = 0; i <= n; i++) { const t = i / n, g = a0 + t * (Math.PI * 2 + 0.55), c = Math.cos(g), s = Math.sin(g), e = 0.72, sx = Math.sign(c) * Math.abs(c) ** e, sy = Math.sign(s) * Math.abs(s) ** (0.5 + e / 2), o = 1 + (t - 0.4) * 0.07; p.push([cx + sx * rx * (1 + (t - 0.5) * 0.02), cy + sy * ry * o]); } poly(ctx, p); ctx.stroke(); } }
  else if (style === 'bracket') { ctx.strokeStyle = ink; ctx.lineWidth = 1.8 * k; const x = Math.min(...ls.map((l) => l.x)) - 9 * k, y0 = ls[0].y + ls[0].h * 0.12, e = ls[ls.length - 1], y1 = e.y + e.h * 0.94; poly(ctx, [[x + 6 * k, y0 - k], [x + k, y0], [x + r.range(-1, 1) * k, y0 + (y1 - y0) * 0.33], [x + r.range(-1, 1) * k, y0 + (y1 - y0) * 0.68], [x + k, y1], [x + 6.5 * k, y1 + k]]); ctx.stroke(); }
  ctx.restore();
}
