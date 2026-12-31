import type { RangeStyle, Stroke } from '../lib/types';
import type { R } from '../ink/marks';

/**
 * Works out whether a stroke was meant for particular words: a highlighter drawn along a
 * line, an underline beneath one, a ring around a phrase. Those become marks that travel
 * with the words when the page is laid out again. Anything else stays exactly as drawn.
 */
export function guess(s: Stroke, o: { lh: number; near: (x: number, y: number) => R | null }): { style: RangeStyle; span: [number, number, number, number] } | null {
  const p = s.pts, n = p.length / 3; if (n < 2 || s.shape === 'arrow' || s.shape === 'rect') return null;
  const [ax, ay, bx, by] = [p[0], p[1], p[p.length - 3], p[p.length - 2]]; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, len = 0;
  for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); if (i) len += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]); }
  const w = x1 - x0, h = y1 - y0, lh = o.lh;
  if (s.tool === 'highlighter') { if (w < lh * 0.35 && h < lh * 0.6) return null; const a = o.near(ax, ay), b = o.near(bx, by); if (!a || !b) return null; if (h < lh * 0.75) { const l = o.near((x0 + x1) / 2, (y0 + y1) / 2); if (!l) return null; const y = l.y + l.h / 2; return { style: 'highlight', span: [x0 + 2, y, x1 - 2, y] }; } if (by > ay + lh * 0.5) return { style: 'highlight', span: [ax, a.y + a.h / 2, bx, b.y + b.h / 2] }; return null; }
  if (s.shape === 'underline' || s.shape === 'line' || (!s.shape && h < lh * 0.34 && w > lh * 1.25 && len < w * 1.25)) {
    if (h > lh * 0.5 || w < lh * 0.7) return null; const my = (y0 + y1) / 2, l = o.near((x0 + x1) / 2, my - lh * 0.18); if (!l) return null; const at = (my - l.y) / l.h; const y = l.y + l.h / 2; if (x1 < l.x + 4 || x0 > l.x + l.w - 4) return null;
    if (at > 0.74 && at < 1.42) return { style: 'underline', span: [x0 + 3, y, x1 - 3, y] }; if (at > 0.36 && at < 0.66 && !s.shape) return { style: 'strike', span: [x0 + 3, y, x1 - 3, y] }; return null;
  }
  const ring = s.shape === 'circle' || (Math.hypot(bx - ax, by - ay) < Math.max(lh * 0.7, w * 0.3) && len > 1.7 * (w + h) * 0.8 && len < 3.4 * (w + h));
  if (ring && w > lh * 0.9 && h > lh * 0.55 && h < lh * 2.1) { const l = o.near((x0 + x1) / 2, (y0 + y1) / 2); if (!l || (y0 + y1) / 2 < l.y - 2 || (y0 + y1) / 2 > l.y + l.h + 2) return null; const y = l.y + l.h / 2, pad = Math.min(10, w * 0.1); if (x1 < l.x + 6 || x0 > l.x + l.w - 6) return null; return { style: 'circle', span: [x0 + pad, y, x1 - pad, y] }; }
  if (s.shape === 'bracket') { const a = o.near(x1 + lh * 0.6, y0 + lh * 0.5), b = o.near(x1 + lh * 0.6, y1 - lh * 0.5); if (a && b && h > lh * 0.8 && w < h) return { style: 'bracket', span: [a.x + 1, a.y + a.h / 2, b.x + b.w, b.y + b.h / 2] }; }
  return null;
}
