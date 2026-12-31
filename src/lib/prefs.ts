import type { ThemeSeed } from './themes';
import type { RangeStyle, ShapeName, ToolName } from './types';

export type ToolChoice = ToolName | 'eraser' | 'lasso' | 'shape' | 'text' | 'clip' | 'hand';
export type InkPrefs = { tool: ToolChoice; colors: Partial<Record<ToolName | 'shape', string>>; widths: Record<ToolName, number>; opacity: Record<ToolName, number>; shape: ShapeName; own: string[]; snap: boolean; penOnly: boolean; mark: RangeStyle; meaning: string; clip: 'lasso' | 'rect' | 'circle' };
export type Prefs = {
  up: number;
  theme: string; themes: ThemeSeed[]; mode: 'theme' | 'light' | 'dark' | 'sepia';
  look: { size: number; density: 'airy' | 'snug'; /** 'painted' means however the theme paints it */ art: 'painted' | 'rich' | 'light' | 'line'; motion: 'system' | 'calm' | 'lively'; grain: boolean; display?: string; body?: string; hand?: string; ground: 'plain' | 'ruled' | 'dotted' | 'laid' };
  town: { view: 'town' | 'shelf' | 'catalogue'; hoods: boolean; discovery: boolean; people: boolean; sky?: string; seenDiscovery?: string };
  reading: { face: string; size: number; lead: number; width: number; spread: 'auto' | 'one' | 'two'; /** pages that turn, or one long page that scrolls */ flow: 'pages' | 'scroll'; paper: 'theme' | 'white' | 'cream' | 'sepia' | 'dark'; turn: boolean; justify: boolean; left: boolean; right: boolean; view: 'original' | 'annotated' | 'writing'; pageNumbers: boolean; ruler: boolean; /** PDFs on a small screen: leave the white edges off the sides */ trim: boolean };
  poetry: { face: string; size: number; lead: number; align: 'left' | 'centre'; focus: boolean; numbers: boolean };
  ink: InkPrefs;
  voice: { rate: number; name?: string };
  fig: { on: boolean; tone: 'simple' | 'academic'; back: 'never' | 'gentle'; recall: boolean };
  club: { on: boolean; quests: boolean; companion: 'none' | 'snail' | 'cat' | 'swallow' | 'moth' | 'owl'; bookmark: string; lamp: string };
  meters: { hidden: string[]; charts: string[]; weekly: boolean };
  meanings: { key: string; name: string; color: string }[];
  session: { mins: number; chime: boolean; /** say so when a planned sitting begins, while the app is open */ remind: boolean };
  cite: 'notes' | 'author-date';
  welcomed: boolean; name?: string; sampled?: boolean;
};

export const MEANINGS = [
  { key: 'important', name: 'Important', color: '#F2C230' },
  { key: 'beautiful', name: 'Beautiful writing', color: '#F08FB0' },
  { key: 'evidence', name: 'Evidence', color: '#7DBB6B' },
  { key: 'theory', name: 'Theory', color: '#A98BDA' },
  { key: 'question', name: 'Questions', color: '#6FAEE8' },
  { key: 'disagree', name: 'Disagreement', color: '#E5604D' },
];

export const DEFAULT_PREFS: Prefs = {
  up: 0, theme: 'blue-storybook', themes: [], mode: 'theme',
  look: { size: 1, density: 'airy', art: 'painted', motion: 'system', grain: true, ground: 'plain' },
  town: { view: 'town', hoods: false, discovery: true, people: true },
  reading: { face: 'Literata', size: 19, lead: 1.62, width: 34, spread: 'auto', flow: 'pages', paper: 'theme', turn: true, justify: false, left: false, right: false, view: 'annotated', pageNumbers: true, ruler: false, trim: true },
  poetry: { face: 'IM Fell Double Pica', size: 21, lead: 1.6, align: 'left', focus: false, numbers: false },
  ink: {
    tool: 'pencil', colors: {}, shape: 'circle', own: [], snap: true, penOnly: false, mark: 'highlight', meaning: 'important', clip: 'lasso',
    widths: { pencil: 1.7, pen: 2, coloured: 4, crayon: 7, highlighter: 18 }, opacity: { pencil: 0.9, pen: 1, coloured: 0.85, crayon: 0.9, highlighter: 0.42 },
  },
  voice: { rate: 1 }, fig: { on: true, tone: 'simple', back: 'never', recall: false },
  club: { on: true, quests: false, companion: 'none', bookmark: 'ribbon', lamp: 'brass' },
  meters: { hidden: [], charts: [], weekly: true }, meanings: MEANINGS, session: { mins: 15, chime: false, remind: true }, cite: 'notes', welcomed: false,
};
