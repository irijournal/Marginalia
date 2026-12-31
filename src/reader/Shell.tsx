'use client';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { drop, getMeta, patch, put, setMeta, setPrefs } from '../lib/store';
import { go, holdBack, leave as goBack } from '../lib/router';
import { isPage, type Pos } from '../lib/types';
import { startSession } from '../lib/life';
import { Icon, type IconName } from '../ui/icons';
import { Choice, IconButton, Menu, Select, Sheet, Slider, cx, say, useKeys, useMedia } from '../ui/kit';
import { openFig } from '../ui/figstate';
import { Parking } from '../ui/Parking';
import { Tray } from '../ink/Tray';
import type { Hands } from './hands';
import { bookmarkAt, type Desk, type Engine } from './desk';
import { Company } from './Company';
import { ClipSheet, NoteSheet, Pick } from './Pick';
import { Contents, EndSheet, ExportSheet, SessionSheet, TypeSheet, chime } from './Panels';
import { canSpeak, useVoice, type Voice } from './voice';

const Notebook = lazy(() => import('./Notebook'));
const full = () => typeof document !== 'undefined' && !!document.fullscreenEnabled;

/** Everything around the page. Most of the time that is nothing at all. */
export function Shell({ d, e, hands, geo, css, stage, dark, children }: { d: Desk; e: Engine; hands: Hands; geo: { phone: boolean; scroll?: boolean }; css: CSSProperties; stage: RefObject<HTMLDivElement | null>; dark: boolean; children: ReactNode }) {
  const { book, bars, writing, picked } = d, phone = geo.phone, wide = useMedia('(min-width: 1000px)'), [listening, setListening] = useState(false), [parking, setParking] = useState(false), [aim, setAim] = useState<number | null>(null), voice = useVoice(e.reel);
  const marked = bookmarkAt(d.marks, e.here, e.until), busy = !!d.panel || !!d.noting || !!picked || listening || parking, root = useRef<HTMLDivElement>(null), show = (bars && !writing && !picked) || false;
  const flip = () => { if (marked) d.hist.run([marked.id], () => drop('marks', marked.id)); else d.hist.run([], () => put('marks', { book: book.id, kind: 'bookmark', a: e.here as never, text: isPage(e.here) ? `Page ${e.here.page}` : `${e.chapter}, ${Math.round(e.frac * 100)}% in` })); };
  const leave = () => { voice.stop(); goBack(); };
  /**
   * On a phone a swipe that starts at the very edge is the system's "back", though someone reading means to turn the page.
   * So it turns the page. The back button itself asks once, and leaves when it is pressed again.
   */
  const edge = useRef<{ side: 1 | -1; t: number } | null>(null), asked = useRef(0), told = useRef(false), back = useRef<() => boolean>(() => true); back.current = () => {
    const s = edge.current, swipe = s && Date.now() - s.t < 2500 ? s.side : 0; edge.current = null;
    if (picked && !writing) { d.pick(null); getSelection()?.removeAllRanges(); return true; }
    if (writing) { if (!swipe) d.setView('annotated'); return true; }
    if (swipe && !geo.scroll) { hands.swipe(swipe); if (!told.current) { told.current = true; say('That swipe turned the page. The book closes only when you ask it to.', { ms: 6000, act: { t: 'Leave the book', go: leave } }); } return true; }
    if (Date.now() - asked.current < 3400) { voice.stop(); return false; }
    asked.current = Date.now(); d.setBars(true); say('Go back once more to leave the book.', { ms: 3400 }); return true;
  };
  useEffect(() => (matchMedia('(any-pointer: coarse)').matches ? holdBack(() => back.current()) : undefined), []);
  /* Safari lets a page keep a touch that starts at the edge, if it says so at once. */
  useEffect(() => { const el = stage.current; if (!el || geo.scroll) return; const f = (x: TouchEvent) => { const t = x.touches[0]; if (x.cancelable && x.touches.length === 1 && (t.clientX < 30 || t.clientX > innerWidth - 30) && !(x.target as Element).closest('a,button,[data-live]')) x.preventDefault(); }; el.addEventListener('touchstart', f, { passive: false }); return () => el.removeEventListener('touchstart', f); }, [stage, geo.scroll]);
  const edges = { down: (x: React.PointerEvent) => { edge.current = x.pointerType === 'mouse' || (x.clientX > 44 && x.clientX < innerWidth - 44) ? null : { side: x.clientX > 44 ? 1 : -1, t: Date.now() }; }, gone: () => { if (edge.current) edge.current.t = Date.now(); } };
  const listen = () => { d.setView(d.view === 'writing' ? 'annotated' : d.view); setListening(true); d.setBars(false); };

  /* The bars show themselves once, then get out of the way. */
  useEffect(() => { const el = root.current, keep = () => clearTimeout(t); el?.addEventListener('pointerdown', keep, { once: true }); const t = setTimeout(() => { if (!root.current?.querySelector(matchMedia('(hover: hover)').matches ? '.bar:hover, .bar :focus-visible' : '.bar :focus-visible')) d.setBars(false); }, 4200); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  /* Said once, the first time the tools slip away, because that is when it is wanted. */
  const taught = useRef(false); useEffect(() => { if (bars || !phone || writing || taught.current) return; taught.current = true; let off = () => {}; const t = setTimeout(() => void getMeta<number>('taught').then((n) => { if (n) return; setMeta('taught', 1); off = say(geo.scroll ? 'Tap the page to bring the tools back. Swipe sideways to open a margin.' : 'Tap the middle of the page to bring the tools back. Tap an edge, or swipe, to turn.', { ms: 8000 }); addEventListener('pointerdown', off, { once: true, capture: true }); }), 400); return () => { clearTimeout(t); off(); }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [bars]);
  const near = (ev: React.PointerEvent) => { if (ev.pointerType !== 'mouse' || writing || ev.buttons) return; const y = ev.clientY; if (y < 54 || y > innerHeight - 46) { if (!bars) d.setBars(true); } else if (bars && y > 150 && y < innerHeight - 130 && !busy) d.setBars(false); };
  useAwake();
  const keys = { Escape: () => { if (picked) { d.pick(null); getSelection()?.removeAllRanges(); } else if (writing) d.setView('annotated'); else d.setBars(!bars); }, w: () => d.setView(writing ? 'annotated' : 'writing'), b: flip, c: () => d.setPanel('contents'), a: () => d.setPanel('type'), n: () => d.setPanel('notebook'), 'mod+f': (x: KeyboardEvent) => { x.preventDefault(); d.setPanel('find'); }, 'mod+z': (x: KeyboardEvent) => { x.preventDefault(); d.hist.undo(); }, 'mod+shift+z': (x: KeyboardEvent) => { x.preventDefault(); d.hist.redo(); }, 'mod+y': (x: KeyboardEvent) => { x.preventDefault(); d.hist.redo(); }, ...(canSpeak() && { l: () => (listening ? (voice.stop(), setListening(false)) : listen()) }), ...(full() && { q: () => void quiet() }) };
  useKeys(keys, d.panel !== 'notebook');

  const acts: { t: string; icon: IconName; go: () => void; main?: boolean }[] = [{ t: 'Contents', icon: 'contents', go: () => d.setPanel('contents') }, { t: 'Text', icon: 'type', go: () => d.setPanel('type') }, { t: 'Write', icon: 'pencil', go: () => d.setView('writing'), main: true }, ...(canSpeak() ? [{ t: 'Listen', icon: 'speaker' as const, go: listen }] : []), { t: 'Notebook', icon: 'note', go: () => d.setPanel('notebook') }];
  const at = aim ?? e.frac;
  return <div ref={root} className={cx('reader', phone ? 'is-phone' : 'is-desk', writing && 'is-writing', dark && 'is-dark')} style={css} role="region" aria-label={`Reading ${book.title}`} onPointerDown={(x) => { edges.down(x); hands.onPointerDown(x); }} onPointerMove={(x) => { hands.onPointerMove(x); near(x); }} onPointerUp={(x) => { edge.current = null; hands.onPointerUp(x); }} onPointerCancel={(x) => { edges.gone(); hands.onPointerCancel(x); }} onScrollCapture={(x) => { const t = x.target as HTMLElement; if (t === x.currentTarget || t.classList.contains('flow-window') || t.classList.contains('stage')) { t.scrollTop = 0; t.scrollLeft = 0; } }}>
    <header className="bar bar-top" inert={!show}>
      <IconButton icon="back" label="Leave the book" onClick={leave} />
      <button type="button" className="bar-title" onClick={() => d.setPanel('contents')}><b>{book.title}</b><span>{e.chapter !== book.title ? e.chapter : book.author}</span></button>
      {wide && <div className="bar-acts">{acts.map((a) => <button key={a.t} type="button" className={cx(a.main && 'main')} onClick={a.go}><Icon name={a.icon} size={20} />{a.t}</button>)}</div>}
      <IconButton icon="bookmark" label={marked ? 'Take the bookmark out' : 'Leave a bookmark here'} on={!!marked} onClick={flip} />
      <Menu label="More" items={[{ t: 'Search in this book', icon: 'search', go: () => d.setPanel('find') }, { t: d.reading.flow === 'scroll' ? 'Turn pages instead' : 'Scroll instead of turning', icon: d.reading.flow === 'scroll' ? 'read' : 'down', go: () => d.setReading({ flow: d.reading.flow === 'scroll' ? 'pages' : 'scroll' }) }, { t: 'Read for a little while', icon: 'clock', go: () => d.setPanel('session') }, { t: 'Park a thought', icon: 'thought', go: () => setParking(true) }, d.prefs.fig.on ? { t: 'Ask Fig', icon: 'club', go: () => openFig({ book: book.id }) } : null, { t: d.view === 'original' ? 'Show my marks' : 'Hide my marks', icon: d.view === 'original' ? 'eye' : 'eyeoff', go: () => d.setView(d.view === 'original' ? 'annotated' : 'original') }, { t: 'Take pages with you', icon: 'download', go: () => d.setPanel('export') }, full() ? { t: 'Quiet mode, full screen', icon: 'quiet', go: () => void quiet() } : null, { t: 'Rest this book for now', icon: 'pause', go: () => { patch('books', book.id, { state: 'paused' }); leave(); say(`${book.title} is resting. Your place is kept.`); } }].filter(Boolean) as never} />
    </header>
    <div ref={stage} className={cx('stage', !writing && 'can-pick')}>{children}</div>
    <Company at={JSON.stringify(e.here)} frac={e.frac} marked={!!marked && d.view !== 'original'} quiet={show || writing || listening} />
    {d.plan && <Candle d={d} />}
    <footer className="bar bar-foot" inert={!show || listening}>
      <div className="scrub"><input type="range" min={0} max={1000} step={1} value={Math.round(at * 1000)} aria-label="Where you are in the book" aria-valuetext={`${Math.round(at * 100)}%, ${e.fracLabel(at)}`} style={{ '--at': `${at * 100}%` } as CSSProperties} onChange={(x) => setAim(+x.target.value / 1000)} onPointerUp={() => { if (aim !== null) { e.toFrac(aim); setAim(null); } }} onKeyUp={() => { if (aim !== null) { e.toFrac(aim); setAim(null); } }} /><p><span>{aim !== null ? e.fracLabel(aim) : e.chapter}</span><span>{Math.round(at * 100)}%</span></p></div>
      {!wide && <div className="bar-acts">{acts.map((a) => <button key={a.t} type="button" className={cx(a.main && 'main')} onClick={a.go}><Icon name={a.icon} size={23} />{a.t}</button>)}</div>}
    </footer>
    {!show && !writing && !listening && !picked && !phone && <button type="button" className="sr-only focus:not-sr-only" onClick={() => d.setBars(true)}>Show the tools</button>}
    {writing && <Tray side={phone ? { l: d.slide === 'l', r: d.slide === 'r' } : undefined} onSide={(s) => d.setSlide(d.slide === s ? 'c' : s)} left={<IconButton icon="check" label="Finish writing" side="top" className="tray-done" onClick={() => d.setView('annotated')} />} right={<><IconButton icon="undo" label="Undo" side="top" disabled={!d.hist.canUndo} onClick={d.hist.undo} /><IconButton icon="redo" label="Redo" side="top" disabled={!d.hist.canRedo} onClick={d.hist.redo} /></>} />}
    {listening && <ListenBar v={voice} e={e} onClose={() => { voice.stop(); setListening(false); }} d={d} />}
    {picked && !picked.clip && !writing && <Pick key={picked.mark ?? 'new'} d={d} p={picked} stage={stage} listen={canSpeak() && (picked.say || !isPage(picked.a as Pos)) ? () => { setListening(true); d.setBars(false); void voice.from(picked.say ?? (picked.a as { ch: number; b: number; o: number })); } : undefined} />}
    {picked?.clip && <ClipSheet d={d} p={picked} />}
    {d.noting && <NoteSheet key={'fresh' in d.noting ? 'fresh' : d.noting.id} d={d} />}
    {(d.panel === 'contents' || d.panel === 'find') && <Contents d={d} e={e} start={d.panel === 'find' ? 'find' : 'toc'} />}
    {d.panel === 'type' && <TypeSheet d={d} e={e} phone={phone} />}{d.panel === 'session' && <SessionSheet d={d} />}{d.panel === 'end' && <EndSheet d={d} />}{d.panel === 'export' && <ExportSheet d={d} e={e} />}
    {d.panel === 'notebook' && <Suspense fallback={null}><Notebook book={book} chapter={e.chapter} onClose={() => d.setPanel(null)} /></Suspense>}
    {parking && <Parking onClose={() => setParking(false)} />}
    <p className="sr-only" aria-live="polite">{e.folioLong}</p>
  </div>;
}
async function quiet() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* the browser said no */ } }
/** Keeps the screen from going dark mid-sentence, but not once you have put the book down. */
function useAwake() {
  useEffect(() => {
    type Lock = { release: () => Promise<void> }; const wl = (navigator as Navigator & { wakeLock?: { request: (k: 'screen') => Promise<Lock> } }).wakeLock; if (!wl) return; let lock: Lock | null = null, last = Date.now(), off = false;
    const hold = async () => { if (lock || off || document.hidden) return; try { lock = await wl.request('screen'); } catch { lock = null; } }, drop = () => { void lock?.release().catch(() => {}); lock = null; };
    const stir = () => { last = Date.now(); void hold(); }, seen = () => { if (document.hidden) lock = null; else stir(); }; const t = setInterval(() => { if (Date.now() - last > 6 * 60e3) drop(); }, 30e3); stir(); addEventListener('pointerdown', stir, { passive: true }); addEventListener('keydown', stir); document.addEventListener('visibilitychange', seen);
    return () => { off = true; clearInterval(t); drop(); removeEventListener('pointerdown', stir); removeEventListener('keydown', stir); document.removeEventListener('visibilitychange', seen); };
  }, []);
}
/** A candle that is a little shorter each minute. */
function Candle({ d }: { d: Desk }) {
  const [left, setLeft] = useState(1), told = useRef(false), desk = useRef(d); desk.current = d;
  useEffect(() => { const t = setInterval(() => { const { plan, live, prefs, setPlan } = desk.current; if (!plan || !live.current) return; const k = 1 - (live.current.secs - plan.from) / (plan.mins * 60); setLeft(Math.max(0, k)); if (k <= 0 && !told.current) { told.current = true; if (prefs.session.chime) chime(); setPlan(null); say(`That was ${plan.mins} minutes. Stop here or carry on, either is good.`, { ms: 14000, act: { t: 'Stop here', go: () => go('town') } }); } }, 1000); return () => clearInterval(t); }, []);
  const h = 6 + left * 24; return <button type="button" data-live className="candle" aria-label={`${Math.ceil(left * (d.plan?.mins ?? 0))} minutes of candle left`} onClick={() => d.setPanel('session')}><svg viewBox="0 0 24 46" width="24" height="46" aria-hidden><path className="flame" d={`M12 ${40 - h - 12}q5 6 0 10q-5-4 0-10z`} fill="var(--lamp)" /><path d={`M12 ${40 - h - 2}v3`} stroke="var(--ink)" strokeWidth="1.4" /><path d={`M8 ${40 - h}q4-1.6 8 0l.4 ${h}q-4.4 1.6-8.8 0z`} fill="var(--lift)" stroke="var(--line)" strokeWidth="1.5" strokeLinejoin="round" /><path d="M4 40.4q8 3.4 16 0q-1 4.4-8 4.4t-8-4.4z" fill="var(--accent)" stroke="var(--line)" strokeWidth="1.5" strokeLinejoin="round" /></svg></button>;
}

/** Reading aloud keeps its own place, so listening on the way home never loses the page on the desk. */
function ListenBar({ v, e, d, onClose }: { v: Voice; e: Engine; d: Desk; onClose: () => void }) {
  const [set, setSet] = useState(false), heard = e.reel.heard, on = v.state === 'speaking', far = heard && v.state === 'still' && (heard.ch !== e.reel.first.ch || Math.abs(heard.b - e.reel.first.b) > 3), p = d.prefs.voice, live = useRef<ReturnType<typeof startSession> | null>(null);
  useEffect(() => { if (on && !live.current) live.current = startSession({ book: d.book.id, mode: 'listen' }); return () => { if (on) { live.current?.end(); live.current = null; } }; }, [on, d.book.id]);
  return <div className="listen" role="toolbar" aria-label="Reading aloud">
    {far && <div className="listen-ask"><button type="button" onClick={v.play}>Start from this page</button><button type="button" onClick={() => void v.from(heard!)}>Carry on listening</button></div>}
    {v.state === 'failed' && <p className="listen-ask">This device has no voice for this book yet. Add one in its text-to-speech settings, then press play.</p>}
    <div className="listen-row"><IconButton icon="type" label="Voice and speed" side="top" onClick={() => setSet(true)} /><IconButton icon="rewind" label="Back a sentence" side="top" onClick={() => void v.skip(-1)} /><button type="button" className="listen-play" aria-label={on ? 'Pause' : 'Read aloud'} onClick={on ? v.pause : v.play}><Icon name={on ? 'pause' : 'play'} size={28} /></button><IconButton icon="skip" label="On a sentence" side="top" onClick={() => void v.skip(1)} /><IconButton icon="close" label="Stop listening" side="top" onClick={onClose} /></div>
    {set && <Sheet title="The reading voice" onClose={() => { setSet(false); if (on) v.again(); }}><div className="stack">
      <Choice small label="Speed" value={String(p.rate)} onChange={(r) => setPrefs({ voice: { ...p, rate: +r } })} options={[0.75, 0.9, 1, 1.25, 1.5, 2].map((r) => ({ v: String(r), t: r + '×' }))} /><Slider label="Speed" min={0.5} max={2.5} step={0.05} value={p.rate} show={(r) => r.toFixed(2) + '×'} onChange={(rate) => setPrefs({ voice: { ...p, rate } })} />
      {v.voices.length ? <label className="field-wrap"><span className="field-label">Voice</span><Select value={p.name ?? v.voices[0].name} onChange={(name) => setPrefs({ voice: { ...p, name } })} options={v.voices.map((x) => ({ v: x.name, t: `${x.name.replace(/^(Google|Microsoft) /, '')} (${x.lang})` }))} /></label> : <p className="text-soft">This device has not offered any voices yet. They are added in its own text-to-speech settings.</p>}
    </div></Sheet>}
  </div>;
}
