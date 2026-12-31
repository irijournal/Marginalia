import { Pen, path, rect, rng, poly, type Pt } from './pen';
import { mix } from './color';

/** Hand-inked borders used as nine-slice images, so every box in the app is drawn with the same pen. */
const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
export function frame(ink: string, seed: string, o: { w?: number; double?: boolean; size?: number; wobble?: number } = {}): string {
  const S = o.size ?? 240, p = new Pen({ seed, ink, weight: o.w ?? 2, wobble: o.wobble ?? 1.25 });
  p.line(rect(6, 6, S - 12, S - 12), { over: 1.6 });
  if (o.double) p.thin(rect(12, 12, S - 24, S - 24), 0.9);
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${p}</svg>`);
}
/** A rule drawn by hand: for headings and the mark under the current room. */
export function stroke(ink: string, seed: string, w = 2.4, wave = 0): string {
  const p = new Pen({ seed, ink, weight: w, wobble: 1.1 });
  const pts: Pt[] = []; for (let i = 0; i <= 30; i++) pts.push([4 + i * 9.7, 7 + (wave ? Math.sin(i * 0.9) * wave : 0)]);
  p.line({ edges: [pts], closed: false }, { taper: 0.75 });
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="14" viewBox="0 0 300 14" preserveAspectRatio="none">${p}</svg>`);
}
/** Paper grain: fibres and specks, never a blend mode. */
export function grain(ink: string, light: string): string {
  const r = rng('grain'); let a = '', b = '', f = '';
  for (let i = 0; i < 210; i++) a += `M${r.range(0, 260).toFixed(1)} ${r.range(0, 260).toFixed(1)}h.1`;
  for (let i = 0; i < 130; i++) b += `M${r.range(0, 260).toFixed(1)} ${r.range(0, 260).toFixed(1)}h.1`;
  for (let i = 0; i < 26; i++) { const x = r.range(6, 250), y = r.range(6, 250); f += `M${x.toFixed(1)} ${y.toFixed(1)}q${r.range(-5, 5).toFixed(1)} ${r.range(-4, 4).toFixed(1)} ${r.range(-10, 10).toFixed(1)} ${r.range(-7, 7).toFixed(1)}`; }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><g fill="none" stroke-linecap="round"><path d="${a}" stroke="${ink}" stroke-width="1" opacity=".13"/><path d="${b}" stroke="${light}" stroke-width="1.4" opacity=".3"/><path d="${f}" stroke="${ink}" stroke-width=".6" opacity=".1"/></g></svg>`);
}
/** The torn, slightly uneven edge along the top of a sheet. */
export function deckle(color: string, ink: string, seed: string): string {
  const r = rng(seed); const pts: Pt[] = [[-10, 40]]; for (let x = -10; x <= 1210; x += 14) pts.push([x, 13 + r.range(-2.6, 2.6)]); pts.push([1210, 40]);
  const p = new Pen({ seed, ink, weight: 1.8 }); p.fill(poly(pts), color); p.line(poly(pts.slice(1, -1), false).edges.reduce<{ edges: Pt[][]; closed: boolean }>((a, e) => { a.edges[0].push(...e); return a; }, { edges: [[]], closed: false }), { taper: 0 });
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="26" viewBox="0 0 1200 26" preserveAspectRatio="none">${p}</svg>`);
}
export const squiggle = (ink: string) => uri(`<svg xmlns="http://www.w3.org/2000/svg" width="18" height="8" viewBox="0 0 18 8"><path d="M0 4.5q2.2-3.4 4.5 0t4.5 0t4.5 0t4.5 0" fill="none" stroke="${ink}" stroke-width="1.5"/></svg>`);
void path; void mix;
