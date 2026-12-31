'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { all, drop, get, patch, put, setPrefs, useAll, usePrefs } from '../lib/store';
import { lastRead } from '../lib/books';
import { go, href } from '../lib/router';
import { isPreview, openLink, saveFile, useStatus } from '../lib/platform';
import { addDays, busyFrom, clock, dayName, dayOf, freeTimes, googleForm, ics, keptBy, longDay, moonAge, moonLit, moonWord, nextPhase, phaseOn, planFor, spread, titleFor, usualTimes, type Busy, type Plan } from '../lib/almanac';
import { createEvent, deleteEvent, disconnect, moveEvent, useGoogle, type GEvent } from '../lib/gcal';
import type { Appointment, Id, Session } from '../lib/types';
import { moon } from './obs/moon';
import { Icon } from '../ui/icons';
import { Button, Choice, Field, IconButton, Input, Page, Select, Sheet, Toggle, cx, mins, plural, say, useTheme } from '../ui/kit';

type Open = { k: 'plan'; a?: Appointment; day?: number } | { k: 'deadline'; a?: Appointment; day?: number } | { k: 'item'; id: Id } | { k: 'google'; e: GEvent } | { k: 'few' };
const monthOf = (t: number) => { const d = new Date(dayOf(t)); d.setDate(1); return d.getTime(); };
const firstDay = () => { try { const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 1; } catch { return 1; } };
const link = (a: Appointment) => new URL(href(a.book ? { room: 'read', id: a.book } : { room: 'almanac' }), isPreview ? location.href.split('#')[0] : location.origin).href;
export const begin = (a: { book?: Id; mins: number }) => { try { sessionStorage.setItem('candle', String(a.mins)); } catch { /* the candle is optional */ } const b = a.book && get('books', a.book); go(b ? { room: 'read', id: b.id } : 'read'); };

/** Time to read, a few moons, and nothing that scolds. */
export default function Almanac() {
  const list = useAll('appointments'), sessions = useAll('sessions'), now = useMinute(), today = dayOf(now), [month, setMonth] = useState(() => monthOf(Date.now())), [day, setDay] = useState(today), [open, setOpen] = useState<Open | null>(null);
  const start = useMemo(() => { const d = new Date(month), f = firstDay() % 7; return addDays(month, -((d.getDay() - f + 7) % 7)); }, [month]), weeks = Math.ceil((Math.round((monthOf(addDays(month, 32)) - start) / 864e5)) / 7), g = useGoogle(start, addDays(start, weeks * 7 + 14));
  const on = (t: number) => { const z = addDays(t, 1); return { plans: list.filter((a) => a.start >= t && a.start < z).sort((a, b) => a.start - b.start), read: sessions.filter((s) => s.start >= t && s.start < z).sort((a, b) => a.start - b.start), google: g.events.filter((e) => e.start < z && e.end > t && !(e.mine && list.some((a) => a.ref === e.id))) }; };
  const pick = (t: number) => { setDay(t); if (monthOf(t) !== month) setMonth(monthOf(t)); }, turn = (n: number) => { const m = monthOf(addDays(month, n > 0 ? 32 : -2)); setMonth(m); setDay(m === monthOf(today) ? today : m); }, here = on(day), later = list.filter((a) => a.start >= Math.max(now, addDays(day, 1)) && !a.done).sort((a, b) => a.start - b.start).slice(0, 5), busy = busyFrom(list, g.events);
  return <Page title="Reading almanac" lead="Small sittings, kept where you can see them." act={<Button look="solid" icon="almanac" onClick={() => setOpen({ k: 'plan', day })}>Plan a sitting</Button>}>
    <div className="almanac"><div>
      <div className="month-head"><h2 aria-live="polite">{new Date(month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>{month !== monthOf(today) && <Button small look="text" onClick={() => pick(today)}>Today</Button>}<IconButton icon="back" label="Month before" onClick={() => turn(-1)} /><IconButton icon="next" label="Month after" onClick={() => turn(1)} /></div>
      <Grid start={start} weeks={weeks} month={month} day={day} today={today} on={on} pick={pick} />
      <Tonight t={day === today ? now : day + 21 * 36e5} today={day === today} />
    </div><div>
      <section aria-label={longDay(day)}><div className="index-head"><h2>{dayName(day)}</h2>{Math.abs(day - today) < 7 * 864e5 && <p className="text-soft">{longDay(day)}</p>}</div>
        <ul className="agenda">{here.google.map((e) => <li key={'g' + e.id}><button type="button" onClick={() => setOpen({ k: 'google', e })}><span className="at">{e.allDay ? 'All day' : clock(e.start)}</span><span><b>{e.title}</b><small>Google Calendar</small></span></button></li>)}{here.plans.map((a) => <Item key={a.id} a={a} now={now} onOpen={() => setOpen({ k: 'item', id: a.id })} />)}{here.read.filter((s) => s.secs >= 60).map((s) => <Read key={s.id} s={s} />)}</ul>
        {!here.google.length && !here.plans.length && !here.read.length && <p className="text-soft">{day < today ? 'Nothing written down for this day.' : 'Nothing planned. That is allowed.'}</p>}
        <div className="flex flex-wrap gap-2 pt-3">{day >= today && <Button icon="plus" onClick={() => setOpen({ k: 'plan', day })}>Sit down with a book</Button>}<Button look="text" onClick={() => setOpen({ k: 'deadline', day: day > today ? day : addDays(today, 7) })}>Add a date to finish by</Button></div></section>
      {later.length > 0 && <section><div className="index-head"><h2>After that</h2></div><ul className="agenda">{later.map((a) => <Item key={a.id} a={a} now={now} full onOpen={() => setOpen({ k: 'item', id: a.id })} />)}</ul></section>}
      <section><div className="index-head"><h2>Finding time</h2></div><Usual /><div className="flex flex-wrap items-center gap-2 pt-2"><Button icon="clock" onClick={() => setOpen({ k: 'few' })}>Suggest a few sittings</Button></div><RemindMe /></section>
      <Google g={g} />
    </div></div>
    {open?.k === 'plan' && <PlanSheet a={open.a} day={open.day} busy={busyFrom(list, g.events, open.a?.id)} google={g.on} onClose={() => { setOpen(null); void g.load(); }} onDay={pick} />}
    {open?.k === 'deadline' && <Deadline a={open.a} day={open.day} busy={busy} onClose={() => setOpen(null)} />}
    {open?.k === 'few' && <Few busy={busy} onClose={() => setOpen(null)} />}
    {open?.k === 'item' && get('appointments', open.id) && <ItemSheet a={list.find((x) => x.id === open.id)!} now={now} google={g.on} onClose={() => { setOpen(null); void g.load(); }} onMove={(a) => setOpen(a.kind === 'deadline' ? { k: 'deadline', a } : { k: 'plan', a })} />}
    {open?.k === 'google' && <Sheet title={open.e.title} onClose={() => setOpen(null)}><p>{longDay(open.e.start)}{open.e.allDay ? ', all day' : `, ${clock(open.e.start)} to ${clock(open.e.end)}`}.</p><p className="pt-2 text-soft">This is from Google Calendar. Marginalia only reads it, so that sittings keep clear of it.</p></Sheet>}
  </Page>;
}
function useMinute() { const [t, set] = useState(() => Date.now()); useEffect(() => { const i = setInterval(() => set(Date.now()), 30e3); return () => clearInterval(i); }, []); return t; }

/* ---------- the month ---------- */
type On = (t: number) => { plans: Appointment[]; read: Session[]; google: GEvent[] };
function Grid({ start, weeks, month, day, today, on, pick }: { start: number; weeks: number; month: number; day: number; today: number; on: On; pick: (t: number) => void }) {
  const box = useRef<HTMLDivElement>(null), moved = useRef(false); useEffect(() => { if (moved.current) { moved.current = false; box.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); } }, [day]);
  const keys = (e: KeyboardEvent) => { const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -28, PageDown: 28 }[e.key]; if (by === undefined) return; e.preventDefault(); moved.current = true; pick(addDays(day, by)); };
  return <div className="month" ref={box} role="group" aria-label="Days" onKeyDown={keys}>{Array.from({ length: 7 }, (_, i) => <span key={i} className="week-day" aria-hidden>{new Date(addDays(start, i)).toLocaleDateString(undefined, { weekday: 'short' })}</span>)}
    {Array.from({ length: weeks * 7 }, (_, i) => { const t = addDays(start, i), d = on(t), ph = phaseOn(t), sits = d.plans.filter((a) => a.kind === 'session'), ends = d.plans.some((a) => a.kind === 'deadline'), read = d.read.reduce((n, s) => n + s.secs, 0); return <button key={t} type="button" tabIndex={t === day ? 0 : -1} aria-pressed={t === day} aria-current={t === today ? 'date' : undefined} className={cx('cal-day', monthOf(t) !== month && 'other', t < today && 'gone')} onClick={() => pick(t)} aria-label={[longDay(t), sits.length && `${plural(sits.length, 'sitting')} planned`, ends && 'a date to finish by', d.google.length && plural(d.google.length, 'event'), read >= 60 && `read for ${mins(read)}`, ph !== undefined && ['new moon', 'first quarter', 'full moon', 'last quarter'][ph]].filter(Boolean).join(', ')}>
      <b>{new Date(t).getDate()}</b>{ph !== undefined && <Phase q={ph} />}<span className="dots">{read >= 60 && <i className="was" />}{sits.slice(0, 3).map((a) => <i key={a.id} className="will" />)}{ends && <i className="end" />}{d.google.length > 0 && <i className="other-cal" />}</span></button>; })}</div>;
}
const Phase = ({ q }: { q: number }) => <svg className="phase" viewBox="0 0 16 16" width="13" height="13" aria-hidden><circle cx="8" cy="8" r="6.4" fill={q === 2 ? 'var(--lamp)' : q === 0 ? 'var(--ink)' : 'var(--paper)'} stroke="var(--ink)" strokeWidth="1.3" />{q === 1 && <path d="M8 1.6a6.4 6.4 0 010 12.8z" fill="var(--lamp)" />}{q === 3 && <path d="M8 1.6a6.4 6.4 0 000 12.8z" fill="var(--lamp)" />}</svg>;
function Tonight({ t, today }: { t: number; today: boolean }) {
  const th = useTheme(), age = moonAge(t), full = nextPhase(t, 2), nu = nextPhase(t, 0), next = full < nu ? { w: 'Full', at: full } : { w: 'New', at: nu }, d = (x: number) => new Date(x).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  return <div className="tonight"><svg viewBox="0 0 100 100" aria-hidden style={{ scale: age > 0.5 ? '-1 1' : undefined } as CSSProperties} dangerouslySetInnerHTML={{ __html: moon(moonLit(age), th.art, 'almanac') }} /><p><b>{moonWord(t)}{today ? ' tonight' : ''}</b><span>{next.w} moon on {d(next.at)}</span></p></div>;
}

/* ---------- the day ---------- */
function Item({ a, now, full, onOpen }: { a: Appointment; now: number; full?: boolean; onOpen: () => void }) {
  const b = a.book ? get('books', a.book) : undefined, over = a.start + a.mins * 60e3 < now, kept = a.kind === 'session' && (a.done || (a.start < now && !!keptBy(a))), soon = a.kind === 'session' && !over && a.start - now < 20 * 60e3;
  return <li className={cx(kept && 'kept', over && !kept && 'past')}><button type="button" onClick={onOpen}><span className="at">{a.kind === 'deadline' ? <Icon name="tag" size={20} /> : clock(a.start)}</span><span><b>{b && a.kind === 'session' ? b.title : a.title}</b><small>{[full && (a.kind === 'deadline' ? longDay(a.start) : dayName(a.start)), a.kind === 'deadline' ? 'a date to finish by' : plural(a.mins, 'minute'), kept && 'you read then', a.ref && 'also in Google Calendar'].filter(Boolean).join(', ')}</small></span></button>{soon && !kept && <Button small look="solid" onClick={() => begin(a)}>Begin</Button>}</li>;
}
const Read = ({ s }: { s: Session }) => { const b = s.book ? get('books', s.book) : undefined, p = s.poem ? get('poems', s.poem) : undefined; return <li className="kept"><div><span className="at">{clock(s.start)}</span><span><b>{(b ?? p)?.title ?? 'A book that has moved out'}</b><small>You read for {mins(s.secs)}{s.demo ? ', sample' : ''}</small></span></div></li>; };
function ItemSheet({ a, now, google, onClose, onMove }: { a: Appointment; now: number; google: boolean; onClose: () => void; onMove: (a: Appointment) => void }) {
  const b = a.book ? get('books', a.book) : undefined, [ask, setAsk] = useState<'go' | 'add' | null>(null), [busy, setBusy] = useState(false), over = a.start + a.mins * 60e3 < now, plan = a.kind === 'deadline' && b ? planFor(b, a.start) : null;
  const letGo = () => { const was = { ...a }; drop('appointments', a.id); onClose(); say(a.kind === 'deadline' ? 'Date taken away.' : 'Let go. The book will not mind.', { act: { t: 'Undo', go: () => put('appointments', was) } }); };
  const run = async (f: () => Promise<unknown>, done: () => void) => { setBusy(true); try { await f(); done(); } catch (e) { say((e as Error).message, { kind: 'warn' }); } finally { setBusy(false); } };
  if (ask === 'add') return <Approve title="Create this in Google Calendar?" a={a} yes="Create the event" busy={busy} onNo={() => setAsk(null)} onYes={() => void run(async () => { const r = await createEvent(a); patch('appointments', a.id, { ref: r.id }); }, () => { onClose(); say('Created in Google Calendar.'); })} />;
  if (ask === 'go') return <Approve title="Also delete it in Google Calendar?" a={a} yes="Delete it there too" no="Only here" busy={busy} onNo={letGo} onYes={() => void run(() => deleteEvent(a.ref!), letGo)} />;
  return <Sheet title={b && a.kind === 'session' ? b.title : a.title} onClose={onClose} foot={<>{a.kind === 'session' ? <Button look="solid" onClick={() => { onClose(); begin(a); }}>{over ? 'Read now instead' : 'Read now'}</Button> : b && <Button look="solid" onClick={() => { onClose(); go({ room: 'read', id: b.id }); }}>Open the book</Button>}<Button onClick={() => onMove(a)}>{over && a.kind === 'session' ? 'Move it to another time' : 'Change it'}</Button></>}><div className="stack">
    <p>{longDay(a.start)}{a.kind === 'session' && `, ${clock(a.start)}, for ${plural(a.mins, 'minute')}`}.</p>{over && a.kind === 'session' && !keptBy(a) && <p className="text-soft">This one went by. That happens. Move it, or let it go.</p>}{plan && <Paced p={plan} />}
    {!over && <Elsewhere list={[a]} />}{google && !over && a.kind === 'session' && !a.ref && <Button look="text" onClick={() => setAsk('add')}>Create it in the connected Google Calendar</Button>}
    <Button look="text" icon="trash" onClick={() => (a.ref && google ? setAsk('go') : letGo())}>{a.kind === 'deadline' ? 'Take this date away' : 'Let it go'}</Button>
  </div></Sheet>;
}
/** Google Calendar is changed only from here, after the exact change has been read. */
function Approve({ title, a, yes, no = 'Not now', busy, onYes, onNo }: { title: string; a: Appointment; yes: string; no?: string; busy: boolean; onYes: () => void; onNo: () => void }) { return <Sheet title={title} onClose={onNo} foot={<><Button look="solid" disabled={busy} onClick={onYes}>{busy ? 'One moment' : yes}</Button><Button look="text" onClick={onNo}>{no}</Button></>}><dl className="approve"><dt>Event</dt><dd>{a.title}</dd><dt>When</dt><dd>{longDay(a.start)}, {clock(a.start)} to {clock(a.start + a.mins * 60e3)}</dd><dt>Calendar</dt><dd>Marginalia reading</dd></dl></Sheet>; }
/** Real reminders, without connecting anything: the phone's own calendar does the ringing. */
function Elsewhere({ list }: { list: Appointment[] }) {
  return <div className="elsewhere"><p><b>Want a reminder that rings?</b> Put it in your phone’s calendar.</p><div className="flex flex-wrap gap-2">{list.length === 1 && <Button small onClick={() => openLink(googleForm(list[0], link(list[0])))}>Google Calendar</Button>}<Button small onClick={() => void saveFile('reading.ics', ics(list, link), 'text/calendar;charset=utf-8')}>{list.length === 1 ? 'Apple or another calendar' : 'Calendar file for all of them'}</Button></div></div>;
}

/* ---------- planning ---------- */
const LENGTHS = [5, 10, 15, 25, 45];
function Lengths({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [own, setOwn] = useState(!LENGTHS.includes(value)); return <><Choice label="How long" value={own ? 'own' : String(value)} onChange={(v) => { if (v === 'own') setOwn(true); else { setOwn(false); onChange(+v); } }} options={[...LENGTHS.map((n) => ({ v: String(n), t: String(n) })), { v: 'own', t: 'Other' }]} />{own && <Field label="Minutes" inline><Input type="number" inputMode="numeric" min={1} max={240} value={value} onChange={(e) => onChange(Math.max(1, Math.min(240, +e.target.value || 1)))} /></Field>}</>;
}
function BookPick({ value, onChange, none = 'Whatever I feel like' }: { value: string; onChange: (v: string) => void; none?: string }) { const books = useAll('books').filter((b) => b.format !== 'bookmark' && (b.state !== 'completed' || b.id === value)).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0) || a.title.localeCompare(b.title)); return <Select value={value} onChange={onChange} options={[{ v: '', t: none }, ...books.map((b) => ({ v: b.id as string, t: b.title }))]} />; }
const local = (t: number) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };
function PlanSheet({ a, day, busy, google, onClose, onDay }: { a?: Appointment; day?: number; busy: Busy[]; google: boolean; onClose: () => void; onDay: (t: number) => void }) {
  const p = usePrefs(), [book, setBook] = useState<string>(a ? a.book ?? '' : lastRead(all('books'))?.id ?? ''), [len, setLen] = useState(a?.mins ?? p.session.mins), [own, setOwn] = useState(''), [at, setAt] = useState<number>(), [done, setDone] = useState<Appointment>(), [sending, setSending] = useState(false), [both, setBoth] = useState(!!a?.ref);
  const times = useMemo(() => freeTimes(len, busy, { from: day }), [len, day, busy.length]), chosen = own ? new Date(own).getTime() : at !== undefined && times.includes(at) ? at : times[0], ok = Number.isFinite(chosen); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    const x = { title: titleFor(book || undefined), start: chosen, mins: len, book: book || undefined, kind: 'session' as const, where: 'here' as const };
    if (a) { if (a.ref && google && both) { setSending(true); try { await moveEvent({ ...a, ...x }); } catch (e) { say((e as Error).message, { kind: 'warn' }); setSending(false); return; } setSending(false); } patch('appointments', a.id, { ...x, done: false }); onDay(dayOf(chosen)); onClose(); say(`Moved to ${dayName(chosen).toLowerCase()}, ${clock(chosen)}.`); return; }
    const n = put('appointments', x); setPrefs((q) => ({ session: { ...q.session, mins: len } })); onDay(dayOf(chosen)); setDone(n);
  };
  if (done) return <Planned a={done} google={google} onClose={onClose} />;
  return <Sheet title={a ? 'Move this sitting' : 'Plan a sitting'} onClose={onClose} foot={<Button look="solid" disabled={!ok || sending} onClick={() => void save()}>{a ? 'Move it' : 'Plan it'}</Button>}><div className="stack">
    <Field label="With"><BookPick value={book} onChange={setBook} /></Field>
    <div><span className="field-label">For how many minutes</span><Lengths value={len} onChange={setLen} /></div>
    <div role="radiogroup" aria-label="When"><span className="field-label">When</span><div className="times">{times.map((t) => <button key={t} type="button" role="radio" aria-checked={!own && t === chosen} className={cx(!own && t === chosen && 'on')} onClick={() => { setOwn(''); setAt(t); }}><b>{clock(t)}</b><span>{dayName(t)}</span></button>)}</div></div>
    <Field label="Or your own time"><Input type="datetime-local" value={own || (a && at === undefined ? local(a.start) : '')} min={local(Date.now())} onChange={(e) => setOwn(e.target.value)} /></Field>
    {ok && busy.some((b) => chosen < b.end && chosen + len * 60e3 > b.start) && <p className="text-soft">Something else is already there at that time. You can still plan it.</p>}
    {a?.ref && google && <Toggle label="Move it in Google Calendar too" on={both} onChange={setBoth} />}
  </div></Sheet>;
}
function Planned({ a, google, onClose }: { a: Appointment; google: boolean; onClose: () => void }) {
  const [sent, setSent] = useState<'no' | 'busy' | 'yes'>('no'), send = async () => { setSent('busy'); try { const r = await createEvent(a); patch('appointments', a.id, { ref: r.id }); setSent('yes'); } catch (e) { setSent('no'); say((e as Error).message, { kind: 'warn' }); } };
  return <Sheet title="Planned" onClose={onClose} foot={<Button look="solid" onClick={onClose}>Done</Button>}><div className="stack"><p>{a.title}, {dayName(a.start).toLowerCase()} at {clock(a.start)}, for {plural(a.mins, 'minute')}. Stopping early counts.</p>
    {google && (sent === 'yes' ? <p>It is in Google Calendar as well, in the calendar called Marginalia reading.</p> : <div className="elsewhere"><p><b>Create it in Google Calendar too?</b> {a.title}, {longDay(a.start)}, {clock(a.start)} to {clock(a.start + a.mins * 60e3)}, in the calendar called Marginalia reading.</p><Button small disabled={sent === 'busy'} onClick={() => void send()}>Create the event</Button></div>)}
    {!google && <Elsewhere list={[a]} />}</div></Sheet>;
}
const about = (m: number) => (m < 90 ? plural(m, 'minute') : `${(m / 60).toFixed(1).replace(/\.0$/, '')} hours`);
const Paced = ({ p }: { p: Plan }) => <p>{p.per > 90 ? `About ${about(p.left)} of reading is left, which would be ${about(p.per)} a day. That is a lot. You could read the parts you need most, or choose a later date.` : p.per < 5 ? `About ${about(p.left)} of reading is left. A few minutes now and then will do.` : `About ${about(p.per)} a day would finish it.`} <span className="text-soft">{p.own ? 'Worked out from your own pace.' : 'Worked out from an ordinary reading pace, until there is enough of yours to go by.'}</span></p>;
/** Proposed sittings, each with its own tick. Only the ticked ones are added. */
function Proposals({ times, book, len, onClose, act = 'Add' }: { times: number[]; book?: Id; len: number; onClose: () => void; act?: string }) {
  const [off, setOff] = useState<number[]>([]), kept = times.filter((t) => !off.includes(t)), add = () => { kept.forEach((t) => put('appointments', { title: titleFor(book), start: t, mins: len, book, kind: 'session', where: 'here' })); onClose(); say(`${plural(kept.length, 'sitting')} added.`); };
  if (!times.length) return <p className="text-soft">No free time turned up before then. Your own time in “Plan a sitting” always works.</p>;
  return <><ul className="proposals">{times.map((t) => <li key={t}><Toggle label={`${dayName(t)}, ${clock(t)}`} on={!off.includes(t)} onChange={(v) => setOff(v ? off.filter((x) => x !== t) : [...off, t])} /></li>)}</ul><Button look="solid" disabled={!kept.length} onClick={add}>{act} {plural(kept.length, 'sitting')}</Button></>;
}
function Deadline({ a, day, busy, onClose }: { a?: Appointment; day?: number; busy: Busy[]; onClose: () => void }) {
  const [book, setBook] = useState<string>(a?.book ?? ''), b = book ? get('books', book) : undefined, [title, setTitle] = useState(a?.title ?? ''), [date, setDate] = useState(() => local(a?.start ?? day ?? addDays(Date.now(), 7)).slice(0, 10)), [step, setStep] = useState(0);
  const at = new Date(date + 'T00:00').getTime(), ok = Number.isFinite(at) && (!!b || !!title.trim()), name = title.trim() || (b ? `Finish ${b.title}` : ''), plan = b && ok ? planFor(b, at) : null, times = useMemo(() => (step && plan ? spread(plan.count, plan.len, at, busy) : []), [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => { const x = { title: name, start: at, mins: 0, book: book || undefined, kind: 'deadline' as const, where: 'here' as const }; if (a) patch('appointments', a.id, x); else put('appointments', x); if (plan && plan.left > 4) setStep(1); else { onClose(); say('Date written down.'); } };
  if (step) return <Sheet title="Written down" onClose={onClose}><div className="stack"><Paced p={plan!} /><p>Here is one way to spread it, {plural(plan!.len, 'minute')} at a time. Keep the ones that suit you.</p><Proposals times={times} book={book} len={plan!.len} onClose={onClose} /></div></Sheet>;
  return <Sheet title={a ? 'Change this date' : 'A date to finish by'} onClose={onClose} foot={<Button look="solid" disabled={!ok} onClick={save}>{a ? 'Change it' : 'Write it down'}</Button>}><div className="stack">
    <Field label="Which book"><BookPick value={book} onChange={setBook} none="Not one of my books" /></Field><Field label="What it is for" hint={b ? 'Leave it empty to call it “Finish” and the title.' : undefined}><Input value={title} maxLength={120} placeholder={b ? `Finish ${b.title}` : 'Essay on empire, seminar, book club'} onChange={(e) => setTitle(e.target.value)} /></Field>
    <Field label="Date"><Input type="date" value={date} min={local(Date.now()).slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></Field>{plan && <Paced p={plan} />}
  </div></Sheet>;
}
function Few({ busy, onClose }: { busy: Busy[]; onClose: () => void }) {
  const p = usePrefs(), [book, setBook] = useState<string>(lastRead(all('books'))?.id ?? ''), [n, setN] = useState('3'), [len, setLen] = useState(p.session.mins), times = useMemo(() => spread(+n, len, addDays(Date.now(), 6), busy), [n, len, busy.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Sheet title="A few sittings this week" onClose={onClose}><div className="stack"><Field label="With"><BookPick value={book} onChange={setBook} /></Field><div><span className="field-label">For how many minutes</span><Lengths value={len} onChange={setLen} /></div><div><span className="field-label">How many</span><Choice label="How many" value={n} onChange={setN} options={['2', '3', '5'].map((v) => ({ v, t: v }))} /></div><Proposals key={times.join()} times={times} book={book || undefined} len={len} onClose={onClose} /></div></Sheet>;
}
function Usual() { const sessions = useAll('sessions'), u = useMemo(usualTimes, [sessions]), w = u.times.slice(0, 2).sort((a, b) => a - b).map((m) => { const d = new Date(); d.setHours(0, m, 0, 0); return clock(d.getTime()); }); return <p className="text-soft">{u.known ? `You usually read around ${w.join(' and ')}. Suggestions start there, and keep clear of what is already planned.` : 'Suggestions start from quiet hours, and will follow your own once there are a few sittings to go by.'}</p>; }
function RemindMe() { const p = usePrefs(); return <Toggle label="Say so when a sitting begins" hint="Only while Marginalia is open, and never while you are reading." on={p.session.remind} onChange={(remind) => setPrefs((q) => ({ session: { ...q.session, remind } }))} />; }

/* ---------- Google ---------- */
function Google({ g }: { g: ReturnType<typeof useGoogle> }) {
  const s = useStatus(), [busy, setBusy] = useState(false), stop = async () => { setBusy(true); try { await disconnect(); say('Google Calendar is disconnected, and its key has been thrown away.'); location.reload(); } catch (e) { say((e as Error).message, { kind: 'warn' }); } finally { setBusy(false); } };
  return <section><div className="index-head"><h2>Google Calendar</h2>{s.calendar === 'ready' && <p className="text-soft">{s.account ? `Connected as ${s.account}` : 'Connected'}</p>}</div>
    {s.calendar === 'ready' ? <><p>{g.error ? g.error : 'Your events are shown here so sittings can keep clear of them. Marginalia writes only into its own calendar, and only when you say so.'}</p><div className="flex flex-wrap gap-2 pt-3">{g.error && <Button small onClick={() => void g.load()}>Try again</Button>}<Button small disabled={busy} onClick={() => void stop()}>Disconnect</Button></div></>
      : s.calendar === 'connect' ? <><p>Marginalia would ask Google for two things: to see your events, so sittings keep clear of them, and to make one calendar of its own for sittings you approve. It cannot change your other calendars.</p><a className="btn btn-line mt-3" href="/api/calendar/connect">Connect Google Calendar</a></>
        : s.calendar === 'checking' ? <p className="text-soft">Looking for it.</p> : <p className="text-soft">{s.calendar === 'setup' ? s.note === 'sign-in' ? 'Sign in under Settings, Your data, and it can be connected here.' : 'This copy of Marginalia has no Google key yet. The README explains how to add one.' : 'Not connected. That needs the hosted copy of Marginalia, which can keep a Google key safely. Until then, open any sitting and put it in your calendar from there.'}</p>}</section>;
}
