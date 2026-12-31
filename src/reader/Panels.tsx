'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { drop, get, patch, put, setPrefs, usePrefs } from '../lib/store';
import { go } from '../lib/router';
import { note } from '../lib/life';
import { BODY_FACES } from '../lib/themes';
import { isPage, type Id, type Mark, type Pos, type Stroke } from '../lib/types';
import { boxOf, drawStroke } from '../ink/strokes';
import { Icon } from '../ui/icons';
import { Button, Chips, Choice, Field, IconButton, Input, Motif, Select, Sheet, Slider, Toggle, cx, plural, say, useTheme } from '../ui/kit';
import { markColor, type Desk, type Engine, type Hit } from './desk';

const rank = (a: Mark['a']) => ('page' in a ? a.page * 1e9 : a.ch * 1e9 + a.b * 1e5 + a.o);
/** A thumbnail of some handwriting. */
export function InkThumb({ strokes, w = 120, h = 44, paper }: { strokes: Stroke[]; w?: number; h?: number; paper: string }) {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = r.current; if (!c) return; const q = Math.min(2, devicePixelRatio || 1); c.width = w * q; c.height = h * q; const g = c.getContext('2d')!, b = boxOf(strokes), k = Math.min((w - 6) / Math.max(1, b.x1 - b.x0), (h - 6) / Math.max(1, b.y1 - b.y0), 1); g.scale(q, q); g.translate(3 - b.x0 * k, h / 2 - ((b.y0 + b.y1) / 2) * k); g.scale(k, k); strokes.forEach((s) => drawStroke(g, s, paper)); }, [strokes, w, h, paper]);
  return <canvas ref={r} style={{ width: w, height: h }} aria-label="Handwriting" role="img" />;
}

/* ---------- finding your place ---------- */
export function Contents({ d, e, start }: { d: Desk; e: Engine; start: 'toc' | 'find' }) {
  const [tab, setTab] = useState<'toc' | 'marks' | 'saved' | 'find'>(start), on = useRef<HTMLButtonElement>(null), close = () => d.setPanel(null), to = (p: Pos, end?: { b: number; o: number }) => { close(); e.to(p, end); };
  useEffect(() => { on.current?.scrollIntoView({ block: 'center' }); }, [tab]);
  const saved = useMemo(() => d.marks.filter((m) => m.kind === 'bookmark').sort((a, b) => rank(a.a) - rank(b.a)), [d.marks]);
  return <Sheet title="Find your place" side="left" onClose={close}>
    <Choice small label="Look in" value={tab} onChange={setTab} options={[{ v: 'toc', t: 'Contents' }, { v: 'marks', t: 'My marks' }, { v: 'saved', t: 'Bookmarks' }, { v: 'find', t: 'Search' }]} />
    <div className="mt-3">
      {tab === 'toc' && (e.toc.length ? <ol className="toc">{e.toc.map((c, i) => <li key={i}><button ref={i === e.tocAt ? on : undefined} type="button" aria-current={i === e.tocAt || undefined} style={{ paddingLeft: `${0.5 + c.depth * 1}rem` }} onClick={() => to(c.pos)}>{c.title}</button></li>)}</ol> : <p className="text-soft">This file has no contents list. Search, or drag the slider at the foot of the page.</p>)}
      {tab === 'marks' && <MarkList d={d} to={to} />}
      {tab === 'saved' && (saved.length ? <ul className="toc">{saved.map((m) => <li key={m.id} className="flex items-center"><button type="button" className="flex-1" onClick={() => to(m.a as Pos)}><Icon name="bookmark" size={17} className="mr-2 inline-block text-accent" />{m.text}</button><IconButton icon="trash" label="Take this bookmark out" size={17} onClick={() => d.hist.run([m.id], () => drop('marks', m.id))} /></li>)}</ul> : <p className="text-soft">No bookmarks yet. Press the ribbon at the top of a page to leave one.</p>)}
      {tab === 'find' && <Find e={e} to={to} />}
    </div>
  </Sheet>;
}
function MarkList({ d, to }: { d: Desk; to: (p: Pos, end?: { b: number; o: number }) => void }) {
  const prefs = usePrefs(), theme = useTheme(), [only, setOnly] = useState<string[]>([]), marks = d.marks.filter((m) => m.kind !== 'bookmark').sort((a, b) => rank(a.a) - rank(b.a));
  const kinds = [...prefs.meanings.map((m) => ({ v: m.key, t: m.name, n: marks.filter((x) => x.meaning === m.key).length })), { v: ':note', t: 'Notes', n: marks.filter((x) => x.note).length }, { v: ':ink', t: 'Handwriting', n: marks.filter((x) => x.kind === 'ink').length }].filter((k) => k.n);
  const shown = marks.filter((m) => !only.length || only.some((k) => (k === ':note' ? m.note : k === ':ink' ? m.kind === 'ink' : m.meaning === k)));
  if (!marks.length) return <p className="text-soft">Nothing in the margins yet. Choose some words to mark them, or press the pencil and write anywhere.</p>;
  return <><Chips label="Show only" items={kinds} value={only} onToggle={(v) => setOnly(only.includes(v) ? only.filter((x) => x !== v) : [...only, v])} />
    <ul className="toc mt-3">{shown.map((m) => <li key={m.id}><button type="button" onClick={() => to(m.a as Pos, m.to)}><span className="mark-row" style={{ '--c': markColor(m) } as CSSProperties}><i /><span>{m.kind === 'ink' ? <InkThumb strokes={m.strokes ?? []} paper={theme.ui.paper} /> : <>{m.text && <span className="line-clamp-3">{m.text}</span>}{m.note && <span className="hand block text-[1.06rem]">{m.note}</span>}</>}{isPage(m.a as Pos) && <small className="text-soft">Page {(m.a as { page: number }).page}</small>}</span></span></button></li>)}</ul></>;
}
function Find({ e, to }: { e: Engine; to: (p: Pos, end?: { b: number; o: number }) => void }) {
  const [q, setQ] = useState(''), [hits, setHits] = useState<Hit[] | null>(null), [far, setFar] = useState(''), eng = useRef(e); eng.current = e;
  useEffect(() => { if (q.trim().length < 2) { setHits(null); return; } let off = false; const t = setTimeout(() => { setHits(null); void eng.current.find(q, (s) => { if (!off) setFar(s); }, () => off).then((h) => { if (!off) { setHits(h); setFar(''); } }); }, 220); return () => { off = true; clearTimeout(t); }; }, [q]);
  return <><Input data-autofocus type="search" enterKeyHint="search" aria-label="Search in this book" placeholder="A word or a phrase" value={q} onChange={(x) => setQ(x.target.value)} />
    <p className="my-2 text-soft" role="status">{hits ? (hits.length >= 200 ? 'More than 200 places. Try a longer phrase.' : hits.length ? plural(hits.length, 'place') : 'Those words are not in this book. Check the spelling, or try fewer of them.') : far}</p>
    <ul className="toc">{hits?.map((h, i) => <li key={i}><button type="button" onClick={() => to(h.pos, h.to)}><span className="block leading-snug">{h.text.slice(0, h.at)}<mark>{h.text.slice(h.at, h.at + h.len)}</mark>{h.text.slice(h.at + h.len)}</span><small className="text-soft">{h.where}</small></button></li>)}</ul></>;
}

/* ---------- how the page looks ---------- */
const PAPERS = [{ v: 'theme' as const, t: 'Room' }, { v: 'white' as const, t: 'White' }, { v: 'cream' as const, t: 'Cream' }, { v: 'sepia' as const, t: 'Sepia' }, { v: 'dark' as const, t: 'Dark' }];
const CHIP: Record<string, [string, string]> = { white: ['#FFFFFF', '#1B1B22'], cream: ['#FCF4DF', '#2A2320'], sepia: ['#F0DFBC', '#3F2A18'], dark: ['#171B2B', '#DDD8CB'] };
export function TypeSheet({ d, e, phone }: { d: Desk; e: Engine; phone: boolean }) {
  const r = d.reading, set = d.setReading, t = useTheme(), flow = e.kind === 'flow';
  return <Sheet title="How the page looks" side={phone ? 'centre' : 'right'} onClose={() => d.setPanel(null)}><div className="stack">
    <div className="papers" role="radiogroup" aria-label="Paper">{PAPERS.map((p) => { const [bg, ink] = CHIP[p.v] ?? [t.ui.paper, t.ui.ink]; return <button key={p.v} type="button" role="radio" aria-checked={r.paper === p.v} className={cx(r.paper === p.v && 'on')} style={{ background: bg, color: ink }} onClick={() => set({ paper: p.v })}>{p.t}</button>; })}</div>
    <Field label="Moving through the book"><Choice small label="Moving through the book" value={r.flow} onChange={(f) => set({ flow: f })} options={[{ v: 'pages', t: 'Turn pages', icon: 'read' }, { v: 'scroll', t: 'Scroll', icon: 'down' }]} /></Field>
    {flow && <>
      <div className="sizer"><button type="button" aria-label="Smaller letters" disabled={r.size <= 13} onClick={() => set({ size: Math.max(13, r.size - 1) })}><span className="text-[1rem]">A</span></button><output aria-live="polite">{r.size}</output><button type="button" aria-label="Larger letters" disabled={r.size >= 36} onClick={() => set({ size: Math.min(36, r.size + 1) })}><span className="text-[1.7rem]">A</span></button></div>
      <Field label="Typeface"><Select value={r.face} onChange={(face) => set({ face })} options={BODY_FACES.map((f) => ({ v: f, t: f === 'OpenDyslexic' ? 'OpenDyslexic, for dyslexic readers' : f === 'Atkinson Hyperlegible' ? 'Atkinson Hyperlegible, very clear' : f }))} /></Field>
      <Slider label="Line spacing" min={1.25} max={2.2} step={0.05} value={r.lead} onChange={(lead) => set({ lead })} show={(v) => v.toFixed(2)} />
      {!phone && <Slider label="Line length" min={22} max={44} step={1} value={r.width} onChange={(width) => set({ width })} />}
    </>}
    {e.zoom && <Slider label="How close" min={1} max={e.zoom.max} step={0.05} value={e.zoom.z} onChange={e.zoom.set} show={(v) => Math.round(v * 100) + '%'} />}
    {!phone && r.flow !== 'scroll' && <Field label="Pages side by side"><Choice small label="Pages side by side" value={r.spread} onChange={(spread) => set({ spread })} options={[{ v: 'auto', t: 'When there is room' }, { v: 'one', t: 'One' }, { v: 'two', t: 'Two' }]} /></Field>}
    <Field label="My marks"><Choice small label="My marks" value={d.view} onChange={(v) => { d.setView(v); if (v === 'writing') d.setPanel(null); }} options={[{ v: 'original', t: 'Hidden' }, { v: 'annotated', t: 'Shown' }, { v: 'writing', t: 'Writing' }]} /></Field>
    <div className="grid sm:grid-cols-2">
      {!phone && <><Toggle label="Wide left margin" on={r.left} onChange={(left) => set({ left })} /><Toggle label="Wide right margin" on={r.right} onChange={(right) => set({ right })} /></>}
      {flow && <>{r.flow !== 'scroll' && <Toggle label="Reading guide" hint="Shows four lines at a time." on={r.ruler} onChange={(ruler) => set({ ruler })} />}<Toggle label="Even right edge" on={r.justify} onChange={(justify) => set({ justify })} /></>}
      {!flow && phone && <Toggle label="Trim the white edges" hint="Makes the words as large as the screen allows." on={r.trim !== false} onChange={(trim) => set({ trim })} />}<Toggle label="Page numbers" on={r.pageNumbers} onChange={(pageNumbers) => set({ pageNumbers })} />{r.flow !== 'scroll' && <Toggle label="Pages turn" hint="Lifts each sheet away." on={r.turn} onChange={(turn) => set({ turn })} />}
    </div>
  </div></Sheet>;
}

/* ---------- a short sitting ---------- */
const SPANS = [5, 10, 15, 25, 45];
export function SessionSheet({ d }: { d: Desk }) {
  const s = usePrefs().session, [own, setOwn] = useState(!SPANS.includes(s.mins)), left = d.plan && d.live.current ? Math.max(0, Math.ceil(d.plan.mins - (d.live.current.secs - d.plan.from) / 60)) : 0, close = () => d.setPanel(null);
  return <Sheet title="Read for a little while" onClose={close} foot={d.plan ? <Button look="solid" onClick={() => { d.setPlan(null); close(); }}>Put the candle out</Button> : <Button look="solid" onClick={() => { d.setPlan({ mins: s.mins, from: d.live.current?.secs ?? 0 }); d.setBars(false); close(); }}>Light the candle</Button>}>
    {d.plan ? <p>About {plural(left, 'minute')} of candle left. You can stop whenever you like.</p> : <div className="stack">
      <p className="text-soft">A small candle burns down in the corner. When it is out you will hear about it once, quietly, and you can stop or carry on.</p>
      <div className="spans" role="radiogroup" aria-label="How long">{SPANS.map((m) => <button key={m} type="button" role="radio" aria-checked={!own && s.mins === m} className={cx(!own && s.mins === m && 'on')} onClick={() => { setOwn(false); setPrefs({ session: { ...s, mins: m } }); }}><b>{m}</b>minutes</button>)}<button type="button" role="radio" aria-checked={own} className={cx(own && 'on')} onClick={() => setOwn(true)}><b>?</b>my own</button></div>
      {own && <Slider label="Minutes" min={2} max={120} step={1} value={s.mins} onChange={(mins) => setPrefs({ session: { ...s, mins } })} />}
      <Toggle label="A soft bell at the end" on={s.chime} onChange={(chime) => setPrefs({ session: { ...s, chime } })} />
    </div>}
  </Sheet>;
}
export function chime() { try { const A = window.AudioContext, c = new A(), t = c.currentTime; [[523.25, 0], [659.25, 0.18]].forEach(([f, at]) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(0.12, t + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + at + 2.2); o.connect(g).connect(c.destination); o.start(t + at); o.stop(t + at + 2.3); }); setTimeout(() => void c.close(), 3200); } catch { /* silence is fine */ } }

/* ---------- the last page ---------- */
export function EndSheet({ d }: { d: Desk }) {
  const b = d.book, [last, setLast] = useState(''), done = b.state === 'completed', close = () => d.setPanel(null);
  const keep = () => { if (last.trim()) { put('pages', { book: b.id, title: 'On finishing', section: 'Reflections', paper: 'ruled', body: last.trim(), strokes: [], order: Date.now() }); note('note', b.id); } };
  const finish = () => { keep(); if (!done) { patch('books', b.id, { state: 'completed', progress: 1, finishedAt: Date.now() }); note('finish', b.id); if (!get('earned', 'stamp' + b.id)) put('earned', { id: 'stamp' + b.id, kind: 'stamp', key: b.id }); } close(); go('town'); say(`${b.title} has flowers in its windows now.`); };
  return <Sheet title="That was the last page" onClose={() => { keep(); close(); }} foot={<><Button onClick={() => { keep(); close(); }}>Stay here</Button><Button look="solid" onClick={finish}>{done ? 'Back to the town' : 'Mark as finished'}</Button></>}>
    <div className="grid justify-items-center gap-3 text-center"><Motif name="sprig" size={92} /><p className="text-lg">You have reached the end of {b.title}.</p></div>
    <Field label="One thing to remember, if you like"><textarea className="field hand !text-[1.2rem]" value={last} onChange={(e) => setLast(e.target.value)} placeholder="It goes in this book’s notebook." /></Field>
  </Sheet>;
}

/* ---------- taking pages with you ---------- */
export function ExportSheet({ d, e }: { d: Desk; e: Engine }) {
  const [busy, setBusy] = useState(''), n = d.marks.filter((m) => m.kind !== 'bookmark').length, close = () => d.setPanel(null);
  const run = async (how: 'png' | 'pdf' | 'all') => { setBusy(how === 'png' ? 'Making a picture of this page…' : 'Gathering your pages…'); try { await e.exportAs(how, setBusy); close(); say('Saved.'); } catch (x) { say(x instanceof Error && x.message ? x.message : 'That could not be saved here. Try one page at a time.', { kind: 'warn' }); } setBusy(''); };
  return <Sheet title="Take pages with you" onClose={close}><div className="stack">
    <button type="button" className="take" disabled={!!busy} onClick={() => void run('png')}><Icon name="read" size={26} /><span><b>This page as a picture</b><small>With everything in its margins.</small></span></button>
    <button type="button" className="take" disabled={!!busy || !n} onClick={() => void run('pdf')}><Icon name="layers" size={26} /><span><b>Every page I marked, as a PDF</b><small>{n ? `${plural(n, 'mark')} across the book. The original file is not changed.` : 'There are no marks in this book yet.'}</small></span></button>
    {e.kind === 'pdf' && <button type="button" className="take" disabled={!!busy || !n} onClick={() => void run('all')}><Icon name="download" size={26} /><span><b>The whole PDF, with my marks on it</b><small>A new copy. Its words can still be searched and copied.</small></span></button>}
    <p className="min-h-6 text-soft" role="status">{busy}</p>
  </div></Sheet>;
}
export type { Id };
