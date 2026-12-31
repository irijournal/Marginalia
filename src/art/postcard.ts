import { Pen, blob, ell, path, poly, rect, type Pt } from './pen';
import { mix } from './color';
import { dressWalls, type ThemeSeed } from '../lib/themes';

/** One small view of the town in a theme's own colours: how it will feel, before you choose it. */
export function postcard(s: ThemeSeed): string {
  const W = 320, H = 190, line = s.paper && s.ink ? s.ink : '#17224d', ink = mix(line, '#05081a', 0.2), art = s.art ?? 'painted', p = new Pen({ seed: 'card' + s.id, ink, weight: 1.5, texture: art === 'line' ? 0.12 : 1 }), r = p.r, walls = dressWalls(s.walls, s), sky = s.sky, base = H - 26;
  sky.forEach((c, i) => { const y = (i / sky.length) * 150; p.fill(poly([[-6, y], [W / 2, y + r.range(-7, 7)], [W + 6, y], [W + 6, H], [-6, H]]), c); });
  if (s.skyStyle !== 'paper') sky.forEach((c, i) => p.dry(rect(0, (i / sky.length) * 150 - 12, W, 54), mix(c, i % 2 ? s.paper : ink, i % 2 ? 0.26 : 0.1), { n: 13, angle: s.skyStyle === 'starry' ? 12 : -3, w: 7, o: 0.5, len: 0.2 }));
  const ox = 246, oy = 40; if (s.skyStyle === 'starry' || s.orb === 'moon') for (let i = 0; i < 11; i++) p.fill(ell(r.range(8, W - 8), r.range(6, 78), r.range(1.1, 2.6)), mix(s.lamp, '#fffbe0', 0.5));
  p.fill(ell(ox, oy, 27), s.orbColor, { o: 0.2 }); if (s.orb === 'moon') p.draw(blob([[ox + 7, oy - 18], [ox - 12, oy - 8], [ox - 11, oy + 11], [ox + 9, oy + 17], [ox - 1, oy + 5], [ox - 2, oy - 7]]), s.orbColor, { w: 1.3 }); else p.draw(ell(ox, oy, 17), s.orbColor, { w: 1.4 });
  const hill: Pt[] = []; for (let x = -10; x <= W + 10; x += 30) hill.push([x, 118 + Math.sin(x / 47) * 8]); p.fill(poly([...hill, [W + 10, H], [-10, H]]), mix(s.leaf[1] ?? s.leaf[0], sky[2] ?? sky[0], 0.42));
  let x = 12; const wide = [50, 58, 44, 62, 50], tall = [104, 128, 92, 118, 99];
  for (let i = 0; i < 5; i++) {
    const w = wide[i], h = tall[i], y = base - h, q = walls[i % walls.length], d = 7, face = rect(x, y, w, h); p.fill(poly([[x + w, y], [x + w + d, y - 5], [x + w + d, base - 3], [x + w, base]]), mix(q.base, ink, 0.34)); p.thin(poly([[x + w, y], [x + w + d, y - 5], [x + w + d, base - 3]], false), 1.2);
    if (i % 5 === 0) p.draw(poly([[x - 3, y], [x + w / 2, y - 19], [x + w + 3, y]]), mix(q.base, ink, 0.22), { w: 1.3 }); else if (i === 3) p.draw(ell(x + w / 2, y + 1, w * 0.3, 15, Math.PI, Math.PI * 2), q.trim, { w: 1.3 }); else if (i === 2) p.draw(rect(x + w - 14, y - 12, 8, 13), q.door, { w: 1.2 });
    p.draw(face, q.base, { w: 1.6 }); if (art !== 'line') p.dry(face, mix(q.base, q.trim, 0.4), { n: 7, angle: 86, w: 5, o: 0.42 }); p.fill(rect(x, y + 1, w, 5), q.trim); p.thin(path(`M${x} ${y + 6.5}h${w}`), 1);
    for (let k = 0; k < 2; k++) p.thin(path(`M${x + w * (k ? 0.24 : 0.16)} ${y + 17 + k * 8}q${w * 0.17} ${r.range(-3, 3)} ${w * (k ? 0.52 : 0.68)} 0`), k ? 2.2 : 3.6, q.type);
    const cols = w > 52 ? 2 : 1, lit = i !== 2; for (let c = 0; c < cols; c++) { const wx = x + (w * (c + 0.5)) / cols, wy = y + h * 0.42; p.draw(path(`M${wx - 8} ${wy + 17}V${wy + 3}C${wx - 8} ${wy - 7} ${wx + 8} ${wy - 7} ${wx + 8} ${wy + 3}V${wy + 17}Z`)[0], lit ? s.lamp : mix(ink, sky[0], 0.3), { w: 1.2 }); p.thin(path(`M${wx} ${wy - 3}v20M${wx - 8} ${wy + 6}h16`), 0.9, q.trim); }
    const dx = x + w * 0.5, dy = base; p.draw(path(`M${dx - 8} ${dy}V${dy - 21}C${dx - 8} ${dy - 31} ${dx + 8} ${dy - 31} ${dx + 8} ${dy - 21}V${dy}Z`)[0], q.door, { w: 1.3 }); p.fill(ell(dx + 4.5, dy - 13, 1.2), s.lamp); if (i % 2) p.draw(blob([[x + 3, base], [x + 1, base - 9], [x + 7, base - 14], [x + 13, base - 8], [x + 12, base]]), s.leaf[0], { w: 1 }); for (let b = 0; b < (i % 2 ? 3 : 0); b++) p.fill(ell(x + 4 + b * 3.4, base - 5 - (b % 2) * 4, 1.5), s.bloom[b % s.bloom.length]); x += w + d + 5;
  }
  p.fill(rect(-4, base, W + 8, 9), s.pavement); p.thin(path(`M-4 ${base}h${W + 8}M-4 ${base + 9}h${W + 8}`), 1.3); p.fill(rect(-4, base + 9, W + 8, 20), s.road); for (let k = 14; k < W; k += 48) p.fill(rect(k, base + 16, 25, 2.6), s.paper, { o: 0.85 }); return p.toString();
}
