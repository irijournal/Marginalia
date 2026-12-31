'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { setPrefs, usePrefs } from '../lib/store';
import type { InkPrefs, ToolChoice } from '../lib/prefs';
import type { ToolName } from '../lib/types';
import { Icon, type IconName } from '../ui/icons';
import { Choice, IconButton, Slider, Toggle, cx } from '../ui/kit';
import { colorFor } from './InkLayer';
import { SHAPES } from './strokes';

export const TOOLS: Record<ToolChoice, { t: string; icon: IconName }> = { pencil: { t: 'Pencil', icon: 'pencil' }, pen: { t: 'Ballpoint pen', icon: 'pen' }, coloured: { t: 'Coloured pencil', icon: 'coloured' }, crayon: { t: 'Crayon', icon: 'crayon' }, highlighter: { t: 'Highlighter', icon: 'highlighter' }, eraser: { t: 'Eraser', icon: 'eraser' }, lasso: { t: 'Lasso', icon: 'lasso' }, shape: { t: 'Shapes', icon: 'shapes' }, text: { t: 'Type here', icon: 'text' }, clip: { t: 'Cut out a clipping', icon: 'scissors' }, hand: { t: 'Move the page', icon: 'hand' } };
export const INKS = ['#3B3A44', '#1F3F94', '#C4281F', '#17663F', '#7A3FA0', '#E0701E', '#D9468F', '#1B8AA6', '#F2C230', '#8A5A2E'];
const PENS: ToolChoice[] = ['pencil', 'pen', 'highlighter', 'eraser'];
const REST: ToolChoice[] = ['coloured', 'crayon', 'shape', 'text', 'lasso', 'clip', 'hand'];
export const setInk = (p: Partial<InkPrefs>) => setPrefs((q) => ({ ink: { ...q.ink, ...p } }), true);

/** A pencil case: four things to hand, the rest one tap further in. Tap a tool twice for its colours. */
export function Tray({ left, right, extra = REST, side, onSide, children, clip = true }: { left?: React.ReactNode; right?: React.ReactNode; extra?: ToolChoice[]; side?: { l: boolean; r: boolean }; onSide?: (s: 'l' | 'r') => void; children?: React.ReactNode; clip?: boolean }) {
  const ink = usePrefs().ink, [open, setOpen] = useState<'tools' | 'colour' | null>(null), box = useRef<HTMLDivElement>(null), more = extra.filter((t) => clip || t !== 'clip');
  useEffect(() => { if (!open) return; const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(null); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null); } }; document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', key, true); return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true); }; }, [open]);
  const take = (t: ToolChoice) => { if (ink.tool === t && t !== 'eraser' && t !== 'hand' && t !== 'lasso') { setOpen(open === 'colour' ? null : 'colour'); return; } setInk({ tool: t }); setOpen(null); };
  const Tool = ({ t }: { t: ToolChoice }) => <button type="button" className={cx('tool', ink.tool === t && 'on')} aria-pressed={ink.tool === t} aria-label={TOOLS[t].t} data-tip={TOOLS[t].t} data-side="top" onClick={() => take(t)} style={{ '--c': colorFor(ink, t) } as CSSProperties}><Icon name={TOOLS[t].icon} size={23} />{!['eraser', 'lasso', 'clip', 'hand'].includes(t) && <i />}</button>;
  const extraOn = more.includes(ink.tool), mine = ink.tool === 'shape' || ink.tool === 'text' ? ink.tool : (ink.tool as ToolName), drawing = !['eraser', 'lasso', 'clip', 'hand'].includes(ink.tool);
  return <div ref={box} className="tray" role="toolbar" aria-label="Writing tools">
    {open === 'tools' && <div className="tray-pop">
      <div className="tray-grid">{more.map((t) => <button key={t} type="button" className={cx('tray-pick', ink.tool === t && 'on')} aria-pressed={ink.tool === t} onClick={() => { setInk({ tool: t }); setOpen(t === 'shape' || t === 'clip' ? 'colour' : null); }}><Icon name={TOOLS[t].icon} size={24} />{TOOLS[t].t}</button>)}</div>
      <Toggle label="Tidy marks on words" hint="Highlights, underlines and rings hold on to their words when the text is resized." on={ink.snap} onChange={(snap) => setInk({ snap })} />
      <Toggle label="Only a stylus writes" hint="Fingers turn pages instead." on={ink.penOnly} onChange={(penOnly) => setInk({ penOnly })} />
    </div>}
    {open === 'colour' && ink.tool === 'clip' && <div className="tray-pop"><Choice label="How to cut" value={ink.clip} onChange={(clip) => { setInk({ clip }); setOpen(null); }} options={[{ v: 'lasso', t: 'Around it' }, { v: 'rect', t: 'A box' }, { v: 'circle', t: 'A circle' }]} /></div>}
    {open === 'colour' && ink.tool !== 'clip' && <div className="tray-pop">
      {ink.tool === 'shape' && <Choice icons label="Shape" value={ink.shape} onChange={(shape) => setInk({ shape })} options={SHAPES.map((s) => ({ ...s, icon: s.v as IconName }))} />}
      <Swatches value={colorFor(ink, ink.tool === 'text' ? 'pencil' : ink.tool)} onChange={(c) => setInk({ colors: { ...ink.colors, [ink.tool === 'text' ? 'pencil' : mine]: c } })} own={ink.own} onOwn={(own) => setInk({ own })} />
      {drawing && ink.tool !== 'shape' && ink.tool !== 'text' && <><Slider label="Thickness" min={0.6} max={ink.tool === 'highlighter' ? 34 : ink.tool === 'crayon' ? 18 : 10} step={0.2} value={ink.widths[mine as ToolName]} show={(v) => v.toFixed(1)} onChange={(v) => setInk({ widths: { ...ink.widths, [mine]: v } })} /><Slider label="Strength" min={0.15} max={1} step={0.05} value={ink.opacity[mine as ToolName]} show={(v) => Math.round(v * 100) + '%'} onChange={(v) => setInk({ opacity: { ...ink.opacity, [mine]: v } })} /></>}
    </div>}
    {children}
    <div className="tray-row">{side && <IconButton icon="back" label={side.l ? 'Close the left margin' : 'Open the left margin'} side="top" on={side.l} className="edge-l" onClick={() => onSide?.('l')} />}{left}
      {PENS.map((t) => <Tool key={t} t={t} />)}{extraOn && <Tool t={ink.tool} />}
      <button type="button" className="tool" aria-label="More tools" data-tip="More tools" data-side="top" aria-expanded={open === 'tools'} onClick={() => setOpen(open === 'tools' ? null : 'tools')}><Icon name="dots" size={22} /></button>
      {right}{side && <IconButton icon="next" label={side.r ? 'Close the right margin' : 'Open the right margin'} side="top" on={side.r} className="edge-r" onClick={() => onSide?.('r')} />}</div>
  </div>;
}
export function Swatches({ value, onChange, own, onOwn, label = 'Colour' }: { value: string; onChange: (c: string) => void; own: string[]; onOwn: (c: string[]) => void; label?: string }) {
  return <div className="swatches" role="radiogroup" aria-label={label}>{[...INKS, ...own].map((c) => <button key={c} type="button" role="radio" aria-checked={value.toLowerCase() === c.toLowerCase()} aria-label={c} className={cx('swatch', value.toLowerCase() === c.toLowerCase() && 'on')} style={{ '--c': c } as CSSProperties} onClick={() => onChange(c)} />)}<label className="swatch swatch-own" aria-label="Mix your own colour"><Icon name="plus" size={16} /><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#3B3A44'} onChange={(e) => onChange(e.target.value)} onBlur={(e) => { const c = e.target.value; if (![...INKS, ...own].some((x) => x.toLowerCase() === c.toLowerCase())) onOwn([...own, c].slice(-6)); }} /></label></div>;
}
