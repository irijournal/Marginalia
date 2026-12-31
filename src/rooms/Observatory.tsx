'use client';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Bar as Column, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { all, get, setPrefs, useAll, usePrefs } from '../lib/store';
import { clearDemoDays } from '../lib/books';
import { go } from '../lib/router';
import { civic } from '../art/scene';
import { Icon } from '../ui/icons';
import { Button, Choice, Demo, Empty, Page, Sheet, Toggle, cx, mins, plural, say, useSize, useTheme, when } from '../ui/kit';
import { constellation, inWords, margins, meanings, moons, places, since, spanWord, steps, timeBars, topics, type Bar, type MoonNow, type Row, type Sky, type Span } from './obs/figures';
import { moon, nightOf, nightSky } from './obs/moon';

const CHARTS: { key: string; t: string }[] = [{ key: 'time', t: 'Reading time' }, { key: 'places', t: 'Where you read' }, { key: 'margins', t: 'What you left in the margins' }, { key: 'topics', t: 'What it was about' }, { key: 'stars', t: 'How your books connect' }, { key: 'history', t: 'Reading history' }];
/** Your reading, drawn. It describes; it never marks you. */
export default function Observatory() {
  const p = usePrefs(), sessions = useAll('sessions'), events = useAll('events'), marks = useAll('marks'), quotes = useAll('quotes'), boards = useAll('boards'), books = useAll('books');
  const [span, setSpan] = useState<Span>('month'), [as, setAs] = useState<'drawn' | 'table'>('drawn'), [choose, setChoose] = useState(false);
  /* eslint-disable react-hooks/exhaustive-deps */
  const from = since(span), ss = useMemo(() => sessions.filter((s) => s.start >= from).sort((a, b) => b.start - a.start), [sessions, from]), sky = useMemo(moons, [sessions, events]), hidden = p.meters.hidden, on = (k: string) => !hidden.includes(k), total = ss.reduce((n, s) => n + s.secs, 0), words = useMemo(() => inWords(ss, from), [ss, quotes, from]), table = as === 'table';
  const data = useMemo(() => ({ bars: timeBars(span, ss), places: places(ss), margins: margins(from), meanings: meanings(from, p.meanings), topics: topics(ss, from) }), [ss, span, from, marks, quotes, books, p.meanings]);
  const samples = sessions.some((s) => s.demo), up = sky.filter((m) => on(m.key)), nothing = !sessions.length && !events.length;
  const clear = () => { clearDemoDays(); say('Sample days cleared. From here on, it is only you.'); };
  const Box = ({ k, t, note, children }: { k: string; t: string; note?: ReactNode; children: ReactNode }) => (on(k) ? <section className="figure" aria-label={t}><h2>{t}</h2>{note && <p className="figure-note">{note}</p>}{children}</section> : null);
  return <Page title="Reading observatory" lead="A look at your reading from far enough away to see its shape." act={<Button icon="eye" onClick={() => setChoose(true)}>Choose what shows</Button>}>
    <div className="obs">
      {up.length > 0 && <Moons list={up} />}
      {nothing ? <Empty motif="telescope" title="A clear night, and nothing up yet" act={<Button look="solid" icon="read" onClick={() => go('read')}>Read for five minutes</Button>}>Read a little, or underline a sentence, and the first moon begins to show.</Empty> : <>
        <div className="obs-row"><Choice label="How far back" value={span} onChange={setSpan} options={[{ v: 'week', t: 'Week' }, { v: 'month', t: 'Four weeks' }, { v: 'year', t: 'Year' }]} /><Choice label="Show as" small value={as} onChange={setAs} options={[{ v: 'drawn', t: 'Drawn', icon: 'observatory' }, { v: 'table', t: 'Table', icon: 'list' }]} /></div>
        {samples && <p className="obs-demo"><Demo>Sample days</Demo> Some of these days are made up, so you can see how the room looks. <button type="button" className="link" onClick={clear}>Clear the sample days</button></p>}
        <Box k="time" t="Reading time" note={ss.length ? <><b>{mins(total)}</b> over {plural(ss.length, 'sitting')} in {spanWord[span]}. {words.join(' ')}</> : `No sittings in ${spanWord[span]}. The books kept your place.`}>{table ? <Table head={[span === 'year' ? 'Month' : 'Day', 'Time', 'Mostly']} rows={data.bars.filter((b) => b.secs).map((b) => [b.long, mins(b.secs), b.what ?? ''])} /> : ss.length > 0 && <Time bars={data.bars} span={span} />}</Box>
        <div className="figure-pair">
          <Box k="places" t="Where you read">{table ? <Table head={['Neighbourhood', 'Time']} rows={data.places.map((r) => [r.name, mins(r.n)])} /> : <Bars rows={data.places} show={(n) => mins(n)} none="No neighbourhood visited in this stretch." />}</Box>
          <Box k="margins" t="What you left in the margins">{table ? <Table head={['Kind', 'How many']} rows={[...data.margins, ...data.meanings].map((r) => [r.name, String(r.n)])} /> : <><Bars rows={data.margins} none="The margins are clean for now." />{data.meanings.length > 0 && <><h3>By what they mean</h3><Bars rows={data.meanings} /></>}</>}</Box>
        </div>
        <Box k="topics" t="What it was about" note={data.topics.length ? 'How often a topic came up, in sittings and in the quotations you tagged.' : undefined}>{table ? <Table head={['Topic', 'Times']} rows={data.topics.map((r) => [r.name, String(r.n)])} /> : <Bars rows={data.topics.slice(0, 8)} none="Topics come from your books’ subjects and your own tags." more={data.topics.length - 8} onMore={() => setAs('table')} />}</Box>
        <Box k="stars" t="How your books connect"><Stars key={span} ss={ss} from={from} table={table} dep={[boards, quotes, books]} /></Box>
        <Box k="history" t="Reading history"><History ss={ss} /></Box>
      </>}
    </div>
    {choose && <Sheet title="Choose what shows" onClose={() => setChoose(false)} foot={<Button look="solid" onClick={() => setChoose(false)}>Done</Button>}><div className="stack"><p className="text-soft">Leave only what is useful. Hidden things keep counting quietly, or not at all if you never look.</p><h3>Moons</h3>{sky.map((m) => <Toggle key={m.key} label={m.name} hint={m.holds[0].toUpperCase() + m.holds.slice(1)} on={on(m.key)} onChange={(v) => show(m.key, v)} />)}<h3>Drawings</h3>{CHARTS.map((c) => <Toggle key={c.key} label={c.t} on={on(c.key)} onChange={(v) => show(c.key, v)} />)}</div></Sheet>}
  </Page>;
}
const show = (k: string, v: boolean) => setPrefs((q) => ({ meters: { ...q.meters, hidden: v ? q.meters.hidden.filter((x) => x !== k) : [...q.meters.hidden, k] } }));

/* ---------- the moons ---------- */
const amount = (m: MoonNow) => (m.key === 'reading' ? mins(m.amount) : m.parts.join(', '));
function Moons({ list }: { list: MoonNow[] }) {
  const t = useTheme(), [ref, { w, h }] = useSize<HTMLDivElement>(), [pick, setPick] = useState(list[0].key), m = list.find((x) => x.key === pick) ?? list[0], c = nightOf(t.art), house = useMemo(() => civic('observatory', t.art), [t]), stars = useMemo(() => (w ? nightSky(t.art, w, Math.max(300, h)) : ''), [t, w, h]);
  return <section className="night" ref={ref} aria-label="Five moons" style={{ '--night': c.top, '--low': c.low, '--pale': c.pale, '--lit': c.lit } as CSSProperties}>
    <svg className="night-sky" width="100%" height="100%" aria-hidden dangerouslySetInnerHTML={{ __html: stars }} />
    <div className={cx('moons', list.length > 3 && 'two-rows')} role="group" aria-label="Pick a moon">{list.map((x, i) => <button key={x.key} type="button" aria-pressed={x.key === m.key} className={cx(x.key === m.key && 'on')} style={{ '--i': i, '--drop': [18, 58, 30, 70, 40][i] + 'px' } as CSSProperties} onClick={() => setPick(x.key)}><i aria-hidden /><svg viewBox="0 0 100 100" aria-hidden dangerouslySetInnerHTML={{ __html: moon(x.level, t.art, x.key) }} /><span>{x.name}</span><span className="sr-only">{x.amount ? `, ${amount(x)} in four weeks` : ', nothing in four weeks'}</span></button>)}</div>
    <div className="night-foot">
      <svg className="night-house" viewBox={`0 ${-house.h} ${house.w} ${house.h}`} aria-hidden dangerouslySetInnerHTML={{ __html: house.svg }} />
      <div className="night-tell" aria-live="polite"><h2>{m.name}</h2>{m.amount ? <p>{amount(m)} in the last four weeks. {m.mostEnds ? `Its fullest four weeks held ${m.key === 'reading' ? mins(m.most) : m.most}, up to ${new Date(m.mostEnds).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.` : 'This is the fullest it has been.'}</p> : <p>A new moon. {m.feed}</p>}<small>A moon is full at your own fullest four weeks. They wane too; that is what moons do.</small></div>
    </div>
  </section>;
}

/* ---------- drawings ---------- */
type ShapeProps = { x?: number; y?: number; width?: number; height?: number; fill?: string };
/** A column cut by hand: soft shoulders on top, square on the line, never quite plumb. */
function Cut({ x = 0, y = 0, width = 0, height = 0, fill }: ShapeProps) { if (height < 0.5) return null; const r = Math.min(4, width / 2, height), j = ((Math.round(x * 7) % 5) - 2) * 0.24; return <path d={`M${x} ${y + height} L${x + j} ${y + r} Q${x + j} ${y} ${x + r + j} ${y} L${x + width - r + j} ${y + 0.5} Q${x + width + j} ${y + 0.5} ${x + width + j} ${y + r} L${x + width} ${y + height}Z`} fill={fill} />; }
function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Bar }[] }) { const b = active ? payload?.[0]?.payload : undefined; return b ? <div className="tipbox"><b>{b.secs ? mins(b.secs) : 'No reading'}</b><span>{b.long}</span>{b.what && <span>{b.what}</span>}</div> : null; }
function Time({ bars, span }: { bars: Bar[]; span: Span }) {
  const t = useTheme(), [ref, { w }] = useSize<HTMLDivElement>(), top = Math.max(...bars.map((b) => b.secs / 60)), ticks = steps(top), hours = ticks[ticks.length - 1] >= 180, tick = { fill: t.ui.soft, fontSize: 14, fontFamily: 'var(--body), serif' };
  return <div ref={ref} className="chart">{w > 0 && <BarChart width={w} height={230} data={bars.map((b) => ({ ...b, m: b.secs / 60 }))} margin={{ top: 10, right: 2, bottom: 0, left: 0 }} barCategoryGap={2} accessibilityLayer>
    <CartesianGrid vertical={false} stroke={t.ui.rule} /><XAxis dataKey="t" tickLine={false} axisLine={{ stroke: t.ui.faint }} tick={tick} interval={span === 'month' ? (w < 520 ? 3 : 1) : span === 'year' && w < 420 ? 1 : 0} height={26} />
    <YAxis width={hours ? 40 : 56} tickLine={false} axisLine={false} ticks={ticks} domain={[0, ticks[ticks.length - 1]]} tick={tick} tickFormatter={(v: number) => (v === 0 ? '0' : hours ? `${+(v / 60).toFixed(1)} h` : `${v} min`)} />
    <Tooltip cursor={{ fill: t.ui.wash }} content={<Tip />} isAnimationActive={false} /><Column dataKey="m" fill={t.ui.accent} maxBarSize={24} shape={<Cut />} isAnimationActive={false} />
  </BarChart>}</div>;
}
function Bars({ rows, show: say2 = (n) => String(n), none, more = 0, onMore }: { rows: Row[]; show?: (n: number) => string; none?: string; more?: number; onMore?: () => void }) {
  const top = Math.max(1, ...rows.map((r) => r.n)); if (!rows.length) return <p className="text-soft">{none}</p>;
  return <><ul className="bars">{rows.map((r) => <li key={r.key}><span className="bars-name">{r.dot && <i style={{ background: r.dot }} aria-hidden />}{r.name}</span><span className="bars-line"><i style={{ width: `${Math.max(1.5, (r.n / top) * 100)}%` }} aria-hidden /><b>{say2(r.n)}</b></span></li>)}</ul>{more > 0 && <Button look="text" small onClick={onMore}>{plural(more, 'more topic')} in the table</Button>}</>;
}
function Table({ head, rows }: { head: string[]; rows: string[][] }) { return rows.length ? <div className="twin"><table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j}>{c}</td> : <th key={j} scope="row">{c}</th>))}</tr>)}</tbody></table></div> : <p className="text-soft">Nothing in this stretch.</p>; }

/* ---------- constellation ---------- */
const short = (s: string) => (s.length > 21 ? s.slice(0, 19).replace(/[\s,:;]+\S*$/, '') + '…' : s);
function Stars({ ss, from, table, dep }: { ss: Parameters<typeof constellation>[0]; from: number; table: boolean; dep: unknown[] }) {
  const t = useTheme(), [ref, { w }] = useSize<HTMLDivElement>(), [on, setOn] = useState<string>();
  const sky: Sky = useMemo(() => (w ? constellation(ss, from, { w, most: w < 520 ? 6 : 11 }) : { stars: [], lines: [], h: 0 }), [ss, from, w, ...dep]), h = sky.h;
  const near = useMemo(() => new Set(on ? [on, ...sky.lines.flatMap(([a, b]) => (a === on ? [b] : b === on ? [a] : []))] : []), [on, sky]), star = sky.stars.find((s) => s.id === on), name = (id: string) => sky.stars.find((s) => s.id === id)?.name ?? '';
  const ties = sky.stars.filter((s) => s.kind !== 'book').map((s) => [s.name, sky.lines.filter(([a]) => a === s.id).map(([, b]) => name(b)).join(', ')]);
  const tell = !star ? undefined : star.kind === 'book' ? `${star.name} is joined to ${sky.lines.filter(([, b]) => b === star.id).map(([a]) => name(a)).join(', ')}.` : `${star.name} runs through ${sky.lines.filter(([a]) => a === star.id).map(([, b]) => name(b)).join(', ')}.`;
  return <div ref={ref}>{w > 0 && (!sky.lines.length ? <p className="text-soft">When two books you have read share a topic, or sit on the same board, a line appears between them.</p> : table ? <Table head={['What joins them', 'Books']} rows={ties} /> : <>
    <svg className="stars" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={`${sky.stars.filter((s) => s.kind === 'book').length} books and what they share`}>
      {sky.lines.map(([a, b]) => { const p = sky.stars.find((s) => s.id === a)!, q = sky.stars.find((s) => s.id === b)!, lit = on === a || on === b; return <path key={a + b} d={`M${p.x} ${p.y} Q${(p.x + q.x) / 2 + (q.y - p.y) * 0.05} ${(p.y + q.y) / 2 - (q.x - p.x) * 0.05} ${q.x} ${q.y}`} fill="none" stroke={lit ? t.ui.accent : t.ui.faint} strokeWidth={lit ? 2.4 : 1.4} strokeLinecap="round" />; })}
      {sky.stars.map((s) => <g key={s.id} role="button" tabIndex={0} aria-pressed={on === s.id} aria-label={s.name} className={cx('star', 'star-' + s.kind, on && !near.has(s.id) && 'far')} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`} onClick={() => setOn(on === s.id ? undefined : s.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOn(on === s.id ? undefined : s.id); } }}><rect x={-34} y={-18} width={68} height={48} fill="transparent" />{s.kind === 'book' ? <path d="M0 -10.5L3 -3.2 10.6 -3 4.6 2 6.7 9.6 0 5.2 -6.7 9.6 -4.6 2 -10.6 -3 -3 -3.2Z" /> : <circle r={s.kind === 'board' ? 5.5 : 4.5} />}<text y={s.kind === 'book' ? 26 : 21} textAnchor="middle">{short(s.name)}</text></g>)}
    </svg>
    <div className="stars-foot"><p aria-live="polite">{tell ?? <><span className="key key-book" aria-hidden />Books <span className="key key-topic" aria-hidden />What they share. Touch one to follow its lines.</>}</p>{star?.kind === 'book' && star.ref && <Button small onClick={() => go({ room: 'read', id: star.ref })}>Open it</Button>}{star?.kind === 'board' && star.ref && <Button small onClick={() => go({ room: 'ideas', id: star.ref })}>Open the board</Button>}</div>
  </>)}</div>;
}

/* ---------- history ---------- */
function History({ ss }: { ss: ReturnType<typeof all<'sessions'>> }) {
  const [n, setN] = useState(8), of = (h: number) => (h < 5 ? 'late at night' : h < 12 ? 'in the morning' : h < 17 ? 'in the afternoon' : h < 22 ? 'in the evening' : 'late at night'); if (!ss.length) return <p className="text-soft">Nothing in this stretch.</p>;
  return <><ul className="log">{ss.slice(0, n).map((s) => { const b = s.book ? get('books', s.book) : undefined, p = s.poem ? get('poems', s.poem) : undefined, d = when(s.start); return <li key={s.id}><Icon name={s.mode === 'listen' ? 'speaker' : s.poem ? 'poetry' : 'read'} size={20} /><span><b>{b || p ? <button type="button" onClick={() => go(b ? { room: 'read', id: b.id } : { room: 'poetry', id: p!.id })}>{(b ?? p)!.title}</button> : 'A book that has moved out'}</b><small>{d[0].toUpperCase() + d.slice(1)} {of(new Date(s.start).getHours())}{s.demo ? ', sample' : ''}</small></span><span className="log-n">{mins(s.secs)}</span></li>; })}</ul>{ss.length > n && <Button small look="text" onClick={() => setN(n + 20)}>Show earlier sittings</Button>}</>;
}
void Icon;
