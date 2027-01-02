'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { all, drop, getPrefs, patch, put, setPrefs, uid, useAll, useOne, usePrefs } from '../lib/store';
import { go, holdBack, leave as goBack } from '../lib/router';
import { note, startSession } from '../lib/life';
import { addBook } from '../lib/books';
import { copyText, openLink } from '../lib/platform';
import type { Poem, RangeStyle } from '../lib/types';
import { slugOf } from '../data/poets';
import { drawRange, isUnder, lines as join, type R } from '../ink/marks';
import { wholeWords } from '../reader/layout';
import { canSpeak, useVoice, type At, type Line, type Reel } from '../reader/voice';
import { guessMotif } from '../lib/design';
import { openFig } from '../ui/figstate';
import { Icon } from '../ui/icons';
import { Button, Choice, Empty, Field, IconButton, Input, Menu, Motif, Page, Sheet, Slider, TagInput, TextArea, Toggle, cx, say, useKeys, useMedia, useTheme, when } from '../ui/kit';
import { poemFlow } from './AddBooks';
import { LexicalPanel } from '../reader/LexicalPanel';

export const LISTS = ['Love', 'Grief', 'Nature', 'Political', 'Mysticism', 'Feminist', 'Existentialism', 'Favourite lines', 'Poems to memorise'];
const FACES = ['IM Fell Double Pica', 'EB Garamond', 'Alegreya', 'Literata', 'Goudy Bookletter 1911', 'Atkinson Hyperlegible', 'OpenDyslexic'];
const WORDS = { reading: 'What I think it means', response: 'What it did to me', question: 'A question' } as const;
type Spot = { a: { l: number; o: number }; b: { l: number; o: number }; mark?: number };
type Mode = 'read' | 'compare' | 'learn';

/** Lines are spoken, and lit, in the breaths the poem itself marks: up to a pause, never more than three lines. */
export function breaths(ls: string[]): [number, number][] {
  const out: [number, number][] = []; let a = -1; ls.forEach((l, i) => { if (!l.trim()) { if (a >= 0) out.push([a, i - 1]); a = -1; return; } if (a < 0) a = i; if (i - a >= 2 || /[.,;:!?…—।॥]["'”’)]*\s*$/.test(l) || i === ls.length - 1) { out.push([a, i]); a = -1; } }); return out;
}
/** The number a line has when blank lines are left out, as a printed edition would count it. */
const numbered = (ls: string[]) => { let n = 0; return ls.map((l) => (l.trim() ? ++n : 0)); };
const textOf = (p: Poem, s: Spot) => (s.a.l === s.b.l ? p.lines[s.a.l].slice(s.a.o, s.b.o) : [p.lines[s.a.l].slice(s.a.o), ...p.lines.slice(s.a.l + 1, s.b.l), p.lines[s.b.l].slice(0, s.b.o)].join('\n')).trim();
const whereOf = (p: Poem, s: Spot) => { const n = numbered(p.lines), a = n[s.a.l], b = n[s.b.l]; return a === b ? `line ${a}` : `lines ${a} to ${b}`; };

export function PoemView({ id }: { id: string }) {
  const p = useOne('poems', id), prefs = usePrefs(), look = prefs.poetry, phone = useMedia('(max-width: 759px)'), theme = useTheme(), [mode, setMode] = useState<Mode>('read'), [pick, setPick] = useState<Spot | null>(null), [explore, setExplore] = useState(false), [panel, setPanel] = useState<'type' | 'respond' | 'edit' | 'sound' | null>(null), [bars, setBars] = useState(true), [beat, setBeat] = useState(0), [lit, setLit] = useState<[number, number] | null>(null), [answer, setAnswer] = useState<Spot | null>(null);
  const body = useRef<HTMLDivElement>(null), room = useRef<HTMLDivElement>(null), groups = useMemo(() => breaths(p?.lines ?? []), [p?.lines]), nums = useMemo(() => numbered(p?.lines ?? []), [p?.lines]), focus = look.focus && mode === 'read';

  useEffect(() => { if (!p) return; const s = startSession({ poem: id, mode: 'read' }), t = setTimeout(() => { const was = p.last ?? 0; patch('poems', id, { last: Date.now() }); if (Date.now() - was > 12 * 36e5) note('poem', undefined, p.lists[0]); }, 6000); room.current?.scrollTo({ top: 0 }); setBeat(0); setMode('read'); setPick(null); return () => { clearTimeout(t); s.end(); }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id, !p]);
  const show = useCallback((g: [number, number] | null) => { if (!g) return; const el = body.current?.querySelector<HTMLElement>(`[data-l="${g[0]}"]`), end = body.current?.querySelector<HTMLElement>(`[data-l="${g[1]}"]`), r = room.current; if (!el || !end || !r) return; const top = el.getBoundingClientRect().top, bottom = end.getBoundingClientRect().bottom, want = r.clientHeight * 0.42; r.scrollBy({ top: (top + bottom) / 2 - want, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches || getPrefs().look.motion === 'calm' ? 'auto' : 'smooth' }); }, []);

  const reel = useMemo((): Reel => {
    const make = (g: [number, number]): Line => ({ text: p!.lines.slice(g[0], g[1] + 1).join(' ').replace(/\s+/g, ' ').trim(), from: { ch: 0, b: g[0], o: 0 }, to: { ch: 0, b: g[1], o: 1 } });
    return { first: { ch: 0, b: 0, o: 0 }, lang: p?.lang, line: async (q: At) => { const g = groups.find(([a]) => a > q.b || (a === q.b && !q.o)); return g ? make(g) : null; }, before: async (q: At) => { const g = groups.filter(([a]) => a < q.b).pop(); return g ? make(g) : null; }, show: (l) => { const g = l ? ([l.from.b, l.to.b] as [number, number]) : null; setLit(g); show(g); }, keep: () => {} };
  }, [p, groups, show]);
  const voice = useVoice(reel), [listening, setListening] = useState(false);

  const step = useCallback((d: 1 | -1) => setBeat((b) => { const n = Math.max(0, Math.min(groups.length - 1, b + d)); show(groups[n]); return n; }), [groups, show]);
  const setFocus = (on: boolean) => { setPrefs((q) => ({ poetry: { ...q.poetry, focus: on } })); if (on) { setMode('read'); setBeat(0); setBars(false); requestAnimationFrame(() => show(groups[0])); } else setBars(true); };
  const letGo = () => { getSelection()?.removeAllRanges(); setPick(null); setExplore(false); };
  const leave = () => { voice.stop(); goBack('poetry'); };
  const back = useRef<() => boolean>(() => false); back.current = () => { if (pick) { letGo(); return true; } if (listening) { hush(); return true; } if (focus && !bars) { setFocus(false); return true; } if (mode !== 'read') { setMode('read'); return true; } return false; };
  useEffect(() => holdBack(() => back.current()), []);
  useKeys({ Escape: () => { if (pick) letGo(); else if (focus) setFocus(false); else if (mode !== 'read') setMode('read'); else leave(); }, ArrowDown: (e) => { if (focus) { e.preventDefault(); step(1); } }, ArrowUp: (e) => { if (focus) { e.preventDefault(); step(-1); } }, ' ': (e) => { if (focus) { e.preventDefault(); step(1); } }, a: () => setPanel('type'), r: () => setPanel('respond') });

  /* ----- choosing words: hold and drag as usual, or just tap one ----- */
  useEffect(() => {
    if (mode !== 'read') return; let t: ReturnType<typeof setTimeout>;
    const read = () => { const s = getSelection(), el = body.current; if (!s || s.isCollapsed || !s.rangeCount || !el) return; const r = s.getRangeAt(0), at = (n: Node, o: number) => { const l = (n.nodeType === 3 ? n.parentElement : (n as Element))?.closest<HTMLElement>('[data-l]'); return l && el.contains(l) ? { l: +l.dataset.l!, o: n.nodeType === 3 ? o : o ? l.textContent!.length : 0 } : null; }; const a = at(r.startContainer, r.startOffset), b = at(r.endContainer, r.endOffset) ?? (a && { l: a.l, o: p!.lines[a.l].length }); if (!a || !b) return; const [x] = wholeWords(p!.lines[a.l], a.o, Math.min(p!.lines[a.l].length, a.o + 1)), [, y] = b.o ? wholeWords(p!.lines[b.l], b.o - 1, b.o) : [0, 0], spot = { a: { l: a.l, o: x }, b: { l: b.l, o: y } }; if (textOf(p!, spot)) setPick(spot); };
    const on = () => { clearTimeout(t); t = setTimeout(read, 160); }; document.addEventListener('selectionchange', on); return () => { clearTimeout(t); document.removeEventListener('selectionchange', on); };
  }, [p, mode]);
  const tap = (e: React.MouseEvent) => {
    if (mode !== 'read' || (e.target as Element).closest('button,a,audio,input,textarea')) return; const s = getSelection(); if (s && !s.isCollapsed) return; if (focus) { step(e.clientY < innerHeight * 0.25 ? -1 : 1); return; } if (pick) { letGo(); return; }
    const l = (e.target as Element).closest<HTMLElement>('[data-l]'), at = l && caret(e.clientX, e.clientY); if (!l || !at || !l.contains(at.n)) return; const i = +l.dataset.l!, line = p!.lines[i], hit = p!.marks.findIndex((m) => m.line === i && at.o >= m.from && at.o <= m.to); if (hit >= 0) { const m = p!.marks[hit]; setPick({ a: { l: i, o: m.from }, b: { l: i, o: m.to }, mark: hit }); return; }
    const box = l.getBoundingClientRect(); void box; const [a, z] = wholeWords(line, Math.min(at.o, line.length - 1), Math.min(at.o + 1, line.length)); if (/[\p{L}\p{N}]/u.test(line.slice(a, z)) && near(l, a, z, e.clientX, e.clientY)) setPick({ a: { l: i, o: a }, b: { l: i, o: z } });
  };
  const scroll = useRef({ y: 0, t: 0 }); const onScroll = () => { const y = room.current?.scrollTop ?? 0, d = y - scroll.current.y; if (Math.abs(d) < 12) return; scroll.current.y = y; if (!focus && !listening) setBars(d < 0 || y < 40); };

  if (!p) return <Page title="Poetry room"><Empty motif="swallow" title="This poem has flown" act={<Button look="solid" icon="poetry" onClick={() => go('poetry')}>See the other poems</Button>}>It may have been taken out, or it lives on another device.</Empty></Page>;
  const versions = [{ by: p.translator ? `Translated by ${p.translator}` : p.original || p.also?.length ? (p.original ? 'As it stands here' : p.lang ? 'The original' : p.poet) : p.poet, lines: p.lines, lang: p.lang }, ...(p.original ? [{ by: `The ${p.original.lang}`, lines: p.original.lines, lang: undefined }] : []), ...(p.also ?? []).map((v) => ({ ...v, lang: undefined }))];
  const face = { '--pf': `"${look.face}"`, '--ps': `${look.size}px`, '--pl': String(look.lead) } as CSSProperties, motif = guessMotif(p.title + ' ' + p.lines.slice(0, 4).join(' '), p.poet, 'poetry', p.id);
  const mark = (style: RangeStyle, color: string) => { const s = pick!; setPrefs((q) => ({ ink: { ...q.ink, meaning: q.meanings.find((m) => m.color === color)?.key ?? q.ink.meaning } }), true); poemStyle = style; if (s.mark !== undefined) { patch('poems', id, { marks: p.marks.map((m, i) => (i === s.mark ? { ...m, style, color } : m)) }); return; } const add: Poem['marks'] = []; for (let l = s.a.l; l <= s.b.l; l++) { const x = p.lines[l]; if (!x.trim()) continue; const from = l === s.a.l ? s.a.o : x.length - x.trimStart().length, to = l === s.b.l ? s.b.o : x.trimEnd().length; if (to > from) add.push({ line: l, from, to, style: s.a.l !== s.b.l && style === 'circle' ? 'underline' : style, color }); } patch('poems', id, { marks: [...p.marks, ...add] }); note('mark', undefined, p.lists[0]); letGo(); };
  const keep = () => { const text = textOf(p, pick!), same = all('quotes').find((q) => q.poem === id && q.text === text); if (!same) { put('quotes', { poem: id, text, title: p.title, author: p.poet, year: p.year, where: whereOf(p, pick!), tags: [], lists: ['Favourite lines'], color: '', url: p.source.url }); note('quote', undefined, p.lists[0]); } letGo(); say(same ? 'You already keep these lines.' : 'Kept with your favourite lines.', { act: { t: 'See them', go: () => go('collected') } }); };
  const copy = async (whole: boolean) => { const ok = await copyText(whole ? `${p.title}\n${p.poet}\n\n${p.lines.join('\n')}` : `${textOf(p, pick!)}\n${p.poet}, “${p.title}”, ${whereOf(p, pick!)}`); if (!whole) letGo(); say(ok ? 'Copied.' : 'Copying was not allowed here.'); };
  const desk = async () => { const had = all('books').find((b) => b.source.ref === 'poem ' + id); const b = had ?? (await addBook({ title: p.title, author: p.poet, year: p.year, kind: 'poem', format: 'text', language: p.lang, tags: [], shelves: ['Poems I write on'], pos: { ch: 0, b: 0, o: 0 }, source: { kind: p.source.kind === 'anthology' ? 'sample' : p.source.kind, url: p.source.url, ref: 'poem ' + id } }, { flow: poemFlow(p.title, p.lines) })); if (!had) say('It has a page of its own on your desk now, and a little house in the Poetry Quarter.'); go({ room: 'read', id: b.id }); };
  const listen = () => { setListening(true); setMode('read'); if (focus) setFocus(false); setBars(false); voice.play(); }, hush = () => { voice.stop(); setListening(false); setLit(null); setBars(true); };
  const on = listening ? lit : focus ? groups[beat] : null;

  return <div className={cx('poem-room', phone ? 'is-phone' : 'is-desk', theme.dark && 'is-dark')} style={face}>
    <header className="poem-bar" data-off={!bars || undefined} inert={!bars}>
      <IconButton icon="back" label="Back to the poetry room" onClick={leave} /><span className="bar-title"><b>{p.title}</b><span>{p.poet}</span></span>
      <IconButton icon="heart" label={p.fav ? 'Take out of favourites' : 'Add to favourites'} on={!!p.fav} onClick={() => patch('poems', id, { fav: !p.fav })} />
      <Menu label="More" items={[{ t: 'Learn it by heart', icon: 'star', go: () => setMode('learn') }, { t: versions.length > 1 ? 'Compare translations' : 'Add another version', icon: 'two', go: () => setMode('compare') }, { t: 'Write on it by hand', icon: 'pencil', go: () => void desk() }, getPrefs().fig.on ? { t: 'Ask Fig about it', icon: 'club', go: () => openFig({ poem: p.id }) } : null, { t: p.recording ? 'The recording' : 'Add a recording', icon: 'speaker', go: () => setPanel('sound') }, null, { t: 'Collections and details', icon: 'edit', go: () => setPanel('edit') }, { t: 'Copy the poem', icon: 'copy', go: () => void copy(true) }]} />
    </header>
    <div ref={room} className="poem-scroll" onScroll={onScroll} onClick={tap}>
      {mode === 'read' && <article className={cx('poem', look.align === 'centre' && 'is-centred', on && 'has-focus', look.numbers && 'has-numbers')}>
        <header className="poem-head"><Motif name={motif} size={phone ? 74 : 92} /><h1>{p.title}</h1><p><button type="button" className="link" onClick={() => go({ room: 'poetry', id: 'poet', sub: slugOf(p.poet) })}>{p.poet}</button>{p.year && <span>, {p.year}</span>}</p>{p.translator && <p className="text-soft">Translated by {p.translator}</p>}</header>
        <div ref={body} className="poem-lines" lang={p.lang}><PoemMarks p={p} box={body} pick={pick} dep={`${look.face}${look.size}${look.lead}${look.align}${look.numbers}${phone}`} />
          {p.lines.map((l, i) => (l.trim() ? <p key={i} data-l={i} className={cx('pl', on && (i < on[0] || i > on[1]) && 'far')} data-n={look.numbers && nums[i] % 5 === 0 ? nums[i] : undefined}>{l}</p> : <div key={i} className="gap" />))}</div>
        {!focus && !listening && <Below p={p} onRespond={() => { setAnswer(null); setPanel('respond'); }} />}
      </article>}
      {mode === 'compare' && <Compare p={p} versions={versions} onDone={() => setMode('read')} />}
      {mode === 'learn' && <Learn p={p} onDone={() => setMode('read')} />}
    </div>
    {focus && !bars && <div className="poem-focus"><IconButton icon="up" label="The lines before" onClick={() => step(-1)} disabled={!beat} /><span className="hand">Tap for the next lines</span><Button small onClick={() => setFocus(false)}>See it whole</Button></div>}
    {mode === 'read' && !focus && !listening && !pick && <footer className="poem-foot" data-off={!bars || undefined} inert={!bars}>
      <button type="button" onClick={() => setPanel('type')}><Icon name="type" size={23} />Text</button><button type="button" onClick={() => setFocus(true)}><Icon name="quiet" size={23} />Slowly</button><button type="button" className="main" onClick={() => { setAnswer(null); setPanel('respond'); }}><Icon name="pen" size={23} />Respond</button>{canSpeak() && <button type="button" onClick={listen}><Icon name="speaker" size={23} />Listen</button>}<button type="button" onClick={() => setMode('learn')}><Icon name="star" size={23} />Learn</button>
    </footer>}
    {listening && <div className="listen" role="toolbar" aria-label="Reading aloud">{voice.state === 'failed' && <p className="listen-ask">This device has no voice for this poem yet. Add one in its text-to-speech settings, then press play.</p>}<div className="listen-row"><IconButton icon="rewind" label="Back" side="top" onClick={() => void voice.skip(-1)} /><button type="button" className="listen-play" aria-label={voice.state === 'speaking' ? 'Pause' : 'Read aloud'} onClick={voice.state === 'speaking' ? voice.pause : voice.play}><Icon name={voice.state === 'speaking' ? 'pause' : 'play'} size={28} /></button><IconButton icon="skip" label="On" side="top" onClick={() => void voice.skip(1)} /><IconButton icon="close" label="Stop listening" side="top" onClick={hush} /></div></div>}
    {pick && <div className="pick pick-dock poem-pick" role="toolbar" aria-label="These words" onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input,select,textarea')) e.preventDefault(); }}>
      <div className="pick-row">{prefs.meanings.map((m) => <button key={m.key} type="button" className={cx('dot', (pick.mark !== undefined ? p.marks[pick.mark]?.color === m.color : prefs.ink.meaning === m.key) && 'on')} style={{ '--c': m.color } as CSSProperties} aria-label={m.name} data-tip={m.name} data-side="top" onClick={() => mark(pick.mark !== undefined ? p.marks[pick.mark].style : poemStyle, m.color)}><i /></button>)}</div>
      <div className="pick-row pick-acts">{([['circle', 'circle', 'Circle'], ['underline', 'underline', 'Underline'], ['highlight', 'highlighter', 'Colour']] as const).map(([s, i, t]) => <button key={s} type="button" onClick={() => mark(s, pick.mark !== undefined ? p.marks[pick.mark].color : colourNow())}><Icon name={i} size={21} />{t}</button>)}<button type="button" onClick={keep}><Icon name="quote" size={21} />Keep</button>{pick.mark !== undefined ? <button type="button" onClick={() => { patch('poems', id, { marks: p.marks.filter((_, i) => i !== pick.mark) }); letGo(); }}><Icon name="trash" size={21} />Rub out</button> : <button type="button" onClick={() => { setAnswer(pick); letGo(); setPanel('respond'); }}><Icon name="pen" size={21} />Respond</button>}<button type="button" onClick={() => setExplore(!explore)} aria-expanded={explore}><Icon name="search" size={21} />Explore</button><button type="button" onClick={() => void copy(false)}><Icon name="copy" size={21} />Copy</button></div>
      {explore && <LexicalPanel key={textOf(p, pick)} context={p.lines.slice(Math.max(0, pick.a.l - 1), Math.min(p.lines.length, pick.b.l + 2)).join(' ')} initial={textOf(p, pick).trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').slice(0, 64)} />}
    </div>}
    {panel === 'type' && <Sheet title="How the poem looks" side={phone ? 'bottom' : 'centre'} onClose={() => setPanel(null)}><TypeForm /></Sheet>}
    {panel === 'respond' && <Respond p={p} spot={answer} onClose={() => { setPanel(null); setAnswer(null); }} />}
    {panel === 'edit' && <Edit p={p} onClose={() => setPanel(null)} />}
    {panel === 'sound' && <Sound p={p} onClose={() => setPanel(null)} />}
  </div>;
}
let poemStyle: RangeStyle = 'circle';
const colourNow = () => { const q = getPrefs(); return (q.meanings.find((m) => m.key === q.ink.meaning) ?? q.meanings[0]).color; };
type CaretDoc = { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
function caret(x: number, y: number): { n: Node; o: number } | null { const d = document as unknown as CaretDoc, a = d.caretPositionFromPoint?.(x, y); if (a) return { n: a.offsetNode, o: a.offset }; const r = d.caretRangeFromPoint?.(x, y); return r ? { n: r.startContainer, o: r.startOffset } : null; }
function rectsIn(l: HTMLElement, from: number, to: number): DOMRect[] { const t = l.firstChild as Text | null; if (!t || t.nodeType !== 3) return []; const r = document.createRange(); r.setStart(t, Math.min(from, t.length)); r.setEnd(t, Math.min(to, t.length)); return [...r.getClientRects()]; }
const near = (l: HTMLElement, a: number, z: number, x: number, y: number) => rectsIn(l, a, z).some((r) => x > r.left - 10 && x < r.right + 10 && y > r.top - 8 && y < r.bottom + 8);

/** Rings and underlines, drawn afresh wherever the words have moved to. */
function PoemMarks({ p, box, pick, dep }: { p: Poem; box: RefObject<HTMLDivElement | null>; pick: Spot | null; dep: string }) {
  const c = useRef<HTMLCanvasElement>(null), t = useTheme(), M = 18, [size, bump] = useState(0);
  useEffect(() => { const e = box.current; if (!e) return; const ro = new ResizeObserver(() => bump((n) => n + 1)); ro.observe(e); void document.fonts?.ready.then(() => bump((n) => n + 1)); return () => ro.disconnect(); }, [box]);
  useLayoutEffect(() => {
    const e = box.current, cv = c.current; if (!e || !cv) return; const b = e.getBoundingClientRect(), w = b.width + M * 2, h = b.height + M * 2, d = Math.min(2, devicePixelRatio || 1, Math.sqrt(9e6 / (w * h))); cv.width = w * d; cv.height = h * d; cv.style.width = w + 'px'; cv.style.height = h + 'px'; const g = cv.getContext('2d')!; g.scale(d, d); g.translate(M, M);
    const draw = (line: number, from: number, to: number, style: RangeStyle, color: string, seed: string) => { const l = e.querySelector<HTMLElement>(`[data-l="${line}"]`); if (!l) return; const rs = join(rectsIn(l, from, to).map((r): R => ({ x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }))); drawRange(g, style, rs.map((r) => ({ ...r, y: r.y + r.h * 0.06, h: r.h * 0.88 })), color, seed, Math.max(1, parseFloat(getComputedStyle(l).fontSize) / 19), t.ui.paper, t.dark); };
    for (const m of [...p.marks].sort((a, z) => +isUnder(z.style) - +isUnder(a.style))) draw(m.line, m.from, m.to, m.style, m.color, `${p.id}${m.line}.${m.from}`);
    if (pick && pick.mark === undefined) for (let l = pick.a.l; l <= pick.b.l; l++) if (p.lines[l].trim()) draw(l, l === pick.a.l ? pick.a.o : 0, l === pick.b.l ? pick.b.o : p.lines[l].length, 'highlight', t.ui.lamp, 'pick');
  }, [p, box, pick, dep, t, size]);
  return <canvas ref={c} className="poem-ink" aria-hidden />;
}

/* ---------- your side of the page ---------- */
function Below({ p, onRespond }: { p: Poem; onRespond: () => void }) {
  const kept = useAll('quotes').filter((q) => q.poem === p.id);
  return <footer className="poem-below">
    {p.about && <p className="poem-about">{p.about}</p>}
    {p.recording && <Player url={p.recording} />}
    {(p.responses.length > 0 || kept.length > 0) && <section aria-label="Your side of the page"><h2>Your side of the page</h2>
      <ul>{[...p.responses].sort((a, b) => a.at - b.at).map((r) => <li key={r.id} className={cx('answer', 'is-' + r.kind)}>{r.words && <q>{r.words.replace(/\n/g, ' / ')}</q>}<p>{r.text}</p><small>{WORDS[r.kind]}, {when(r.at)} <button type="button" className="link" onClick={() => { patch('poems', p.id, { responses: p.responses.filter((x) => x.id !== r.id) }); say('Taken away.', { act: { t: 'Undo', go: () => patch('poems', p.id, { responses: p.responses }) } }); }}>Remove</button></small></li>)}
        {kept.map((q) => <li key={q.id} className="answer"><q>{q.text.replace(/\n/g, ' / ')}</q><small><button type="button" className="link" onClick={() => go({ room: 'collected', id: q.id })}>Kept, {q.where}</button></small></li>)}</ul></section>}
    <Button icon="pen" onClick={onRespond}>{p.responses.length ? 'Say something more' : 'Say something back'}</Button>
    <p className="poem-source">{p.source.url ? <a className="link" href={p.source.url} target="_blank" rel="noopener noreferrer">From {p.source.name || 'the web'}</a> : p.source.kind === 'anthology' ? 'In the public domain, from the bundled anthology.' : 'Added by you.'}</p>
  </footer>;
}
function Respond({ p, spot, onClose }: { p: Poem; spot: Spot | null; onClose: () => void }) {
  const [t, setT] = useState(''), [k, setK] = useState<keyof typeof WORDS>('response'), words = spot ? textOf(p, spot) : undefined, live = useRef({ t, k }); live.current = { t, k };
  const save = () => { const { t, k } = live.current; onClose(); if (!t.trim()) return; patch('poems', p.id, (q) => ({ responses: [...q.responses, { id: uid(), at: Date.now(), kind: k, text: t.trim(), words, line: spot?.a.l }] })); note(k === 'question' ? 'question' : 'note', undefined, p.lists[0]); say('Kept under the poem.'); };
  return <Sheet title="Say something back" onClose={save} foot={<Button look="solid" onClick={save}>Save</Button>}><div className="stack">
    {words && <p className="whitespace-pre-line border-l-2 border-second pl-3 text-soft italic">{words}</p>}
    <Choice small label="What kind of thing is this?" value={k} onChange={setK} options={[{ v: 'response', t: 'What it did to me' }, { v: 'reading', t: 'What it means' }, { v: 'question', t: 'A question' }]} />
    <TextArea data-autofocus aria-label="Your words" className="hand !text-[1.2rem]" placeholder={k === 'question' ? 'What do you want to ask it?' : k === 'reading' ? 'What do you think is going on here?' : 'One word is enough.'} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }} />
  </div></Sheet>;
}
function TypeForm() {
  const v = usePrefs().poetry, set = (q: Partial<typeof v>) => setPrefs((o) => ({ poetry: { ...o.poetry, ...q } }));
  return <div className="stack">
    <div className="poem-faces" role="radiogroup" aria-label="Lettering">{FACES.map((f) => <button key={f} type="button" role="radio" aria-checked={v.face === f} className={cx(v.face === f && 'on')} style={{ fontFamily: `"${f}"` }} onClick={() => set({ face: f })}>{f.replace(/ (Double Pica|1911|Bookletter 1911)$/, '')}</button>)}</div>
    <Slider label="Size" min={15} max={40} step={1} value={v.size} onChange={(size) => set({ size })} /><Slider label="Space between lines" min={1.2} max={2.4} step={0.05} value={v.lead} show={(x) => x.toFixed(2)} onChange={(lead) => set({ lead })} />
    <Choice small label="Set the lines" value={v.align} onChange={(align) => set({ align })} options={[{ v: 'left', t: 'From the left' }, { v: 'centre', t: 'Centred' }]} />
    <Toggle label="Number every fifth line" hint="The way a study edition does." on={v.numbers} onChange={(numbers) => set({ numbers })} />
  </div>;
}

/* ---------- two or more versions, side by side ---------- */
function Compare({ p, versions, onDone }: { p: Poem; versions: { by: string; lines: string[]; lang?: string }[]; onDone: () => void }) {
  const [adding, setAdding] = useState(versions.length < 2), [by, setBy] = useState(''), [x, setX] = useState('');
  const add = () => { if (!x.trim()) return; patch('poems', p.id, { also: [...(p.also ?? []), { by: by.trim() || 'Another version', lines: x.replace(/\r/g, '').replace(/^\n+|\s+$/g, '').split('\n') }] }); setBy(''); setX(''); setAdding(false); };
  return <article className="compare"><header className="poem-head"><h1>{p.title}</h1><p>{versions.length > 1 ? `${versions.length} versions, side by side` : 'Only one version so far'}</p></header>
    {versions.length > 1 && <div className="versions" style={{ '--n': versions.length } as CSSProperties} tabIndex={0} aria-label="Versions">{versions.map((v, i) => <section key={i} aria-label={v.by}><h2>{v.by}</h2><div lang={v.lang}>{v.lines.map((l, j) => (l.trim() ? <p key={j} className="pl">{l}</p> : <div key={j} className="gap" />))}</div>{i > versions.length - 1 - (p.also?.length ?? 0) && p.source.kind !== 'anthology' && <button type="button" className="link" onClick={() => patch('poems', p.id, { also: p.also!.filter((_, k) => k !== i - (versions.length - p.also!.length)) })}>Remove this version</button>}</section>)}</div>}
    <div className="poem-below">{adding ? <form className="stack w-full" onSubmit={(e) => { e.preventDefault(); add(); }}><Field label="Who made this version?"><Input value={by} placeholder="Translator and year" onChange={(e) => setBy(e.target.value)} /></Field><Field label="Its lines" hint="Paste a translation you are allowed to keep, or write your own."><TextArea value={x} onChange={(e) => setX(e.target.value)} rows={6} /></Field><div className="flex gap-2"><Button type="submit" look="solid" disabled={!x.trim()}>Set it beside the others</Button><Button look="text" onClick={() => (versions.length < 2 ? onDone() : setAdding(false))}>Not now</Button></div></form> : <div className="flex flex-wrap gap-2"><Button look="solid" onClick={onDone}>Back to the poem</Button><Button icon="plus" onClick={() => setAdding(true)}>Add a version</Button></div>}</div>
  </article>;
}

/* ---------- learning it by heart ---------- */
const STEPS = ['All of it', 'Some words gone', 'First letters', 'First words', 'Nothing at all'];
const veil = (l: string, k: number, i: number) => { let n = 0; return l.split(/(\s+)/).map((w) => { if (!/[\p{L}\p{N}]/u.test(w)) return { w, off: false }; const at = n++, lead = /^[^\p{L}\p{N}]*/u.exec(w)![0], core = w.slice(lead.length), first = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(core)][0]?.segment ?? core[0]; if (k === 1) return { w, off: (at + i) % 3 === 1 }; if (k === 2) return { w: lead + first, off: false }; if (k === 3) return { w, off: at > 0 }; return { w, off: k === 4 }; }); };
function Learn({ p, onDone }: { p: Poem; onDone: () => void }) {
  const [k, setK] = useState(1), [open, setOpen] = useState<number | null>(null), [peeks, setPeeks] = useState(0); useEffect(() => { if (open === null) return; const t = setTimeout(() => setOpen(null), 3500); return () => clearTimeout(t); }, [open]);
  const next = () => { setOpen(null); setPeeks(0); if (k < 4) { setK(k + 1); return; } patch('poems', p.id, (q) => ({ known: Date.now(), lists: q.lists.includes('Poems to memorise') ? q.lists : [...q.lists, 'Poems to memorise'] })); note('recall', undefined, p.title); say('That one lives in you now.'); onDone(); };
  return <article className="poem learn"><header className="poem-head"><h1>{p.title}</h1><p>{k === 4 ? 'Say it out loud. Tap where a line should be if you need it.' : 'Say the missing words. Tap a line to see it for a moment.'}</p></header>
    <div className="poem-lines" lang={p.lang}>{p.lines.map((l, i) => (l.trim() ? <button key={i} type="button" className="pl" aria-label={open === i ? l : `Line ${i + 1}, tap to see it`} onClick={() => { setOpen(i); setPeeks((n) => n + 1); }}>{open === i || !k ? l : veil(l, k, i).map((w, j) => (w.off ? <span key={j} className="gone">{w.w}</span> : w.w))}</button> : <div key={i} className="gap" />))}</div>
    <footer className="poem-below"><Slider label="How much is hidden" min={0} max={4} step={1} value={k} show={(v) => STEPS[v]} onChange={(v) => { setK(v); setOpen(null); }} /><div className="flex flex-wrap gap-2"><Button look="solid" onClick={next}>{k < 4 ? 'Hide a little more' : 'I said it all'}</Button><Button onClick={onDone}>Back to the poem</Button></div>{peeks > 3 && k > 1 && <p className="text-soft">Peeking is part of learning. Going back one step is fine too.</p>}</footer>
  </article>;
}

/* ---------- details ---------- */
export function Edit({ p, onClose }: { p: Poem; onClose: () => void }) {
  const mine = p.source.kind !== 'anthology', [t, setT] = useState(p.title), [a, setA] = useState(p.poet), [y, setY] = useState(p.year ?? ''), [tr, setTr] = useState(p.translator ?? ''), [x, setX] = useState(p.lines.join('\n')), [ls, setLs] = useState(p.lists), used = useAll('poems').flatMap((q) => q.lists);
  const save = () => { const lines = x.replace(/\r/g, '').replace(/\s+$/g, '').split('\n'), same = lines.join('\n') === p.lines.join('\n'); patch('poems', p.id, { lists: ls, ...(mine && { title: t.trim() || p.title, poet: a.trim() || p.poet, year: y || undefined, translator: tr || undefined, lines, ...(!same && { marks: p.marks.filter((m) => lines[m.line]?.slice(m.from, m.to) === p.lines[m.line]?.slice(m.from, m.to)) }) }) }); onClose(); };
  return <Sheet title="Collections and details" onClose={save} foot={<><Button icon="trash" className="mr-auto" onClick={() => { onClose(); go('poetry'); drop('poems', p.id); say(`${p.title} was taken out.`, { act: { t: 'Undo', go: () => put('poems', p) } }); }}>Take it out</Button><Button look="solid" onClick={save}>Save</Button></>}><div className="stack">
    <Field label="Collections"><TagInput label="Add to a collection" value={ls} onChange={setLs} suggest={[...new Set([...LISTS, ...used])]} /></Field>
    <div className="chips">{LISTS.filter((l) => !ls.includes(l)).map((l) => <button key={l} type="button" className="chip" onClick={() => setLs([...ls, l])}>{l}</button>)}</div>
    {mine ? <><div className="grid gap-3 sm:grid-cols-2"><Field label="Title"><Input value={t} onChange={(e) => setT(e.target.value)} /></Field><Field label="Poet"><Input value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Year"><Input value={y} onChange={(e) => setY(e.target.value)} /></Field><Field label="Translator"><Input value={tr} onChange={(e) => setTr(e.target.value)} /></Field></div><Field label="The poem" hint="Every line break and indent is kept."><TextArea value={x} onChange={(e) => setX(e.target.value)} rows={8} /></Field></> : <p className="text-soft">The words of the bundled poems stay as they were printed. Your marks and responses are yours.</p>}
  </div></Sheet>;
}
const isSound = (u: string) => /\.(mp3|m4a|ogg|oga|opus|wav|aac)(\?|$)/i.test(u);
function Player({ url }: { url: string }) { return isSound(url) ? <audio className="w-full" controls preload="none" src={url} /> : <button type="button" className="btn btn-line" onClick={() => openLink(url)}><Icon name="speaker" size={18} />Hear the recording</button>; }
function Sound({ p, onClose }: { p: Poem; onClose: () => void }) {
  const [u, setU] = useState(p.recording ?? ''), good = !u.trim() || /^https?:\/\/\S+\.\S+/i.test(u.trim());
  return <Sheet title="A recording" onClose={onClose} foot={<Button look="solid" disabled={!good} onClick={() => { patch('poems', p.id, { recording: u.trim() || undefined }); onClose(); }}>Save</Button>}><div className="stack">{p.recording && <Player url={p.recording} />}<Field label="Web address of a recording" hint="Use one that is free to share, such as a LibriVox reading or one a poetry foundation has put online. The link is kept, the sound is not copied."><Input data-autofocus type="url" inputMode="url" placeholder="https://" value={u} onChange={(e) => setU(e.target.value)} /></Field>{!good && <p className="text-warn">That does not look like a web address.</p>}</div></Sheet>;
}
