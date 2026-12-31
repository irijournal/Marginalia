import type { CSSProperties } from 'react';
import { ensure, legible, mix } from '../art/color';
import type { Theme, readingPaper } from '../lib/themes';

/** The bars and trays around a page take the colour of that page, whatever the room around it is wearing. */
export function paperVars(p: ReturnType<typeof readingPaper>, t: Theme): CSSProperties {
  const u = t.ui, P = p.paper, I = p.ink, base = { '--pg': P, '--pi': I, '--ps': p.soft, '--pr': p.rule }; if (P === u.paper && I === u.ink) return base as CSSProperties;
  const accent = ensure(P, u.accent, 4.6);
  return { ...base, '--paper': P, '--ink': I, '--soft': p.soft, '--rule': p.rule, '--faint': mix(I, P, 0.72), '--accent': accent, '--accent-ink': ensure(accent, legible(accent, P, I), 4.6), '--line': p.dark ? mix(I, P, 0.25) : I, '--lift': mix(P, '#ffffff', p.dark ? 0.07 : 0.6), '--glow': mix(P, u.lamp, p.dark ? 0.2 : 0.32), '--wash': mix(P, I, 0.07), '--blush': mix(P, u.second, 0.3) } as CSSProperties;
}
