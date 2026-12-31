/** Small colour helpers. Mixing happens in OKLab so shadows stay painterly instead of muddy. */

type Lab = [number, number, number];

export function toRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const gam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

function lab(hex: string): Lab {
  const [r, g, b] = toRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function unlab([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return toHex(
    gam(Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    gam(Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    gam(Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  );
}

export function mix(a: string, b: string, t: number): string {
  const x = lab(a), y = lab(b);
  return unlab([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
export const alpha = (hex: string, a: number) => { const [r, g, b] = toRgb(hex); return `rgba(${r},${g},${b},${a})`; };
export const lightness = (hex: string) => lab(hex)[0];
export const isDark = (hex: string) => lightness(hex) < 0.6;

export function contrast(a: string, b: string): number {
  const l = (h: string) => { const [r, g, bl] = toRgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const x = l(a) + 0.05, y = l(b) + 0.05;
  return x > y ? x / y : y / x;
}
/** The option that reads best on a ground. */
export const legible = (ground: string, ...options: string[]) =>
  options.reduce((best, c) => (contrast(ground, c) > contrast(ground, best) ? c : best), options[0]);

/** Nudges a colour towards black or white until it can be read on the ground. */
export function ensure(ground: string, color: string, min = 4.5): string {
  let c = color;
  const goal = isDark(ground) ? '#ffffff' : '#000000';
  for (let i = 0; i < 12 && contrast(ground, c) < min; i++) c = mix(c, goal, 0.12);
  return c;
}
