'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { setPrefs, useAll, usePrefs } from '../lib/store';
import { go, href, type Room } from '../lib/router';
import { lastRead, seedSamples, stateWord } from '../lib/books';
import { lookOf, plotOf, useBuilding, useDrawing, useLook, type Look } from '../lib/design';
import { HOODS, type Book, type Hood } from '../lib/types';
import type { Theme } from '../lib/themes';
import { civic, cloud, hills, orb, paintSky, person, road, skyline, streetLamp, tree, type Civic, type Piece } from '../art/scene';
import { rng } from '../art/pen';
import { Icon } from '../ui/icons';
import { Button, IconButton, cx, say, useSize, useTheme } from '../ui/kit';
import { discover } from '../lib/discovery';
import { BookSheet } from './BookSheet';
import Library from './Library';

const PLACES: Record<Civic, { room: Room; name: string; line: string }> = {
  clock: { room: 'almanac', name: 'Almanac', line: 'Time to read' }, pavilion: { room: 'poetry', name: 'Poetry pavilion', line: 'A poem is waiting' }, post: { room: 'letterbox', name: 'Letterbox', line: 'Books people recommend' }, garden: { room: 'ideas', name: 'Idea garden', line: 'Plant a thought' },
  observatory: { room: 'observatory', name: 'Observatory', line: 'Your reading, drawn' }, club: { room: 'club', name: 'Bookworm’s Club', line: 'Cards, stamps, acorns' }, board: { room: 'library', name: 'Notice board', line: 'Something you might like' },
};
type Item = { k: string; x: number; w: number } & ({ t: 'book'; book: Book; look: Look; h: number; d: number } | { t: 'civic'; kind: Civic } | { t: 'lamp' | 'tree' | 'person'; seed: string; blossom?: boolean } | { t: 'sign'; hood: Hood });

export default function Town() {
  const view = usePrefs().town.view;
  return view === 'town' ? <Street /> : <Library town={view} />;
}
export function TownViews({ className }: { className?: string }) {
  const p = usePrefs();
  const set = (view: 'town' | 'shelf' | 'catalogue') => { setPrefs((q) => ({ town: { ...q.town, view } })); };
  return <div className={cx('town-views-in flex', className)} role="group" aria-label="How to see your books"><IconButton icon="town" label="Town" on={p.town.view === 'town'} onClick={() => set('town')} /><IconButton icon="library" label="Bookshelf" on={p.town.view === 'shelf'} onClick={() => set('shelf')} /><IconButton icon="list" label="Catalogue" on={p.town.view === 'catalogue'} onClick={() => set('catalogue')} /></div>;
}

const WIDTHS: Record<Civic, number> = { clock: 116, pavilion: 230, post: 88, garden: 274, observatory: 236, club: 232, board: 138 };
function layout(books: Book[], theme: Theme, o: { hoods: boolean; discovery: boolean; people: boolean; narrow?: boolean; lead?: number }): { items: Item[]; width: number } {
  const r = rng('street' + books.length), items: Item[] = []; let x = o.narrow ? 26 : 46;
  const add = (i: Record<string, unknown>, w: number, gap = 10) => { items.push({ ...i, x, w } as Item); x += w + gap; };
  const civics: Civic[] = ['pavilion', 'clock', 'garden', 'post', 'observatory', 'club'], sorted = [...books].sort((a, b) => a.order - b.order); let lastHood = '' as Hood | '';
  const list = o.hoods ? (Object.keys(HOODS) as Hood[]).flatMap((h) => sorted.filter((b) => b.hood === h)) : sorted;
  // On a wide screen the greeting stands over trees and the pavilion, so no book is ever hidden behind it.
  const front: (() => void)[] = [() => add({ t: 'tree', k: 'f0', seed: 'f0', blossom: true }, 132, -8), () => add({ t: 'civic', k: 'c' + civics[0], kind: civics.shift()! }, WIDTHS.pavilion, 4), () => add({ t: 'lamp', k: 'f1', seed: 'l1' }, 74, 0), () => add({ t: 'person', k: 'f2', seed: 'who2' }, 62, 2), () => add({ t: 'tree', k: 'f3', seed: 'f3' }, 132, 0), () => add({ t: 'lamp', k: 'f4', seed: 'l2' }, 74, 4), () => add({ t: 'tree', k: 'f5', seed: 'f5' }, 132, 4)];
  for (const f of front) if (o.lead && x < o.lead) f();
  const every = Math.max(2, Math.round(list.length / 6)); let c = 0;
  list.forEach((b, i) => {
    if (o.hoods && b.hood !== lastHood) { lastHood = b.hood; if (i) add({ t: 'tree', k: 'th' + i, seed: 'h' + i }, 128, -6); items.push({ t: 'sign', k: 'sign' + b.hood, hood: b.hood, x: x + 6, w: 0 } as Item); }
    const look = lookOf(b, theme), p = plotOf(look); add({ t: 'book', k: b.id, book: b, look, h: p.h, d: p.d }, p.w + p.d, 3);
    if ((i + 1) % every === 0 && c < civics.length) { x += 10; add({ t: 'lamp', k: 'l' + i, seed: 'l' + (i % 3) }, 74, 6); add({ t: 'civic', k: 'c' + civics[c], kind: civics[c] }, WIDTHS[civics[c]], 12); c++; if (o.people && r.chance(0.62)) add({ t: 'person', k: 'p' + i, seed: 'who' + i }, 62, 6); }
    else if (i % every === 0 && i && r.chance(0.5)) add({ t: 'tree', k: 't' + i, seed: 't' + i, blossom: r.chance(0.5) }, 132, -4);
  });
  if (o.discovery) { x += 8; add({ t: 'civic', k: 'cboard', kind: 'board' }, 138, 14); }
  while (c < civics.length) { if (c % 2) add({ t: 'tree', k: 'tt' + c, seed: 'e' + c, blossom: c % 4 === 1 }, 132, -2); else add({ t: 'lamp', k: 'll' + c, seed: 'l1' }, 74, 6); add({ t: 'civic', k: 'c' + civics[c], kind: civics[c] }, WIDTHS[civics[c]], 12); c++; }
  add({ t: 'tree', k: 'last', seed: 'last', blossom: true }, 156, 20);
  return { items, width: x + 60 };
}

function Street() {
  const theme = useTheme(), prefs = usePrefs(), books = useAll('books'), [box, size] = useSize<HTMLDivElement>(), scroll = useRef<HTMLDivElement>(null), far = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string>(), [win, setWin] = useState<[number, number]>([0, 2400]);
  const H = size.h || 800, W = size.w || 1200, roadH = Math.round(Math.min(104, Math.max(62, H * 0.115))), k = Math.min(1.14, Math.max(0.5, (H * (W < 700 ? 0.55 : 0.62)) / 600)), groundY = roadH * 0.72;
  const { items, width } = useMemo(() => layout(books, theme, { ...prefs.town, narrow: W < 700, lead: W < 700 ? 0 : Math.round(410 / k) }), [books, theme, prefs.town, W < 700, k]);
  const total = Math.max(W, width * k);
  const see = useCallback(() => { const s = scroll.current; if (!s) return; box.current?.style.setProperty('--sx', String(s.scrollLeft)); const a = Math.floor((s.scrollLeft - 500) / 320) * 320, b = Math.ceil((s.scrollLeft + s.clientWidth + 700) / 320) * 320; setWin((o) => (o[0] === a && o[1] === b ? o : [a, b])); }, [box]);
  useLayoutEffect(see, [see, W, k, items]);
  useEffect(() => {
    const s = scroll.current; if (!s) return; let raf = 0; const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(see); };
    const wheel = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) { e.preventDefault(); s.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1); } };
    let from: { x: number; l: number; moved: boolean } | null = null; const down = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, l: s.scrollLeft, moved: false }; }, move = (e: PointerEvent) => { if (!from) return; const d = e.clientX - from.x; if (!from.moved && Math.abs(d) > 6) { from.moved = true; s.classList.add('dragging'); } if (from.moved) s.scrollLeft = from.l - d; }, up = () => { if (from?.moved) { const eat = (ev: MouseEvent) => { ev.preventDefault(); ev.stopPropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 60); } from = null; s.classList.remove('dragging'); };
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea,select,[role=dialog]') || document.documentElement.classList.contains('has-sheet')) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); s.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * W * 0.4, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } };
    s.addEventListener('scroll', on, { passive: true }); s.addEventListener('wheel', wheel, { passive: false }); s.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('keydown', key); const stop = (e: Event) => e.preventDefault(); s.addEventListener('dragstart', stop);
    return () => { cancelAnimationFrame(raf); s.removeEventListener('scroll', on); s.removeEventListener('wheel', wheel); s.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('keydown', key); s.removeEventListener('dragstart', stop); };
  }, [see, W]);
  const book = lastRead(books), night = theme.seed.dusk || theme.dark;
  return <div ref={box} className={cx('town', !night && 'day')}>
    <Sky theme={theme} w={W} h={H} style={prefs.town.sky} />
    <Far theme={theme} w={total * 0.42 + W} h={H} k={k} y={groundY} refEl={far} />
    <div ref={scroll} className="town-scroll" role="region" aria-label="Your street. Scroll sideways to walk along it.">
      <div className="street" style={{ width: total }}>
        <Road theme={theme} w={total} h={roadH} />
        <Greeting book={book} empty={!books.length} />
        {items.map((i) => <Plot key={i.k} i={i} k={k} y={groundY} theme={theme} on={(i.x + i.w) * k > win[0] && i.x * k < win[1]} onOpen={setOpen} />)}
      </div>
    </div>
    {W >= 700 && <TownViews className="town-views" />}
    {open && <BookSheet id={open} onClose={() => setOpen(undefined)} />}
  </div>;
}

function Greeting({ book, empty }: { book?: Book; empty: boolean }) {
  const h = new Date().getHours(), hello = h < 5 ? 'Still up?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', demo = book?.demo, name = usePrefs().name;
  if (empty) return <div className="greeting"><h1>Your town is quiet</h1><p>Every book you add becomes a building on this street. Start with one you already love.</p><div className="flex flex-wrap gap-2"><Button look="solid" icon="plus" onClick={() => go({ room: 'library', id: 'add' })}>Add a book</Button><Button onClick={() => seedSamples().catch(() => say('The sample books could not be fetched. Check your connection and try again.', { kind: 'warn' }))}>Move in some samples</Button></div></div>;
  return <div className="greeting"><h1>{hello}{name ? `, ${name}` : ''}</h1><p>{book ? <>{book.title} is where you left it.{demo ? ' It is one of the sample books that moved in so you can look around.' : ''}</> : 'No lamps are lit. Any door will do.'}</p>
    {book ? <Button look="solid" icon="read" onClick={() => go({ room: 'read', id: book.id })}>Continue reading</Button> : <Button look="solid" icon="plus" onClick={() => go({ room: 'library', id: 'add' })}>Add a book</Button>}</div>;
}

const Sky = memo(function Sky({ theme, w, h }: { theme: Theme; w: number; h: number; style?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), pal = theme.art, W = Math.min(1700, w), Hh = h * (W / w);
  useEffect(() => { if (cv.current && w > 10) paintSky(cv.current, pal, W, Hh, 'sky' + theme.seed.id); }, [pal, W, Hh, theme.seed.id, w]);
  const air = useMemo(() => { const small = w < 700, o = orb(pal), cs = small ? [[0.02, 0.315, 165, 'c5'], [0.66, 0.335, 135, 'c2']] : [[0.4, 0.09, 250, 'c1'], [0.68, 0.2, 330, 'c5'], [0.03, 0.4, 210, 'c2'], [0.88, 0.06, 230, 'c9']]; return { o, cs: cs.map(([x, y, s, seed]) => ({ x: +x, y: +y, c: cloud(pal, String(seed), +s) })), small }; }, [pal, w]);
  const line = pal.skyStyle === 'paper' || theme.seed.art === 'line';
  return <><canvas ref={cv} className="town-sky" aria-hidden /><div className="town-air" aria-hidden>
    <svg width={air.small ? 110 : 160} height={air.small ? 110 : 160} viewBox="0 0 160 160" style={{ left: air.small ? '69%' : '58%', top: air.small ? '24.5%' : '7%' }} dangerouslySetInnerHTML={{ __html: air.o.svg }} />
    {air.cs.map(({ x, y, c }, i) => <div key={i} className="drift" style={{ '--by': `${i % 2 ? -70 : 90}px`, animationDuration: `${130 + i * 46}s` } as CSSProperties}><svg width={c.w} height={c.h} viewBox={`0 0 ${c.w} ${c.h}`} style={{ left: x * w, top: y * h, opacity: line ? 0.75 : 1 }} dangerouslySetInnerHTML={{ __html: c.svg }} /></div>)}
  </div></>;
});
const Far = memo(function Far({ theme, w, h, k, y }: { theme: Theme; w: number; h: number; k: number; y: number; refEl?: unknown }) {
  const tile = 1500, a = useMemo(() => skyline(theme.art, tile, 190, 'far' + theme.seed.id), [theme]), b = useMemo(() => skyline(theme.art, tile, 130, 'near' + theme.seed.id, true), [theme]), c = useMemo(() => hills(theme.art, tile, 90), [theme]);
  const row = (svg: string, hh: number, s: number, cls: string, up: number, key: string) => <div key={key} className={'town-far ' + cls} style={{ bottom: y + up, width: w }} aria-hidden><div className="flex">{Array.from({ length: Math.ceil(w / (tile * s)) }, (_, i) => <svg key={i} width={tile * s} height={hh * s} viewBox={`0 0 ${tile} ${hh}`} className="flex-none" dangerouslySetInnerHTML={{ __html: svg }} />)}</div></div>;
  void h; return <>{row(a, 190, k * 1.25, '', 34 * k, 'a')}{row(b, 130, k * 1.2, 'near', 22 * k, 'b')}{row(c, 90, k * 1.05, 'near', -6, 'c')}</>;
});
const Road = memo(function Road({ theme, w, h }: { theme: Theme; w: number; h: number }) {
  const tile = 1400, svg = useMemo(() => road(theme.art, tile, 104), [theme]), s = h / 104;
  return <div className="street-road flex" aria-hidden>{Array.from({ length: Math.ceil(w / (tile * s)) }, (_, i) => <svg key={i} width={tile * s} height={h} viewBox={`0 0 ${tile} 104`} className="flex-none" dangerouslySetInnerHTML={{ __html: svg }} />)}</div>;
});

const Plot = memo(function Plot({ i, k, y, theme, on, onOpen }: { i: Item; k: number; y: number; theme: Theme; on: boolean; onOpen: (id: string) => void }) {
  if (i.t === 'book') return <House i={i} k={k} y={y} theme={theme} on={on} onOpen={onOpen} />;
  if (i.t === 'sign') return <div className="hood-sign" style={{ left: i.x * k, bottom: y - 34 }}>{HOODS[i.hood]}</div>;
  return <Thing i={i} k={k} y={y} theme={theme} on={on} />;
});
function House({ i, k, y, theme, on, onOpen }: { i: Extract<Item, { t: 'book' }>; k: number; y: number; theme: Theme; on: boolean; onOpen: (id: string) => void }) {
  const b = i.book, d = useBuilding(i.look, theme, on), words = `${b.title} by ${b.author || 'an unknown author'}. ${stateWord(b)}.`;
  return <a className={cx('plot', b.state === 'reading' && 'lit')} href={href({ room: 'library', id: b.id })} aria-label={words} style={{ left: i.x * k, width: i.w * k, height: i.h * k, bottom: y, '--w': i.look.building.wall.base } as CSSProperties} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); onOpen(b.id); }}>
    {d && on ? <svg width={(d.w + d.d) * k} height={(24 - d.top) * k} viewBox={`0 ${d.top} ${d.w + d.d} ${24 - d.top}`} style={{ bottom: -24 * k }} aria-hidden dangerouslySetInnerHTML={{ __html: d.svg }} /> : <span className="ghost" style={{ height: '100%' }} />}
    <span className="plate" aria-hidden><b>{b.title}</b><span>{stateWord(b)}</span></span>
  </a>;
}
function Thing({ i, k, y, theme, on }: { i: Extract<Item, { t: 'civic' | 'lamp' | 'tree' | 'person' }>; k: number; y: number; theme: Theme; on: boolean }) {
  const lamp = usePrefs().club.lamp, [note, setNote] = useState<string>();
  const key = 'x' + theme.seed.id + i.t + (i.t === 'civic' ? i.kind : i.seed + (i.blossom ? 'b' : '') + (i.t === 'lamp' ? lamp : ''));
  const p = useDrawing<Piece>(key, i.t === 'civic' ? ['amarante', 'fell'] : [], () => (i.t === 'civic' ? civic(i.kind, theme.art) : i.t === 'lamp' ? streetLamp(theme.art, i.seed, lamp === 'moon') : i.t === 'tree' ? tree(theme.art, i.seed, i.blossom) : person(theme.art, i.seed)), on);
  const art = p && on && <svg width={p.w * k} height={(p.h + 20) * k} viewBox={`0 ${-p.h} ${p.w} ${p.h + 20}`} style={{ bottom: -20 * k }} aria-hidden dangerouslySetInnerHTML={{ __html: p.svg }} />;
  const st = { left: i.x * k, width: (p?.w ?? i.w) * k, height: (p?.h ?? 200) * k, bottom: y } as CSSProperties;
  if (i.t !== 'civic') return <div className="plot" style={st} aria-hidden>{art}</div>;
  const at = PLACES[i.kind];
  return <a className="plot lit" style={st} href={href({ room: at.room })} aria-label={`${at.name}. ${at.line}.`} onClick={async (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (i.kind === 'board') { const d = discover(); setNote(d?.text); if (d) say(d.text, { ms: 12000, act: { t: d.label, go: d.go } }); } else go(at.room); }}>
    {art}{i.kind === 'clock' && p && <Hands k={k} p={p} />}<span className="plate" aria-hidden><b>{at.name}</b><span>{note ?? at.line}</span></span>
  </a>;
}
/** The street clock tells the real time. */
function Hands({ k, p }: { k: number; p: Piece }) {
  const [t, set] = useState(() => new Date()); useEffect(() => { const i = setInterval(() => set(new Date()), 20000); return () => clearInterval(i); }, []);
  const m = t.getMinutes(), h = (t.getHours() % 12) + m / 60, cxx = p.w / 2, at = (a: number, r: number) => ({ x2: cxx + Math.sin(a) * r, y2: -210 - Math.cos(a) * r });
  return <svg className="hands" width={p.w * k} height={(p.h + 20) * k} viewBox={`0 ${-p.h} ${p.w} ${p.h + 20}`} style={{ bottom: -20 * k }} aria-hidden><line x1={cxx} y1={-210} {...at((h * Math.PI) / 6, 17)} strokeWidth="4" /><line x1={cxx} y1={-210} {...at((m * Math.PI) / 30, 25)} strokeWidth="2.6" /></svg>;
}
void useLook; void Icon;
