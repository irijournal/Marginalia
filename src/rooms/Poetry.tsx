'use client';
import { useDeferredValue, useMemo, useState } from 'react';
import { patch, put, useAll } from '../lib/store';
import { go, href } from '../lib/router';
import { api, useStatus } from '../lib/platform';
import { note } from '../lib/life';
import { guessMotif } from '../lib/design';
import type { Poem } from '../lib/types';
import { POETS, slugOf } from '../data/poets';
import { Icon } from '../ui/icons';
import { Button, Empty, Field, IconButton, Input, Motif, Page, Sheet, TextArea, cx, plural, say } from '../ui/kit';
import { LISTS, PoemView } from './PoemView';

const firstLine = (p: Poem) => (p.lines.find((l) => l.trim()) ?? p.title).trim().replace(/[,;:.—]+$/, '');
const last = (s: string) => s.split(' ').pop() ?? s;
const key = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '');

export default function Poetry({ id, sub }: { id?: string; sub?: string }) {
  if (id === 'poet') return <Poet slug={sub ?? ''} />;
  if (id && id !== 'add') return <PoemView key={id} id={id} />;
  return <Pavilion adding={id === 'add'} />;
}

function Pavilion({ adding }: { adding: boolean }) {
  const poems = useAll('poems'), [f, setF] = useState(''), [raw, setRaw] = useState(''), q = useDeferredValue(raw.trim().toLowerCase()), [by, setBy] = useState<'line' | 'poet'>('line'), [add, setAdd] = useState(adding), [turn, setTurn] = useState(0);
  const lists = useMemo(() => { const m = new Map<string, number>(); poems.forEach((p) => p.lists.forEach((l) => m.set(l, (m.get(l) ?? 0) + 1))); return [...m].sort((a, b) => (LISTS.indexOf(a[0]) + 99) % 99 - (LISTS.indexOf(b[0]) + 99) % 99); }, [poems]);
  const poets = useMemo(() => { const m = new Map<string, number>(); poems.forEach((p) => m.set(p.poet, (m.get(p.poet) ?? 0) + 1)); return [...m].sort((a, b) => last(a[0]).localeCompare(last(b[0]))); }, [poems]);
  const today = poems.length ? poems[(Math.floor(Date.now() / 864e5) * 7 + turn * 11) % poems.length] : undefined;
  const shown = useMemo(() => { const [k, v] = [f.slice(0, f.indexOf(':')), f.slice(f.indexOf(':') + 1)]; return poems.filter((p) => (!f || (f === 'fav:' ? p.fav : f === 'mine:' ? p.source.kind !== 'anthology' : k === 'list' ? p.lists.includes(v) : true)) && (!q || [p.title, p.poet, ...p.lines].join(' ').toLowerCase().includes(q))).sort((a, b) => (by === 'poet' ? last(a.poet).localeCompare(last(b.poet)) || a.title.localeCompare(b.title) : key(firstLine(a)).localeCompare(key(firstLine(b))))); }, [poems, f, q, by]);
  const row = (v: string, t: string, n: number) => <button key={v} type="button" aria-pressed={f === v} onClick={() => setF(f === v ? '' : v)}><span>{t}</span><small>{n}</small></button>;
  const margin = <><div className="margin-list"><button type="button" aria-pressed={!f} onClick={() => setF('')}><span>Every poem</span><small>{poems.length}</small></button>{row('fav:', 'Favourites', poems.filter((p) => p.fav).length)}{row('mine:', 'Added by you', poems.filter((p) => p.source.kind !== 'anthology').length)}</div>
    <div><h2>Collections</h2><div className="margin-list">{lists.map(([l, n]) => row('list:' + l, l, n))}</div></div>
    <div><h2>Poets</h2><div className="margin-list">{poets.map(([p, n]) => <a key={p} href={href({ room: 'poetry', id: 'poet', sub: slugOf(p) })} onClick={(e) => { e.preventDefault(); go({ room: 'poetry', id: 'poet', sub: slugOf(p) }); }}><span>{p}</span><small>{n}</small></a>)}</div></div></>;
  return <><Page title="Poetry room" margin={margin} marginLabel="Collections and poets" act={<Button icon="plus" onClick={() => setAdd(true)}>Add a poem</Button>}>
    {!poems.length ? <Empty motif="swallow" title="No poems yet" act={<Button look="solid" icon="plus" onClick={() => setAdd(true)}>Add a poem</Button>}>Paste one you love. Its line breaks stay exactly where the poet put them.</Empty> : <>
      {today && !f && !q && <Today p={today} next={() => setTurn((n) => n + 1)} />}
      <div className="index-head"><h2>{f ? (f === 'fav:' ? 'Favourites' : f === 'mine:' ? 'Added by you' : f.slice(5)) : by === 'line' ? 'Index of first lines' : 'Index of poets'}</h2>{f && <Button small look="text" onClick={() => setF('')}>Show every poem</Button>}</div>
      <div className="mb-3 flex flex-wrap items-center gap-2"><div className="min-w-44 flex-1"><Input type="search" aria-label="Find a poem" placeholder="A word, a line, a poet" value={raw} onChange={(e) => setRaw(e.target.value)} /></div><Button small look="text" onClick={() => setBy(by === 'line' ? 'poet' : 'line')}>{by === 'line' ? 'Sort by poet' : 'Sort by first line'}</Button></div>
      {shown.length ? <Lines poems={shown} /> : <p className="py-8 text-soft">{f === 'fav:' && !q ? 'Tap the heart on a poem and it will wait for you here.' : f === 'mine:' && !q ? 'Poems you paste in or bring from a link will be listed here.' : 'No poem here has those words.'}</p>}
    </>}
  </Page>{add && <AddPoem onClose={() => { setAdd(false); if (adding) go('poetry', true); }} />}</>;
}
function Today({ p, next }: { p: Poem; next: () => void }) {
  const lines: string[] = []; for (const l of p.lines) { if (!l.trim()) { if (lines.length) break; continue; } lines.push(l); if (lines.length === 4) break; }
  return <section className="today" aria-label="A poem for today"><Motif name={guessMotif(p.title + ' ' + p.lines.slice(0, 4).join(' '), p.poet, 'poetry', p.id)} size={128} tilt={-3} className="today-art" />
    <div><blockquote lang={p.lang} onClick={() => go({ room: 'poetry', id: p.id })}>{lines.map((l, i) => <p key={i}>{l}</p>)}</blockquote><p className="today-by">{p.title}, <span className="text-soft">{p.poet}</span></p>
      <div className="mt-3 flex flex-wrap gap-2"><Button look="solid" onClick={() => go({ room: 'poetry', id: p.id })}>Read it</Button><Button look="text" onClick={next}>Another one</Button></div></div></section>;
}
const same = (a: string, b: string) => { const f = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); return f(a).startsWith(f(b)) || f(b).startsWith(f(a)); };
const under = (p: Poem, bare?: boolean) => { const w = [!same(p.title, firstLine(p)) && p.title, !bare && p.poet, p.known ? 'known by heart' : p.last ? 'read' : ''].filter(Boolean).join(', '); return w ? w[0].toUpperCase() + w.slice(1) : p.year ?? ''; };
function Lines({ poems, bare }: { poems: Poem[]; bare?: boolean }) {
  return <ul className="first-lines">{poems.map((p) => <li key={p.id}><a href={href({ room: 'poetry', id: p.id })} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go({ room: 'poetry', id: p.id }); }}><b lang={p.lang}>{firstLine(p)}</b><span>{under(p, bare)}</span></a><IconButton icon="heart" size={19} on={!!p.fav} label={p.fav ? `Take ${p.title} out of favourites` : `Add ${p.title} to favourites`} onClick={() => patch('poems', p.id, { fav: !p.fav })} className={cx(!p.fav && 'text-soft')} /></li>)}</ul>;
}

function Poet({ slug }: { slug: string }) {
  const poems = useAll('poems').filter((p) => slugOf(p.poet) === slug), quotes = useAll('quotes'), name = poems[0]?.poet ?? Object.keys(POETS).find((n) => slugOf(n) === slug), about = name ? POETS[name] : undefined, kept = quotes.filter((q) => q.author === name), books = useAll('books').filter((b) => b.author === name);
  if (!name) return <Page title="Poetry room"><Empty motif="swallow" title="Nobody here by that name" act={<Button look="solid" onClick={() => go('poetry')}>See every poet</Button>}>Their poems may have been taken out.</Empty></Page>;
  const talk = poems.flatMap((p) => p.responses.map((r) => ({ ...r, p })));
  return <Page title={name} lead={about?.years} act={<Button look="text" icon="back" onClick={() => go('poetry')}>All poems</Button>}>
    <p className="max-w-[60ch] text-lg">{about?.about ?? `Marginalia knows ${name} only through what you have here: ${plural(poems.length, 'poem')}. No biography has been made up.`}</p>
    <p className="mt-2"><a className="link" href={`https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}`} target="_blank" rel="noopener noreferrer">Read about them on Wikipedia</a></p>
    <div className="index-head mt-9"><h2>{plural(poems.length, 'poem')} here</h2></div><Lines poems={poems} bare />
    {books.length > 0 && <><div className="index-head mt-9"><h2>On your shelves</h2></div><ul className="first-lines">{books.map((b) => <li key={b.id}><a href={href({ room: 'library', id: b.id })} onClick={(e) => { e.preventDefault(); go({ room: 'library', id: b.id }); }}><b>{b.title}</b></a></li>)}</ul></>}
    {kept.length > 0 && <><div className="index-head mt-9"><h2>Lines you kept</h2></div><ul className="first-lines">{kept.map((q) => <li key={q.id}><a href={href({ room: 'collected', id: q.id })} onClick={(e) => { e.preventDefault(); go({ room: 'collected', id: q.id }); }}><b>{q.text.replace(/\n/g, ' / ')}</b><span>{q.title}</span></a></li>)}</ul></>}
    {talk.length > 0 && <><div className="index-head mt-9"><h2>What you said back</h2></div><ul className="first-lines">{talk.map((r) => <li key={r.id}><a href={href({ room: 'poetry', id: r.p.id })} onClick={(e) => { e.preventDefault(); go({ room: 'poetry', id: r.p.id }); }}><b className="hand">{r.text}</b><span>{r.p.title}</span></a></li>)}</ul></>}
  </Page>;
}

/** Paste it, or have the server read it from an open page. The lines are always shown before anything is kept. */
export function AddPoem({ onClose }: { onClose: () => void }) {
  const st = useStatus(), live = st.links === 'ready', [x, setX] = useState(''), [t, setT] = useState(''), [a, setA] = useState(''), [y, setY] = useState(''), [tr, setTr] = useState(''), [u, setU] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const good = /^https?:\/\/\S+\.\S+/i.test(u.trim());
  const fetchIt = async () => { setBusy(true); setErr(''); try { const f = await api<{ title: string; author?: string; year?: string; lines?: string[]; blocks?: { t: string; x: string }[]; readable: boolean; why?: string }>('import', { json: { url: u.trim() } }); const l = f.lines ?? f.blocks?.map((b) => b.x); if (!f.readable || !l?.length) setErr(f.why ?? 'That page does not share its text openly. You can paste the poem here instead.'); else { setX(l.join('\n')); setT(f.title); setA(f.author ?? ''); setY(f.year ?? ''); } } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const chance = async () => { setBusy(true); setErr(''); try { const f = await api<{ title: string; author: string; lines: string[]; url: string }>('poems/random'); setX(f.lines.join('\n')); setT(f.title); setA(f.author); setU(f.url); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const save = () => { const lines = x.replace(/\r/g, '').replace(/^(\s*\n)+/, '').replace(/\s+$/g, '').split('\n'); if (!lines.join('').trim()) return; let site = ''; try { site = new URL(u.trim()).host.replace(/^www\./, ''); } catch { /* no link is fine */ } const p = put('poems', { title: t.trim() || firstLine({ lines, title: '' } as unknown as Poem), poet: a.trim() || 'Unknown', year: y.trim() || undefined, translator: tr.trim() || undefined, lines, source: { kind: good ? 'link' : 'paste', name: site || 'Pasted in', url: good ? u.trim() : undefined }, lists: [], marks: [], responses: [], lang: /[\u0900-\u097f]/.test(x) ? 'hi' : undefined }); note('source'); onClose(); go({ room: 'poetry', id: p.id }); say(`${p.title} is in the poetry room.`); };
  return <Sheet title="Add a poem" onClose={onClose} foot={<Button look="solid" disabled={!x.trim()} onClick={save}>Save and read it</Button>}><div className="stack">
    {live && <div className="flex flex-wrap items-end gap-2"><div className="min-w-52 flex-1"><Field label="Bring it from a page"><Input type="url" inputMode="url" placeholder="https://" value={u} onChange={(e) => setU(e.target.value)} /></Field></div><Button disabled={!good || busy} onClick={() => void fetchIt()}>{busy ? 'Reading…' : 'Read the page'}</Button><Button look="text" disabled={busy} onClick={() => void chance()}>Surprise me from PoetryDB</Button></div>}
    {err && <p className="text-warn" role="alert">{err}</p>}
    <Field label="The poem" hint="Paste it as it stands. Every line break and indent is kept."><TextArea data-autofocus rows={8} value={x} onChange={(e) => setX(e.target.value)} /></Field>
    <div className="grid grid-cols-2 gap-3"><Field label="Title"><Input value={t} onChange={(e) => setT(e.target.value)} /></Field><Field label="Poet"><Input value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Year"><Input value={y} onChange={(e) => setY(e.target.value)} /></Field><Field label="Translator"><Input value={tr} onChange={(e) => setTr(e.target.value)} /></Field></div>
    {!live && <Field label="Where you found it" hint="Reading a page for you needs the hosted app. Here the link is kept beside the poem."><Input type="url" inputMode="url" placeholder="https://" value={u} onChange={(e) => setU(e.target.value)} /></Field>}
  </div></Sheet>;
}
void Icon;
