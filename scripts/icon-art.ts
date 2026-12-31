import { Pen, ell, path, poly, rect, type Shape } from '../src/art/pen';
import { mix } from '../src/art/color';

/** The app's icon: one lit book-house at the blue hour. Drawn with the same nib as the town. */
const one = (d: string): Shape => path(d)[0];
export function icon(safe: boolean): string {
  const ink = '#17224D', p = new Pen({ seed: 'icon', ink, weight: 9, wobble: 1.1, texture: 0.6 });
  const sky = rect(-10, -10, 532, 532); p.fill(sky, '#7FA9E3'); p.dry(sky, '#A9C8F1', { n: 34, angle: -14, w: 26, o: 0.5, len: 0.45 }); p.dry(sky, '#5E8BD0', { n: 16, angle: -14, w: 20, o: 0.35, len: 0.4 });
  p.fill(ell(410, 96, 66), '#F2703A', { o: 0.22 }); const sun = ell(410, 96, 44); p.draw(sun, '#F2703A', { w: 6 }); p.dry(sun, '#FFB24A', { n: 6, angle: 20, w: 8, o: 0.7 });
  const k = safe ? 0.86 : 1, X = (x: number) => 256 + (x - 256) * k, Y = (y: number) => 452 + (y - 452) * k, at = (d: string) => one(d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${X(+a).toFixed(1)} ${Y(+b).toFixed(1)}`));
  const road = rect(-10, 436, 532, 90); p.fill(road, '#1B2A55'); p.line(poly([[-10, 436], [522, 436]], false), { w: 8 }); for (let x = -6; x < 520; x += 92) p.fill(poly([[x + 8, 474], [x + 58, 472], [x + 56, 483], [x + 6, 485]]), '#FFF7E6');
  const top = at('M124 92 L352 92 L398 66 L176 66Z'), side = at('M352 92 L398 66 L398 416 L352 440Z'), front = at('M124 92 L352 92 L352 440 L124 440Z');
  p.draw(top, '#FFF7E6', { w: 8 }); p.thin(at('M140 82 L366 82'), 3, mix('#FFF7E6', ink, 0.45)); p.thin(at('M156 74 L380 74'), 3, mix('#FFF7E6', ink, 0.45));
  p.draw(side, '#6A0B0E', { w: 9 }); p.draw(front, '#B3161B', { w: 10 }); p.dry(front, '#D8442B', { n: 16, angle: 88, w: 12, o: 0.5, len: 0.4 }); p.stipple(front, { n: 120, dir: 'l', o: 0.3 });
  for (const y of [118, 416]) { const b = at(`M124 ${y} L352 ${y} L352 ${y + 12} L124 ${y + 12}Z`); p.draw(b, '#F2C879', { w: 5 }); }
  const glow = ell(X(238), Y(228), 106 * k, 112 * k); p.fill(glow, '#FFB24A', { o: 0.2 });
  const frame = at('M168 296 L168 214 C168 128 308 128 308 214 L308 296Z'), glass = at('M184 284 L184 216 C184 148 292 148 292 216 L292 284Z');
  p.draw(frame, '#FFF1D6', { w: 9 }); p.draw(glass, '#FFC24F', { w: 7 }); p.dry(glass, '#FFE9A8', { n: 8, angle: 70, w: 12, o: 0.8 });
  // An open book on the sill, dark against the lamp
  const book = at('M196 282 C210 262 228 262 238 272 C248 262 266 262 280 282 L280 250 C266 236 248 236 238 248 C228 236 210 236 196 250Z'); p.draw(book, '#FFF7E6', { w: 6 }); p.line(at('M238 248 L238 272'), { w: 5 });
  p.draw(at('M158 294 L318 294 L318 310 L158 310Z'), '#F2C879', { w: 7 });
  const door = at('M206 440 L206 372 C206 334 270 334 270 372 L270 440Z'); p.draw(door, '#1E3A6E', { w: 9 }); p.dry(door, '#3C62A8', { n: 6, angle: 88, w: 8, o: 0.6 }); p.fill(ell(X(258), Y(396), 5 * k), '#FFC24F');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${p}</svg>`;
}
