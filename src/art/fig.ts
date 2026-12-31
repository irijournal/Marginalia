import { mix } from './color';
import type { ArtPalette } from './palette';
import { Pen, ell, path, poly } from './pen';

const had = new Map<string, string>();
/** Fig: a bookworm in round spectacles, leaning out from behind an open book. Asleep when there is nobody to ask. */
export function figWorm(pal: ArtPalette, asleep = false): string {
  const key = pal.line + pal.leaf[0] + pal.walls[0].base + asleep, was = had.get(key); if (was) return was;
  const p = new Pen({ seed: 'fig', ink: pal.line, weight: 1.6, texture: 0.8 }), body = mix(pal.leaf[0], pal.glow, 0.34), light = mix(body, pal.paper, 0.42), dark = mix(body, pal.line, 0.24), book = pal.walls[1 % pal.walls.length].base, page = pal.paper;
  /* the tail end, then each segment nearer the head laid over the one before */
  const segs: [number, number, number, number][] = [[128, 92, 11, 10], [116, 82, 14, 13], [104, 70, 16, 15], [94, 57, 17, 16]]; for (const [x, y, rx, ry] of segs) { const s = ell(x, y, rx, ry); p.draw(s, body, { w: 1.5 }); p.dry(s, light, { n: 4, angle: 30, w: 4, o: 0.5 }); p.stipple(s, { n: 26, dir: 'b', o: 0.32 }); p.thin(path(`M${x - rx * 0.62} ${y + ry * 0.34} Q${x} ${y + ry * 0.86} ${x + rx * 0.66} ${y + ry * 0.26}`), 1, dark); }
  p.thin(path('M74 18 C71 9 64 5 60 7 M90 16 C92 7 99 3 104 6'), 1.7); p.draw(ell(59.6, 7, 2.6), pal.bloom[0] ?? pal.glow, { w: 1.2 }); p.draw(ell(104.6, 6, 2.6), pal.bloom[0] ?? pal.glow, { w: 1.2 });
  const face = ell(82, 38, 24, 22.5); p.draw(face, body, { w: 1.7 }); p.dry(face, light, { n: 6, angle: 24, w: 6, o: 0.5 }); p.stipple(face, { n: 50, dir: 'b', o: 0.3 });
  p.fill(ell(66, 46, 4.4, 4), pal.bloom[1 % pal.bloom.length] ?? pal.glow, { o: 0.6 }); p.fill(ell(99, 45, 4.4, 4), pal.bloom[1 % pal.bloom.length] ?? pal.glow, { o: 0.6 });
  for (const x of [72, 92]) { p.fill(ell(x, 36, 8.6, 8.4), page, { o: 0.92 }); p.line(ell(x, 36, 8.6, 8.4), { w: 1.7 }); if (asleep) p.thin(path(`M${x - 4.6} 36.4 Q${x} 40.4 ${x + 4.6} 36.2`), 1.8); else { p.fill(ell(x - 0.6, 37.4, 2.7, 3), pal.line); p.fill(ell(x + 0.4, 36.2, 0.9), page); } }
  p.thin(path('M80.4 35 Q82 33.4 83.6 35'), 1.7); p.thin(path(asleep ? 'M79 51 Q82 52.6 85 51' : 'M76 49.6 Q82 55 88.4 49.2'), 1.6);
  if (asleep) { p.thin(path('M112 22 L120 22 L112 31 L120 31 M126 8 L132 8 L126 15 L132 15'), 1.6); }
  /* the open book it is reading, in front */
  const cover = poly([[12, 74], [64, 81], [112, 73], [115, 116], [64, 123], [9, 117]]); p.draw(cover, book, { w: 1.7 }); p.dry(cover, mix(book, pal.paper, 0.3), { n: 8, angle: 82, w: 5, o: 0.4 }); p.hatch(cover, { angle: 88, gap: 7, w: 0.6, o: 0.2, skip: 0.4 });
  p.thin(path('M64 81 Q65.5 102 64 123'), 1.6); p.thin(path('M13 72 Q40 63 64 79 Q88 63 111 71'), 1.4); p.fill(poly([[15, 73], [38, 67], [64, 79.6], [64, 81], [13, 75]]), page); p.fill(poly([[64, 79.6], [89, 66.6], [110, 72], [112, 74], [64, 81]]), page); p.thin(path('M14 73.4 Q41 65 64 80 Q88 65 111 72.6'), 1.5);
  const out = p.toString(); had.set(key, out); return out;
}
