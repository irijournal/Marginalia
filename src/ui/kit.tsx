'use client';
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icons';
import { motifSvg, type MotifName } from '../art/motifs';
import type { Theme } from '../lib/themes';
import { holdBack } from '../lib/router';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export const ThemeCtx = createContext<Theme | null>(null);
export const useTheme = () => useContext(ThemeCtx)!;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; look?: 'solid' | 'line' | 'text' | 'hand'; small?: boolean };
export function Button({ icon, look = 'line', small, className, children, ...rest }: BtnProps) {
  return <button type="button" {...rest} className={cx('btn', 'btn-' + look, small && 'btn-small', className)}>{icon && <Icon name={icon} size={small ? 16 : 18} />}{children}</button>;
}
/** An icon on its own always has a name, for screen readers and for the hover label. */
export function IconButton({ icon, label, on, size = 20, className, side, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; on?: boolean; size?: number; side?: 'top' | 'left' | 'right' }) {
  return <button type="button" aria-label={label} aria-pressed={on} data-tip={label} data-side={side} {...rest} className={cx('ibtn', on && 'on', className)}><Icon name={icon} size={size} /></button>;
}

export function Field({ label, hint, children, inline }: { label: string; hint?: ReactNode; children: ReactNode; inline?: boolean }) {
  return <label className={cx('field-wrap', inline && 'field-inline')}><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx('field', className)} />;
export function TextArea({ className, grow = true, value, box, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { grow?: boolean; box?: React.RefObject<HTMLTextAreaElement | null> }) {
  const own = useRef<HTMLTextAreaElement>(null), r = box ?? own;
  useLayoutEffect(() => { const e = r.current; if (!e || !grow) return; e.style.height = 'auto'; e.style.height = e.scrollHeight + 4 + 'px'; }, [value, grow, r]);
  return <textarea ref={r} value={value} {...p} className={cx('field', className)} />;
}
export function Select<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { v: T; t: string }[] | readonly T[]; label?: string; className?: string }) {
  return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className={cx('field select', className)}>{(options as (T | { v: T; t: string })[]).map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.v} value={o.v}>{o.t}</option>))}</select>;
}
export function Slider({ label, value, min, max, step, onChange, show }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show?: (v: number) => string }) {
  return <label className="slider"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} /><output>{show ? show(value) : value}</output></label>;
}
export function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: ReactNode }) {
  return <label className="toggle"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><span className="tick" aria-hidden><Icon name="check" size={16} /></span><span>{label}{hint && <small>{hint}</small>}</span></label>;
}
/** A row of choices, one of which is always picked. */
export function Choice<T extends string>({ value, onChange, options, label, icons, small }: { value: T; onChange: (v: T) => void; options: { v: T; t: string; icon?: IconName }[]; label: string; icons?: boolean; small?: boolean }) {
  return <div role="radiogroup" aria-label={label} className={cx('choice', small && 'choice-small')}>{options.map((o) => <button key={o.v} type="button" role="radio" aria-checked={value === o.v} aria-label={icons ? o.t : undefined} data-tip={icons ? o.t : undefined} onClick={() => onChange(o.v)} className={cx(value === o.v && 'on')}>{o.icon && <Icon name={o.icon} size={18} />}{!icons && o.t}</button>)}</div>;
}
export function Chips({ items, value, onToggle, label }: { items: { v: string; t: string; n?: number }[]; value: string[]; onToggle: (v: string) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{items.map((i) => <button key={i.v} type="button" aria-pressed={value.includes(i.v)} className={cx('chip', value.includes(i.v) && 'on')} onClick={() => onToggle(i.v)}>{i.t}{i.n !== undefined && <span className="chip-n">{i.n}</span>}</button>)}</div>;
}
export function TagInput({ value, onChange, label, suggest = [] }: { value: string[]; onChange: (v: string[]) => void; label: string; suggest?: string[] }) {
  const [t, setT] = useState(''); const id = useId();
  const add = (s: string) => { const c = s.trim().replace(/^#/, ''); if (c && !value.includes(c)) onChange([...value, c]); setT(''); };
  return <div className="taginput">{value.map((v) => <span key={v} className="chip on">{v}<button type="button" aria-label={'Remove ' + v} onClick={() => onChange(value.filter((x) => x !== v))}><Icon name="close" size={12} /></button></span>)}<input list={id} aria-label={label} placeholder={value.length ? 'Add another' : label} value={t} onChange={(e) => { if (e.target.value.endsWith(',')) add(e.target.value.slice(0, -1)); else setT(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(t); } if (e.key === 'Backspace' && !t && value.length) onChange(value.slice(0, -1)); }} onBlur={() => t && add(t)} /><datalist id={id}>{suggest.filter((s) => !value.includes(s)).map((s) => <option key={s} value={s} />)}</datalist></div>;
}

/* ---------- sheets ---------- */
let locks = 0;
export function Sheet({ title, onClose, children, side = 'centre', wide, foot, plain, routed }: { title: string; onClose: () => void; children: ReactNode; side?: 'centre' | 'right' | 'left' | 'bottom'; wide?: boolean; foot?: ReactNode; plain?: boolean; /** it has an address of its own, so going back already closes it */ routed?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), outside = useRef(false); const close = useRef(onClose); close.current = onClose; const id = useId();
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null; locks++; document.documentElement.classList.add('has-sheet');
    const el = ref.current!; const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el; first.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { const all = document.querySelectorAll('.sheet'); if (all[all.length - 1] === el) { e.stopPropagation(); e.preventDefault(); close.current(); } }
      if (e.key === 'Tab') { const f = [...el.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled') && x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === el)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    document.addEventListener('keydown', key, true); const letGo = routed ? () => {} : holdBack(() => { close.current(); return true; });
    return () => { letGo(); document.removeEventListener('keydown', key, true); locks--; if (!locks) document.documentElement.classList.remove('has-sheet'); was?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className={cx('veil', 'veil-' + side)} onPointerDown={(e) => { outside.current = e.target === e.currentTarget; }} onClick={(e) => { if (outside.current && e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className={cx('sheet', 'sheet-' + side, wide && 'sheet-wide')}>
        <header className={cx('sheet-head', plain && 'sr-only')}><h2 id={id}>{title}</h2></header>
        <IconButton icon="close" label="Close" className="sheet-x" onClick={onClose} />
        <div className="sheet-body">{children}</div>
        {foot && <footer className="sheet-foot">{foot}</footer>}
      </div>
    </div>, document.body);
}

/** A small menu that opens beside whatever was pressed. */
export function Menu({ label, icon = 'dots', items, small, children }: { label: string; icon?: IconName; small?: boolean; children?: ReactNode; items: ({ t: string; icon?: IconName; go: () => void; danger?: boolean; on?: boolean } | null)[] }) {
  const [at, setAt] = useState<{ x: number; y: number; up: boolean } | null>(null); const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return; box.current?.querySelector<HTMLElement>('button')?.focus();
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setAt(null); };
    const key = (e: KeyboardEvent) => { const b = [...(box.current?.querySelectorAll<HTMLElement>('button') ?? [])], i = b.indexOf(document.activeElement as HTMLElement); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAt(null); btn.current?.focus(); } if (e.key === 'ArrowDown') { e.preventDefault(); b[(i + 1) % b.length]?.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); b[(i - 1 + b.length) % b.length]?.focus(); } if (e.key === 'Tab') setAt(null); };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', key, true); addEventListener('scroll', away, true);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true); removeEventListener('scroll', away, true); };
  }, [at]);
  const open = () => { if (at) return setAt(null); const r = btn.current!.getBoundingClientRect(), up = r.bottom + items.length * 40 > innerHeight - 12; setAt({ x: Math.min(innerWidth - 236, Math.max(8, r.right - 228)), y: up ? innerHeight - r.top + 6 : r.bottom + 6, up }); };
  return <>
    <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={!!at} aria-label={children ? undefined : label} data-tip={children || at ? undefined : label} className={children ? cx('btn btn-line', small && 'btn-small') : 'ibtn'} onClick={open}>{children ?? <Icon name={icon} size={small ? 18 : 20} />}</button>
    {at && createPortal(<div ref={box} role="menu" aria-label={label} className="menu" style={at.up ? { left: at.x, bottom: at.y } : { left: at.x, top: at.y }}>{items.map((i, k) => i ? <button key={k} type="button" role="menuitem" className={cx(i.danger && 'danger')} onClick={() => { setAt(null); i.go(); }}>{i.icon ? <Icon name={i.icon} size={17} /> : <span className="menu-gap" />}{i.t}{i.on && <Icon name="check" size={15} className="ml-auto" />}</button> : <hr key={k} />)}</div>, document.body)}
  </>;
}

/* ---------- little notices ---------- */
type Note = { id: number; text: ReactNode; act?: { t: string; go: () => void }; kind?: 'ok' | 'warn' };
let notes: Note[] = []; const nsubs = new Set<() => void>(); let nid = 0;
/** Says something once. Returns a way to take it back early. */
export function say(text: ReactNode, o: { act?: Note['act']; kind?: Note['kind']; ms?: number } = {}): () => void {
  const n = { id: ++nid, text, act: o.act, kind: o.kind }; notes = [...notes.slice(-1), n]; nsubs.forEach((f) => f());
  const off = () => { if (!notes.includes(n)) return; notes = notes.filter((x) => x !== n); nsubs.forEach((f) => f()); }; setTimeout(off, o.ms ?? (o.act ? 7000 : 3600)); return off;
}
const NO: Note[] = [];
export function Notices() {
  const list = useSyncExternalStore((f) => { nsubs.add(f); return () => { nsubs.delete(f); }; }, () => notes, () => NO);
  return <div className="notices" role="status" aria-live="polite">{list.map((n) => <div key={n.id} className={cx('notice', n.kind === 'warn' && 'notice-warn')}><span>{n.text}</span>{n.act && <button type="button" onClick={() => { n.act!.go(); notes = notes.filter((x) => x !== n); nsubs.forEach((f) => f()); }}>{n.act.t}</button>}</div>)}</div>;
}

/* ---------- pages ---------- */
/** Every room is a sheet of paper with a working margin down its left side. */
export function Page({ title, lead, margin, children, act, wide, marginLabel = 'Margin', className }: { title: ReactNode; lead?: ReactNode; margin?: ReactNode; children: ReactNode; act?: ReactNode; wide?: boolean; marginLabel?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return <article className={cx('page', wide && 'page-wide', !margin && 'page-bare', className)}>
    <div className="page-paper" aria-hidden />
    {margin && <aside className={cx('margin', open && 'open')} aria-label={marginLabel}><button type="button" className="margin-tab" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'up' : 'down'} size={16} />{marginLabel}</button><div className="margin-in">{margin}</div></aside>}
    <div className="text"><header className="page-head"><div><h1>{title}</h1>{lead && <p className="lead">{lead}</p>}</div>{act && <div className="page-act">{act}</div>}</header>{children}</div>
  </article>;
}
export function Motif({ name, size = 64, className, tilt = 0 }: { name: MotifName; size?: number; className?: string; tilt?: number }) {
  const t = useTheme();
  const html = useMemo(() => motifSvg(name, { a: t.seed.accent, b: t.seed.second, c: t.seed.lamp, paper: t.art.paper, ink: t.dark ? '#0d1330' : t.ui.ink }, { seed: name, size }), [name, size, t]);
  return <span className={cx('motif', className)} style={{ width: size, height: size, transform: tilt ? `rotate(${tilt}deg)` : undefined }} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />;
}
/** Nothing here yet: says so, and offers the one next step. */
export function Empty({ motif, title, children, act }: { motif: MotifName; title: string; children?: ReactNode; act?: ReactNode }) {
  return <div className="empty"><Motif name={motif} size={112} /><h2>{title}</h2>{children && <p>{children}</p>}{act && <div className="empty-act">{act}</div>}</div>;
}
export const Demo = ({ children = 'Sample' }: { children?: ReactNode }) => <span className="demo">{children}</span>;

export function useMedia(q: string): boolean {
  return useSyncExternalStore(useCallback((f) => { const m = matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]), () => matchMedia(q).matches, () => false);
}
export function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null); const [s, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => { const e = ref.current; if (!e) return; const read = () => set((o) => { const w = e.clientWidth, h = e.clientHeight; return o.w === w && o.h === h ? o : { w, h }; }); read(); const ro = new ResizeObserver(read); ro.observe(e); return () => ro.disconnect(); }, []);
  return [ref, s];
}
export function useKeys(map: Record<string, (e: KeyboardEvent) => void>, on = true) {
  const m = useRef(map); m.current = map;
  useEffect(() => {
    if (!on) return;
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; const typing = t?.closest?.('input,textarea,select,[contenteditable="true"]');
      const k = (e.metaKey || e.ctrlKey ? 'mod+' : '') + (e.shiftKey && e.key.length > 1 ? 'shift+' : '') + (e.key.length === 1 ? e.key.toLowerCase() : e.key);
      const kk = (e.metaKey || e.ctrlKey) && e.shiftKey ? 'mod+shift+' + e.key.toLowerCase() : k;
      const h = m.current[kk]; if (!h || (typing && !kk.startsWith('mod+') && k !== 'Escape') || document.documentElement.classList.contains('has-sheet')) return;
      h(e);
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, [on]);
}
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export function when(t: number): string {
  const d = new Date(t), now = new Date(), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 864e5);
  if (days === 0) return 'today'; if (days === 1) return 'yesterday'; if (days > 1 && days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}
export const mins = (s: number) => { const m = Math.round(s / 60); return m < 60 ? plural(m, 'minute') : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : plural(m / 60, 'hour'); };
