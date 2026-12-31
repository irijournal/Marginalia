/** What the illustrator needs to know about a theme. */
export type Wall = { base: string; trim: string; door: string; type: string; accent: string };
export type SkyStyle = 'bluehour' | 'starry' | 'morning' | 'rose' | 'paper';
export type ArtPalette = {
  line: string; paper: string;
  glow: string; core: string; glass: string;
  sky: string[]; skyStyle: SkyStyle; cloud: string; cloudLine: string; orb: 'sun' | 'moon'; orbColor: string;
  walls: Wall[]; ribbons: string[]; leaf: string[]; bloom: string[];
  road: string; kerb: string; pavement: string; dash: string; far: string[];
};
export const SKIN = ['#8d5a3b', '#b97a50', '#6b4029', '#d9a17a', '#f0c9a8'];
export const HAIR = ['#241a24', '#3a2218', '#7a3b1e', '#1c1c2c', '#c98a3a'];
