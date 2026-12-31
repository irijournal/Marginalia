'use client';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { buildTheme, dressed, findTheme, type Theme } from '../lib/themes';
import { all, flushNow, isDurable, openStore, patch, put, setPrefs, useAll, usePrefs, useSaved, get } from '../lib/store';
import { go, href, useRoute, whereNow, wireRouter, type Room } from '../lib/router';
import { lookAround } from '../lib/platform';
import { seedPoems, seedSamples } from '../lib/books';
import { startCloud } from '../lib/cloud';
import { deckle, frame, grain, squiggle, stroke } from '../art/frames';
import { sharedDefs } from '../art/scene';
import { legible, mix } from '../art/color';
import { Pen, rect } from '../art/pen';
import { Icon, type IconName } from './icons';
import { Button, IconButton, Notices, Sheet, ThemeCtx, cx, say, useKeys, useMedia, when } from './kit';
import { openFig, useFigOpen } from './figstate';
import { Finder } from './Finder';
import { Parking } from './Parking';
import { Reminders, WelcomeBack } from './Gentle';
import { Guard } from './Guard';

/* eslint-disable @typescript-eslint/no-explicit-any */
const room = (f: () => Promise<{ default: ComponentType<any> }>) => lazy(f);
const ROOMS: Record<Room, ComponentType<any>> = {
  town: room(() => import('../rooms/Town')), library: room(() => import('../rooms/Library')), read: room(() => import('../rooms/Read')), poetry: room(() => import('../rooms/Poetry')),
  collected: room(() => import('../rooms/Collected')), ideas: room(() => import('../rooms/Ideas')), settings: room(() => import('../rooms/Settings')), observatory: room(() => import('../rooms/Observatory')),
  club: room(() => import('../rooms/Club')), almanac: room(() => import('../rooms/Almanac')), letterbox: room(() => import('../rooms/Letterbox')),
};
const FigPanel = lazy(() => import('./Fig'));
export const NAV: { room: Room; t: string; icon: IconName }[] = [
  { room: 'town', t: 'Town', icon: 'town' }, { room: 'library', t: 'Library', icon: 'library' }, { room: 'read', t: 'Read', icon: 'read' }, { room: 'poetry', t: 'Poetry', icon: 'poetry' },
  { room: 'collected', t: 'Collected', icon: 'collected' }, { room: 'ideas', t: 'Ideas', icon: 'ideas' }, { room: 'settings', t: 'Settings', icon: 'settings' },
];
export const ELSEWHERE: { room: Room; t: string; icon: IconName; d: string }[] = [
  { room: 'observatory', t: 'Observatory', icon: 'observatory', d: 'Your reading, drawn' }, { room: 'almanac', t: 'Almanac', icon: 'almanac', d: 'Reading time and deadlines' },
  { room: 'letterbox', t: 'Letterbox', icon: 'letterbox', d: 'Books people recommend' }, { room: 'club', t: 'Bookworm’s Club', icon: 'club', d: 'Cards, stamps and acorns' },
];
const TITLES: Record<Room, string> = { town: 'Marginalia', library: 'Library', read: 'Reading room', poetry: 'Poetry room', collected: 'Commonplace book', ideas: 'Idea garden', settings: 'Settings', observatory: 'Reading observatory', club: 'Bookworm’s Club', almanac: 'Reading almanac', letterbox: 'Letterbox' };

function useThemeVars(t: Theme, p: ReturnType<typeof usePrefs>) {
  const look = p.look;
  const css = useMemo(() => {
    const u = t.ui, v: Record<string, string> = {};
    for (const k of Object.keys(u)) v['--' + k] = u[k];
    const pageKind = look.ground !== 'plain' ? look.ground : t.seed.page ?? 'plain', r = u.rule, sky = t.art.sky[0];
    v['--display'] = `"${look.display ?? t.seed.display}"`; v['--body'] = `"${look.body ?? t.seed.body}"`; v['--hand'] = `"${look.hand ?? t.seed.hand}"`;
    v['--size'] = String(look.size); v['--gap'] = look.density === 'snug' ? '.7' : '1';
    v['--frame'] = frame(u.line, 'frame-a', { w: 2.1 }); v['--frame-thin'] = frame(mix(u.line, u.paper, 0.28), 'frame-b', { w: 1.5 }); v['--stroke'] = stroke(u.accent, 'under', 3); v['--stroke-ground'] = stroke(u['on-ground'], 'under2', 3); v['--sq'] = squiggle(mix(u.accent, u.paper, 0.15));
    v['--deckle'] = deckle(u.paper, u.line, 'deckle'); v['--grain'] = look.grain ? grain(t.dark ? '#000010' : u.ink, '#ffffff') : 'none';
    v['--chev'] = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${u.ink}" stroke-width="2.6" stroke-linecap="round"><path d="M5 9.4Q9 12 12 16Q15 12 19 9"/></svg>`)}")`;
    v['--sky-mid'] = t.art.sky[1]; v['--on-sky'] = legible(sky, t.ui.ink, t.art.line, t.art.paper); v['--line-art'] = t.art.line;
    const wood = mix('#9a6a43', t.art.line, t.dark ? 0.35 : 0.12), bp = new Pen({ seed: 'board', ink: t.art.line, weight: 1.6 }), s = rect(-6, 2, 412, 13); bp.fill(s, wood); bp.dry(s, mix(wood, '#fff', 0.3), { n: 16, angle: 0, w: 2.4, o: 0.5, len: 0.4 }); bp.thin(rect(-6, 2, 412, 13), 1.5);
    v['--board'] = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="17" viewBox="0 0 400 17">${bp}</svg>`)}")`;
    v['--ground-page'] = pageKind === 'ruled' ? `repeating-linear-gradient(${u.paper} 0 31px, ${mix(u.paper, t.art.sky[0], 0.3)} 31px 32px)` : pageKind === 'dotted' ? `radial-gradient(circle at 12px 12px, ${mix(r, u.ink, 0.12)} 1.3px, transparent 1.6px) 0 0 / 24px 24px` : pageKind === 'laid' ? `repeating-linear-gradient(90deg, ${mix(u.paper, u.ink, 0.045)} 0 1px, transparent 1px 27px), repeating-linear-gradient(${mix(u.paper, u.ink, 0.022)} 0 1px, transparent 1px 3px)` : 'none';
    return v;
  }, [t, look]);
  useEffect(() => {
    const e = document.documentElement; for (const k in css) e.style.setProperty(k, css[k]);
    e.classList.toggle('dark', t.dark); e.classList.toggle('calm', look.motion === 'calm'); e.style.colorScheme = t.dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.ui.ground);
  }, [css, t, look.motion]);
}

export default function World() {
  const prefs = usePrefs(), route = useRoute(), theme = useMemo(() => buildTheme(dressed(findTheme(prefs.theme, prefs.themes), prefs.look.art, prefs.town.sky), prefs.mode), [prefs.theme, prefs.themes, prefs.mode, prefs.look.art, prefs.town.sky]);
  const [ready, setReady] = useState(false), [finder, setFinder] = useState(false), [more, setMore] = useState(false), [park, setPark] = useState(false), [bare, setBare] = useState(false), fig = useFigOpen(), guest = route.room === 'letterbox' && route.id === 'write';
  useThemeVars(theme, prefs);
  useEffect(() => {
    wireRouter(); let off = false; const r = whereNow(), visitor = r.room === 'letterbox' && r.id === 'write';
    (async () => { const first = await openStore(); if (first && !visitor) { try { await seedSamples(); } catch { /* an empty town is a fine place to start */ } } if (!off) { setReady(true); setBare(first && visitor); } if (!visitor) void seedPoems(); void lookAround(); void startCloud(); })();
    return () => { off = true; };
  }, []);
  /* A friend who only came to write a letter gets no samples, until they walk into the town themselves. */
  useEffect(() => { if (bare && !guest) { setBare(false); void seedSamples().catch(() => {}).then(() => seedPoems()); } }, [bare, guest]);
  useEffect(() => { document.title = route.room === 'town' ? 'Marginalia' : `${TITLES[route.room]}, Marginalia`; }, [route]);
  const reading = (route.room === 'read' && !!route.id) || (route.room === 'poetry' && !!route.id && route.id !== 'poet') || (route.room === 'ideas' && !!route.id && route.id !== 'new' && (route.sub === 'wall' || get('boards', route.id)?.type !== 'project'));
  useKeys({ '/': (e) => { e.preventDefault(); setFinder(true); }, 'mod+k': (e) => { e.preventDefault(); setFinder(true); }, t: (e) => { e.preventDefault(); setPark(true); }, f: (e) => { if (prefs.fig.on && !reading) { e.preventDefault(); openFig(); } } }, ready);
  const Room = ROOMS[route.room], sky = route.room === 'town' && prefs.town.view === 'town';
  if (!ready) return <div className="grid min-h-dvh place-items-center" aria-busy><p className="hand text-xl">Lighting the lamps…</p></div>;
  return <ThemeCtx.Provider value={theme}>
    <svg width="0" height="0" className="absolute" aria-hidden dangerouslySetInnerHTML={{ __html: `<defs>${sharedDefs(theme.art)}</defs>` }} />
    <div className={cx('grain', sky && 'over-sky', reading && 'quiet')} style={{ '--head': '64px' } as CSSProperties}>
      <a href="#room" className="sr-only focus:not-sr-only" onClick={(e) => { e.preventDefault(); document.getElementById('room')?.focus(); }}>Skip to the page</a>
      {guest ? <header className="running"><span className="mark">Marginalia</span></header> : !reading && <Head room={route.room} onFind={() => setFinder(true)} onPark={() => setPark(true)} fig={prefs.fig.on} />}
      <main id="room" tabIndex={-1} className="outline-none"><Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><p className="hand text-lg">Turning the page…</p></div>}><Guard small key={route.room} onReset={() => go('town')}><Room id={route.id} sub={route.sub} /></Guard></Suspense></main>
      {!reading && !guest && <Dock room={route.room} onMore={() => setMore(true)} />}
      {more && <More onClose={() => setMore(false)} onFind={() => { setMore(false); setFinder(true); }} onPark={() => { setMore(false); setPark(true); }} />}
      {finder && <Finder onClose={() => setFinder(false)} onPark={() => { setFinder(false); setPark(true); }} />}
      {park && <Parking onClose={() => setPark(false)} />}
      {fig && prefs.fig.on && <Suspense fallback={null}><FigPanel /></Suspense>}
      {!guest && <WelcomeBack reading={reading} />}{!guest && <Reminders reading={reading} />}
      <SaveWatch /><Notices />
    </div>
  </ThemeCtx.Provider>;
}

function Head({ room, onFind, onPark, fig }: { room: Room; onFind: () => void; onPark: () => void; fig: boolean }) {
  const wide = useMedia('(min-width: 900px)');
  return <header className="running">
    <a href={href({ room: 'town' })} onClick={(e) => { e.preventDefault(); go('town'); }} className="mark">Marginalia</a>
    <nav aria-label="Rooms">{NAV.map((n) => <a key={n.room} href={href({ room: n.room })} aria-current={room === n.room ? 'page' : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(n.room); }}>{n.t}</a>)}</nav>
    <div className="running-tools"><IconButton icon="search" label="Search everything" onClick={onFind} />{wide && <IconButton icon="thought" label="Park a thought" onClick={onPark} />}{fig && <button type="button" className="ibtn" aria-label="Ask Fig" data-tip="Ask Fig" onClick={() => openFig()}><FigMark /></button>}</div>
  </header>;
}
const FigMark = () => <Icon name="club" size={22} />;
function Dock({ room, onMore }: { room: Room; onMore: () => void }) {
  const main = NAV.slice(0, 4), rest = !main.some((m) => m.room === room);
  return <nav className="dock" aria-label="Rooms">{main.map((n) => <a key={n.room} href={href({ room: n.room })} aria-current={room === n.room ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go(n.room); }}><Icon name={n.icon} size={23} />{n.t}</a>)}<button type="button" aria-current={rest ? 'page' : undefined} onClick={onMore}><Icon name="menu" size={23} />More</button></nav>;
}
function More({ onClose, onFind, onPark }: { onClose: () => void; onFind: () => void; onPark: () => void }) {
  return <Sheet title="More rooms" side="bottom" onClose={onClose}><div className="grid gap-1 pb-3">
    {[...NAV.slice(4).map((n) => ({ ...n, d: { collected: 'Quotations and clippings', ideas: 'Maps, sketches and projects', settings: 'Themes, reading, your data' }[n.room as string] ?? '' })), ...ELSEWHERE].map((n) => <a key={n.room} href={href({ room: n.room })} className="flex min-h-13 items-center gap-3 border-b border-rule py-2" onClick={(e) => { e.preventDefault(); onClose(); go(n.room); }}><Icon name={n.icon} size={24} /><span className="text-lg font-bold">{n.t}</span><span className="hand ml-auto text-soft">{n.d}</span></a>)}
    <div className="mt-3 flex gap-2"><Button icon="search" onClick={onFind}>Search</Button><Button icon="thought" onClick={onPark}>Park a thought</Button></div>
  </div></Sheet>;
}
/** Quietly says so if anything could not be kept. */
function SaveWatch() {
  const saved = useSaved(), told = useRef(false);
  useEffect(() => { if (saved === -1 && !told.current) { told.current = true; say('Something could not be saved just now. Marginalia will keep trying.', { kind: 'warn', act: { t: 'Try now', go: () => void flushNow() } }); } if (saved > 0) told.current = false; if (!isDurable() && !told.current) { told.current = true; } }, [saved]);
  return null;
}
void all; void patch; void put; void setPrefs; void useAll; void when;
