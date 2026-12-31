import type { ArtPalette, SkyStyle, Wall } from '../art/palette';
import { contrast, ensure, isDark, legible, mix } from '../art/color';

/** The handful of choices a theme is made from. Everything else is worked out from these. */
export type ThemeSeed = {
  id: string; name: string; own?: boolean; /** goes up each time you change one of your own */ rev?: number;
  ground: string; paper: string; ink: string; accent: string; second: string; lamp: string;
  sky: string[]; skyStyle: SkyStyle; orb: 'sun' | 'moon'; orbColor: string;
  walls: (Wall | string)[]; leaf: string[]; bloom: string[]; road: string; pavement: string;
  display: string; body: string; hand: string;
  art?: 'painted' | 'light' | 'line'; page?: 'plain' | 'ruled' | 'dotted' | 'laid'; dusk?: boolean;
};
export type Theme = { seed: ThemeSeed; ui: Record<string, string>; art: ArtPalette; dark: boolean };

const W = (base: string, trim: string, door: string, type: string, accent: string): Wall => ({ base, trim, door, type, accent });

export const THEMES: ThemeSeed[] = [
  {
    id: 'blue-storybook', name: 'Blue Storybook', ground: '#95BAEB', paper: '#FFF7E6', ink: '#17224D', accent: '#930400', second: '#F49CAA', lamp: '#FFB24A',
    sky: ['#5E8BD0', '#7FA9E3', '#A9C8F1', '#F6CFC8'], skyStyle: 'bluehour', orb: 'sun', orbColor: '#F2703A',
    walls: [W('#7A72BE', '#E3D3F0', '#7A2E33', '#1D1B3A', '#F2A33D'), W('#4A74B4', '#F3C1D2', '#A23C78', '#121B45', '#C0528F'), W('#1F5E78', '#9FC6EC', '#1F5147', '#FFE9C2', '#E9A93A'), W('#F2A0B4', '#FFF4E6', '#C8202E', '#6A1230', '#7A72BE'), W('#8E1216', '#F7D9A8', '#1E3A6E', '#FFF1D6', '#6FA0D8'), W('#FBEBD0', '#5B86C4', '#1E477A', '#930400', '#930400'), W('#1E3F72', '#F2C879', '#0F2447', '#F7D9A8', '#D8442B'), W('#EF7F3A', '#FFF3CC', '#1E477A', '#1E2C55', '#1E477A'), W('#E8B040', '#FFF6E0', '#7A2E33', '#2A2350', '#2F6FA8'), W('#7FA08A', '#F6EBD3', '#A63A2B', '#1C3330', '#E8B040'), W('#5B3F73', '#F0B9C8', '#2C1E44', '#F8DDE4', '#E8B040')],
    leaf: ['#3F6B45', '#5C8A4E', '#2F5548'], bloom: ['#D92E5C', '#FFF1D6', '#F49CAA', '#F2B33D'], road: '#1B2A55', pavement: '#8D84B8',
    display: 'Amarante', body: 'Alegreya', hand: 'Mynerve',
  },
  {
    id: 'midnight-library', name: 'Midnight Library', ground: '#131C3D', paper: '#1D2A54', ink: '#F6E9C9', accent: '#F2B544', second: '#E58BA0', lamp: '#FFC24F',
    sky: ['#0F1A3E', '#1C3268', '#2C5590', '#5E8FB5'], skyStyle: 'starry', orb: 'moon', orbColor: '#F6D571',
    walls: [W('#2C4A86', '#F2C879', '#7A2E33', '#FBE6B8', '#E58BA0'), W('#6E2F52', '#F3C1D2', '#241A44', '#FFE9C2', '#F2B544'), W('#28604F', '#CFE0B4', '#5A2130', '#FBE6B8', '#F2B544'), W('#B85C38', '#FFE3B0', '#1C2A57', '#1B1430', '#F6D571'), W('#3B3472', '#C9B8F0', '#8A2B3C', '#F6E9C9', '#F2B544'), W('#D9A441', '#FFF0C9', '#3B2450', '#231A45', '#2C5590'), W('#8A2B3C', '#F2C879', '#172650', '#FFE9C2', '#6FB0C8'), W('#1D3566', '#8FC1D8', '#B85C38', '#F6E9C9', '#F2B544'), W('#C97F92', '#FFF0E0', '#5A2130', '#2A1838', '#2C5590'), W('#5B7F8C', '#F6E9C9', '#7A2E33', '#12203F', '#F2B544')],
    leaf: ['#3E7A5A', '#6E9A4C', '#24523F'], bloom: ['#E58BA0', '#F6D571', '#F6E9C9', '#D65A6E'], road: '#0C1430', pavement: '#3C4680',
    display: 'Macondo Swash Caps', body: 'Alegreya', hand: 'Mynerve', dusk: true,
  },
  {
    id: 'strawberry-notebook', name: 'Strawberry Notebook', ground: '#F6A9B4', paper: '#FFF8F2', ink: '#5B1020', accent: '#C3172B', second: '#7FA65A', lamp: '#FFC663',
    sky: ['#F48FA0', '#F9B4BA', '#FDD6D0', '#FFF0DC'], skyStyle: 'rose', orb: 'sun', orbColor: '#FFF3C9',
    walls: [W('#D7263D', '#FFE9E1', '#5B1020', '#FFF4EA', '#7FA65A'), W('#FFD9DC', '#C3172B', '#7FA65A', '#8E0F22', '#C3172B'), W('#8FB56B', '#FFF6E4', '#A81E33', '#28401C', '#F6A9B4'), W('#FFF2E2', '#E8798B', '#C3172B', '#A5142A', '#7FA65A'), W('#E8798B', '#FFF4EA', '#4F6E36', '#4E0B1A', '#FFC663'), W('#A3142B', '#F9C6C4', '#4F6E36', '#FFE9D8', '#FFC663'), W('#FFC663', '#FFF6E4', '#C3172B', '#6A1424', '#7FA65A'), W('#4F6E36', '#E9F0C8', '#8E0F22', '#FFF6E4', '#F6A9B4')],
    leaf: ['#5B8A3C', '#86AE57', '#3F6A34'], bloom: ['#D7263D', '#FFF4EA', '#F48FA0', '#FFC663'], road: '#7E1C31', pavement: '#E58394',
    display: 'Emilys Candy', body: 'Alegreya', hand: 'Gochi Hand', page: 'ruled',
  },
  {
    id: 'lavender-dreams', name: 'Lavender Dreams', ground: '#BBA9E2', paper: '#FCF8FF', ink: '#2D2150', accent: '#6A42B8', second: '#E47CA0', lamp: '#FFC97A',
    sky: ['#8C76CE', '#B19CE4', '#DCC5F0', '#FBD9DE'], skyStyle: 'rose', orb: 'moon', orbColor: '#FFF1CE',
    walls: [W('#7D62C4', '#F0E4FF', '#3A2470', '#FFF7E8', '#F5A9C0'), W('#D9C6F5', '#6A42B8', '#8D3B75', '#3A2470', '#6A42B8'), W('#E9A2BC', '#FFF3F6', '#5A3A9A', '#43174A', '#7D62C4'), W('#5D7FBF', '#EAF1FF', '#43286F', '#141B45', '#FFC97A'), W('#4A2F86', '#E6C9F2', '#C85A88', '#FBE9FF', '#FFC97A'), W('#FBE7C8', '#A98BDA', '#6A42B8', '#4A2F86', '#E47CA0'), W('#9FBFA9', '#FBF8EE', '#6A42B8', '#233B34', '#E47CA0'), W('#B0559A', '#FFE3F0', '#2D2150', '#FFF3F6', '#FFC97A')],
    leaf: ['#5F8A72', '#86AE93', '#456B5E'], bloom: ['#A06BE0', '#F5C4D8', '#FFF3F6', '#E47CA0'], road: '#3B2B6B', pavement: '#9C87CE',
    display: 'Griffy', body: 'EB Garamond', hand: 'Mynerve',
  },
  {
    id: 'vintage-academia', name: 'Vintage Academia', ground: '#4B3426', paper: '#F3E6CB', ink: '#2B1C12', accent: '#7B1E1E', second: '#3F5B45', lamp: '#EFA83B',
    sky: ['#6B5A50', '#9A7F66', '#CDAE86', '#EBCF9D'], skyStyle: 'morning', orb: 'sun', orbColor: '#F0B458',
    walls: [W('#6B1D1D', '#E9CC95', '#2B1C12', '#F3DDAE', '#EFA83B'), W('#2F4A3B', '#E3CF9F', '#6B1D1D', '#F0E0B8', '#EFA83B'), W('#8A5A2E', '#F3E1B8', '#2F2016', '#241509', '#3F5B45'), W('#E4CF9F', '#6B4A2E', '#7B1E1E', '#4B2A17', '#7B1E1E'), W('#2C3850', '#DEC593', '#5B2A1A', '#EFDDB0', '#C98A3A'), W('#A8743C', '#FAEBC8', '#3F2A1B', '#2B1C12', '#2F4A3B'), W('#4A2C22', '#D9B97F', '#2F4A3B', '#EED9A8', '#EFA83B'), W('#7C7A4E', '#F3E6CB', '#6B1D1D', '#20210F', '#EFA83B')],
    leaf: ['#4A5F38', '#6E7C46', '#35472F'], bloom: ['#A83A2A', '#EFD9A2', '#C98A3A', '#7B1E1E'], road: '#2C1E15', pavement: '#7C614A',
    display: 'IM Fell Double Pica', body: 'EB Garamond', hand: 'Homemade Apple', page: 'laid', dusk: true,
  },
  {
    id: 'botanical-garden', name: 'Botanical Garden', ground: '#AFCB9F', paper: '#FBF8EA', ink: '#17362A', accent: '#1F6B4A', second: '#D9638A', lamp: '#FFC555',
    sky: ['#8FBEB8', '#B4D6C6', '#DCEBCF', '#FBF0CF'], skyStyle: 'morning', orb: 'sun', orbColor: '#FBD25E',
    walls: [W('#2C6B4F', '#EAF0CE', '#7E2A4B', '#FBF4DC', '#F2B9C8'), W('#F1C7CF', '#2C6B4F', '#1F4D3B', '#7E2A4B', '#D9638A'), W('#86AE6E', '#FBF8EA', '#7E2A4B', '#17362A', '#FFC555'), W('#F7EDC9', '#6C9A62', '#1F6B4A', '#1F4D3B', '#D9638A'), W('#C75B4A', '#FFE9CC', '#1F4D3B', '#FFF6E2', '#B8D28E'), W('#17473A', '#C9DDA6', '#A8405F', '#F2EFCB', '#FFC555'), W('#7FB2B6', '#FBF8EA', '#17473A', '#123236', '#C75B4A'), W('#E7B84C', '#FFF8E2', '#2C6B4F', '#33330F', '#7E2A4B')],
    leaf: ['#2F6B45', '#6D9B4E', '#1D4A38'], bloom: ['#D9638A', '#FFF6E2', '#E7B84C', '#C75B4A'], road: '#2E4A3E', pavement: '#93A985',
    display: 'Berkshire Swash', body: 'Alegreya', hand: 'Mynerve',
  },
  {
    id: 'crayon-chaos', name: 'Crayon Chaos', ground: '#FFCE33', paper: '#FFFEF8', ink: '#1C2470', accent: '#E02D28', second: '#17A46A', lamp: '#FFE14A',
    sky: ['#2F9BE8', '#6CC0F5', '#B6E3FA', '#FFF2A8'], skyStyle: 'starry', orb: 'sun', orbColor: '#FFD21F',
    walls: [W('#E02D28', '#FFF2A8', '#1C2470', '#FFFEF8', '#FFCE33'), W('#2F7FE0', '#FFFEF8', '#E02D28', '#0E1650', '#FFCE33'), W('#17A46A', '#FFF2A8', '#8B3FD0', '#06301E', '#FF8A3D'), W('#FF8A3D', '#FFFEF8', '#1C2470', '#3B1405', '#17A46A'), W('#8B3FD0', '#FFD9F2', '#17A46A', '#FFFEF8', '#FFCE33'), W('#FF7FB8', '#FFFEF8', '#2F7FE0', '#4D0B34', '#FFCE33'), W('#FFE14A', '#2F7FE0', '#E02D28', '#1C2470', '#E02D28'), W('#FFFEF8', '#E02D28', '#17A46A', '#1C2470', '#2F7FE0')],
    leaf: ['#17A46A', '#5DC05A', '#0D7A5B'], bloom: ['#E02D28', '#FFFEF8', '#FF7FB8', '#FF8A3D'], road: '#2B3390', pavement: '#7FB8F0',
    display: 'Chelsea Market', body: 'Alegreya', hand: 'Gochi Hand', page: 'dotted',
  },
  {
    id: 'old-paper', name: 'Old Paper', ground: '#D7C49E', paper: '#F5EAD0', ink: '#3B2716', accent: '#8A3517', second: '#5C6B4A', lamp: '#E9A84A',
    sky: ['#D9C69F', '#E4D4B1', '#EEE1C4', '#F5EAD0'], skyStyle: 'paper', orb: 'sun', orbColor: '#D98B4A',
    walls: [W('#E9D8B4', '#B08A5A', '#8A3517', '#3B2716', '#8A3517'), W('#C9A877', '#F5EAD0', '#5C3A20', '#2B1A0D', '#8A3517'), W('#B9B08A', '#F5EAD0', '#6A3A22', '#2B2614', '#8A3517'), W('#DDBE93', '#FBF2DC', '#5C6B4A', '#4A2A14', '#8A3517'), W('#A9805A', '#F2E2BE', '#3B2716', '#24140A', '#E9A84A'), W('#F2E5C6', '#8A6A44', '#5C6B4A', '#6A2A12', '#8A3517'), W('#8E9A7C', '#F5EAD0', '#5C2E18', '#20281A', '#D98B4A')],
    leaf: ['#6F7A54', '#8F966C', '#565F42'], bloom: ['#B25A34', '#F5EAD0', '#D9A25E', '#8A3517'], road: '#7A5F42', pavement: '#C4AC80',
    display: 'IM Fell Double Pica', body: 'Goudy Bookletter 1911', hand: 'Homemade Apple', page: 'laid', art: 'light',
  },
  {
    id: 'minimal-cream', name: 'Minimal Cream', ground: '#FBF6E8', paper: '#FFFDF7', ink: '#1B3FA8', accent: '#1B3FA8', second: '#E9A2AE', lamp: '#FFD98A',
    sky: ['#FBF6E8', '#FBF6E8', '#FFFDF7', '#FFFDF7'], skyStyle: 'paper', orb: 'sun', orbColor: '#F3C0C6',
    walls: [W('#FFFDF7', '#DCE6F8', '#1B3FA8', '#1B3FA8', '#E9A2AE'), W('#F4EBD3', '#FFFDF7', '#1B3FA8', '#1B3FA8', '#1B3FA8'), W('#DCE6F8', '#FFFDF7', '#1B3FA8', '#1B3FA8', '#E9A2AE'), W('#FFFDF7', '#F6D5D8', '#8FA9DE', '#1B3FA8', '#1B3FA8'), W('#F8E3E2', '#FFFDF7', '#1B3FA8', '#1B3FA8', '#1B3FA8')],
    leaf: ['#DCE6F8', '#BFD0F0', '#F4EBD3'], bloom: ['#E9A2AE', '#FFFDF7', '#F3C0C6', '#FFD98A'], road: '#DCE6F8', pavement: '#F4EBD3',
    display: 'Amarante', body: 'Literata', hand: 'Mynerve', art: 'line',
  },
  {
    id: 'tangerine-harbour', name: 'Tangerine Harbour', ground: '#AADDE8', paper: '#FFF5D6', ink: '#1A3C6B', accent: '#E8501F', second: '#1E477A', lamp: '#FFB63D',
    sky: ['#6FC3D8', '#9AD8E4', '#D2EEE8', '#FFE9B8'], skyStyle: 'morning', orb: 'sun', orbColor: '#FF731F',
    walls: [W('#FF7F32', '#FFF3CC', '#1E477A', '#1B2B4A', '#AADDE8'), W('#1E477A', '#FFE2A8', '#D8431A', '#FFF3CC', '#FF9A4D'), W('#FFF0C2', '#FF9A4D', '#1E477A', '#B83A12', '#1E477A'), W('#6DB9CB', '#FFF8E2', '#C63D18', '#0F2F4A', '#FF731F'), W('#C63D18', '#FFE2A8', '#12325C', '#FFF3CC', '#AADDE8'), W('#F6C04A', '#FFF8E2', '#1E477A', '#3A2508', '#D8431A'), W('#2F7F8C', '#D6F0EC', '#7A2A12', '#FFF3CC', '#FFB63D'), W('#E19AA6', '#FAF0EA', '#1E477A', '#5B1A2A', '#82B0CE')],
    leaf: ['#3C7F6A', '#6FA764', '#285D55'], bloom: ['#FF731F', '#FFF3CC', '#E19AA6', '#F6C04A'], road: '#1E477A', pavement: '#7FB9C8',
    display: 'Irish Grover', body: 'Alegreya', hand: 'Mynerve',
  },
];

/** Turns a plain list of wall colours into walls with doors, trims and lettering that read. */
export function dressWalls(list: (Wall | string)[], s: ThemeSeed): Wall[] {
  const plain = list.map((w) => (typeof w === 'string' ? w : w.base));
  return list.map((w, i) => {
    if (typeof w !== 'string') return w;
    const other = (k: number) => plain[(i + k) % plain.length];
    const type = ensure(w, legible(w, s.ink, s.paper), 4.2);
    return { base: w, trim: contrast(w, s.paper) > 1.5 ? mix(s.paper, other(2), 0.14) : other(2), door: mix(other(3), s.ink, isDark(other(3)) ? 0.05 : 0.32), type, accent: legible(w, other(1), other(4), s.accent) };
  });
}

export function buildTheme(seed: ThemeSeed, mode: 'theme' | 'light' | 'dark' | 'sepia' = 'theme'): Theme {
  let { ground, paper, ink, accent, second, lamp } = seed;
  if (mode === 'dark' && !isDark(paper)) { ground = mix(mix(ink, '#0d1020', 0.55), ground, 0.06); paper = mix(ground, seed.ground, 0.13); ink = mix(seed.paper, '#ffffff', 0.05); }
  if (mode === 'light' && isDark(paper)) { const was = paper; paper = mix('#fffaf0', seed.ink, 0.12); ground = mix(seed.sky[3] ?? seed.ground, '#ffffff', 0.35); ink = mix(was, '#000010', 0.3); }
  if (mode === 'sepia') { paper = '#F1E2C4'; ground = mix(isDark(ground) ? mix(ground, '#caa97a', 0.62) : ground, '#C9A877', 0.55); ink = '#3A2615'; }
  const dark = isDark(paper);
  accent = ensure(paper, accent, 4.6); const hi = ensure(paper, second, 3.2);
  const onGround = ensure(ground, legible(ground, ink, paper), 5);
  const ui: Record<string, string> = {
    ground, paper, ink, accent, second, lamp,
    'accent-ink': ensure(accent, legible(accent, paper, ink), 4.6),
    'second-ink': hi, 'on-ground': onGround, 'ground-soft': ensure(ground, mix(onGround, ground, 0.25), 4.5),
    soft: ensure(paper, mix(ink, paper, 0.3), 4.6), faint: mix(ink, paper, 0.72), rule: mix(ink, paper, 0.86),
    wash: mix(paper, seed.ground === paper ? second : dark ? '#ffffff' : ground, dark ? 0.05 : 0.2), deep: mix(ground, ink, dark ? 0 : 0.14),
    lift: dark ? mix(paper, '#ffffff', 0.07) : mix(paper, '#ffffff', 0.6), line: dark ? mix(ink, paper, 0.25) : ink,
    blush: mix(paper, second, dark ? 0.24 : 0.3), glow: mix(paper, lamp, dark ? 0.2 : 0.32), good: ensure(paper, seed.leaf[0], 4.5), warn: ensure(paper, '#C0361E', 4.6),
  };
  const line = isDark(seed.ink) ? seed.ink : mix(seed.ground, '#05081a', 0.45);
  const artPaper = isDark(seed.paper) ? seed.ink : seed.paper;
  const art: ArtPalette = {
    line, paper: artPaper, glow: lamp, core: mix(lamp, '#FFFBE0', 0.62), glass: mix(line, seed.sky[0], seed.art === 'line' ? 0.75 : 0.24),
    sky: seed.sky, skyStyle: seed.skyStyle, cloud: mix(seed.sky[2], artPaper, 0.5), cloudLine: line, orb: seed.orb, orbColor: seed.orbColor,
    walls: dressWalls(seed.walls, seed), ribbons: [seed.accent === seed.ink ? seed.second : isDark(seed.paper) ? '#B3152A' : seed.accent, seed.walls.length > 2 ? dressWalls(seed.walls, seed)[1].door : seed.second, lamp, seed.second],
    leaf: seed.leaf, bloom: seed.bloom, road: seed.road, kerb: mix(seed.pavement, artPaper, 0.45), pavement: seed.pavement, dash: artPaper, far: [mix(seed.sky[1], line, 0.12), mix(seed.sky[1], line, 0.24)],
  };
  return { seed, ui, art, dark };
}
export const findTheme = (id: string, own: ThemeSeed[] = []): ThemeSeed => own.find((t) => t.id === id) ?? THEMES.find((t) => t.id === id) ?? THEMES[0];

/** A theme with your own habits laid over it: how much paint, and what the sky does. The drawings are kept by name, so the name changes with them. */
export function dressed(seed: ThemeSeed, art: 'painted' | 'rich' | 'light' | 'line' = 'painted', sky?: string): ThemeSeed {
  const kind = art === 'painted' ? seed.art : art === 'rich' ? 'painted' : art, style = (sky as SkyStyle | undefined) ?? seed.skyStyle, id = seed.id + (seed.rev ? '.' + seed.rev : '') + (kind !== seed.art ? '~' + kind : '') + (style !== seed.skyStyle ? '~' + style : '');
  if (id === seed.id) return seed; const thin = kind !== seed.art && (kind === 'line' ? 0.7 : kind === 'light' ? 0.34 : 0), pale = isDark(seed.paper) ? seed.ink : seed.paper;
  return { ...seed, id, art: kind, skyStyle: style, walls: thin ? seed.walls.map((w) => mix(typeof w === 'string' ? w : w.base, pale, thin)) : seed.walls };
}

/** Paper for the reading page, which may differ from the room around it. */
export function readingPaper(kind: string, t: Theme): { paper: string; ink: string; soft: string; rule: string; dark: boolean } {
  const p: Record<string, [string, string]> = { white: ['#FFFFFF', '#1B1B22'], cream: ['#FCF4DF', '#2A2320'], sepia: ['#F0DFBC', '#3F2A18'], dark: ['#171B2B', '#DDD8CB'] };
  const [paper, ink] = p[kind] ?? [t.ui.paper, t.ui.ink];
  return { paper, ink, soft: ensure(paper, mix(ink, paper, 0.32), 4.5), rule: mix(ink, paper, 0.84), dark: isDark(paper) };
}
export const DISPLAY_FACES = ['Amarante', 'Macondo Swash Caps', 'Emilys Candy', 'Griffy', 'Irish Grover', 'Chelsea Market', 'Berkshire Swash', 'IM Fell Double Pica', 'Londrina Solid', 'Uncial Antiqua', 'Abril Fatface', 'Kelly Slab'];
export const BODY_FACES = ['Alegreya', 'Literata', 'EB Garamond', 'Goudy Bookletter 1911', 'IM Fell Double Pica', 'Atkinson Hyperlegible', 'Lexend', 'OpenDyslexic'];
export const HAND_FACES = ['Mynerve', 'Gochi Hand', 'Delicious Handrawn', 'Reenie Beanie', 'Homemade Apple', 'Kalam', 'Covered By Your Grace'];
