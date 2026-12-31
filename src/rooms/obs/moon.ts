import { Pen, ell, path, rng } from '../../art/pen';
import { mix } from '../../art/color';
import type { ArtPalette } from '../../art/palette';
import { starShape } from '../../art/motifs';

/** The colours of the night over the observatory, whatever the theme's own daylight is. */
export const nightOf = (pal: ArtPalette) => { const deep = mix(pal.line, '#0a1030', 0.45); return { top: mix(deep, '#04060f', 0.25), low: mix(deep, pal.sky[0], 0.34), dark: mix(deep, pal.paper, 0.2), lit: mix(pal.core, '#FFF4D6', 0.45), ink: mix(deep, '#04060f', 0.5), pale: mix(pal.paper, '#ffffff', 0.35) }; };

const cache = new Map<string, string>();
/** A moon whose lit part is exactly the share given, 0 to 1, drawn waxing from the right. */
export function moon(level: number, pal: ArtPalette, seed: string): string {
  const k = Math.round(Math.max(0, Math.min(1, level)) * 40) / 40, key = seed + k + pal.line + pal.core + pal.sky[0], had = cache.get(key); if (had) return had;
  const c = nightOf(pal), r = rng(seed), p = new Pen({ seed: 'moon' + seed, ink: c.ink, weight: 1.5, texture: 0.8 }), R = 40, x = 50, y = 50, disc = ell(x, y, R);
  if (k > 0) { p.fill(ell(x, y, R + 8), c.lit, { o: 0.05 + 0.09 * k }); p.fill(ell(x, y, R + 4), c.lit, { o: 0.06 + 0.1 * k }); }
  p.fill(disc, c.dark); p.dry(disc, mix(c.dark, c.pale, 0.14), { n: 9, angle: 34, w: 5, o: 0.4 });
  if (k >= 0.995) { p.fill(disc, c.lit); p.dry(disc, '#ffffff', { n: 9, angle: 30, w: 6, o: 0.4 }); p.stipple(disc, { n: 90, dir: 'b', o: 0.26 }); }
  else if (k > 0.01) {
    /* The edge between light and dark is half an ellipse, which makes the lit area exactly k of the whole. */
    const q = R * Math.abs(1 - 2 * k), h = 0.5523, a = R * h, s = k < 0.5 ? 1 : -1, d = `M${x} ${y - R} C${x + a} ${y - R} ${x + R} ${y - a} ${x + R} ${y} C${x + R} ${y + a} ${x + a} ${y + R} ${x} ${y + R} C${x + s * q * h} ${y + R} ${x + s * q} ${y + a} ${x + s * q} ${y} C${x + s * q} ${y - a} ${x + s * q * h} ${y - R} ${x} ${y - R}Z`;
    const lit = path(d)[0]; p.fill(lit, c.lit); p.dry(lit, '#ffffff', { n: 7, angle: 62, w: 5, o: 0.4 }); p.stipple(lit, { n: 60, dir: 'b', o: 0.26 }); p.thin(path(d), 0.8, mix(c.lit, c.ink, 0.35));
  }
  for (let i = 0; i < 5; i++) { const a = r.range(0, 6.28), m = r.range(6, 27), cx = x + Math.cos(a) * m, cy = y + Math.sin(a) * m, q = r.range(2.4, 6); p.thin(ell(cx, cy, q, q * 0.86, 0.6, 4.4), 1, mix(c.lit, c.ink, 0.42)); }
  p.line(disc, { w: 1.5, over: 0.5 }); const out = p.toString(); cache.set(key, out); return out;
}
/** Stars, painted once for the width they are shown at. */
export function nightSky(pal: ArtPalette, w: number, h: number): string {
  const c = nightOf(pal), r = rng('observatory'), p = new Pen({ seed: 'night', ink: c.ink, weight: 1 }), n = Math.round((w * h) / 5200);
  for (let i = 0; i < n; i++) { const x = r.range(4, w - 4), y = r.range(4, h * 0.97), q = y > h * 0.58 ? 0.2 : r(); if (q > 0.84) p.fill(starShape(x, y, r.range(3.4, 5.6), 5, 0.5), c.lit, { o: 0.85 }); else p.fill(ell(x, y, q > 0.5 ? 1.5 : 1), c.pale, { o: y > h * 0.58 ? 0.3 : r.range(0.4, 0.95) }); }
  for (let i = 0; i < Math.max(3, w / 170); i++) { const x = r.range(0, w), y = r.range(h * 0.06, h * 0.5), l = r.range(50, 130); p.thin(path(`M${x} ${y} C${x + l * 0.3} ${y - 9} ${x + l * 0.7} ${y + 7} ${x + l} ${y - 3}`), 2, mix(c.low, c.pale, 0.13)); }
  return p.toString();
}
