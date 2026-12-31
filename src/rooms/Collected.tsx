'use client';
import { useMemo, useState, type CSSProperties } from 'react';
import { all, drop, get, patch, put, useAll, useOne, usePrefs } from '../lib/store';
import { go, href } from '../lib/router';
import { cite, citeShort, missing } from '../lib/cite';
import { note } from '../lib/life';
import { copyText, openLink, saveFile } from '../lib/platform';
import { gardenPlant } from './gardenlink';
import type { Id, Mark, Quote } from '../lib/types';
import { Icon } from '../ui/icons';
import { Button, Chips, Demo, Empty, Field, Input, Menu, Page, Select, Sheet, TagInput, TextArea, cx, plural, say, when } from '../ui/kit';
import { openFig } from '../ui/figstate';
import { Recall } from '../ui/Recall';

type View = 'written' | 'cards' | 'list'; type Group = '' | 'source' | 'meaning' | 'tag' | 'month';
const plain = (s: string) => s.replace(/\*/g, '');
const count = (l: string[]) => { const m = new Map<string, number>(); l.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
export const colourOf = (q: Quote, meanings: { key: string; color: string }[]) => meanings.find((m) => m.key === q.meaning)?.color ?? (q.color || 'var(--faint)');
export const goTo = (q: Quote) => (q.poem ? go({ room: 'poetry', id: q.poem }) : q.book && get('books', q.book) ? go({ room: 'read', id: q.book, sub: q.mark && get('marks', q.mark) ? q.mark : q.pos ? ('page' in q.pos ? `p${q.pos.page}` : `p${q.pos.ch}x${q.pos.b}x${q.pos.o}`) : undefined }) : openLink(q.url));

export default function Collected({ id }: { id?: string }) {
  const quotes = useAll('quotes'), marks = useAll('marks'), prefs = usePrefs(), [q, setQ] = useState(''), [f, setF] = useState(''), [view, setView] = useState<View>('written'), [group, setGroup] = useState<Group>(''), [adding, setAdding] = useState(false), [practise, setPractise] = useState(false);
  const asked = useMemo(() => marks.filter((m) => m.noteKind === 'question' && m.note), [marks]), tags = useMemo(() => count(quotes.flatMap((x) => x.tags)), [quotes]), lists = useMemo(() => count(quotes.flatMap((x) => x.lists)), [quotes]), clips = quotes.filter((x) => x.image).length;
  const shown = useMemo(() => { const [k, v] = [f.split(':')[0], f.slice(f.indexOf(':') + 1)], w = q.trim().toLowerCase(); return quotes.filter((x) => (!f || (k === 'mean' ? x.meaning === v : k === 'tag' ? x.tags.includes(v) : k === 'list' ? x.lists.includes(v) : k === 'clips' ? !!x.image : true)) && (!w || [x.text, x.title, x.author, x.note, x.where, ...x.tags, ...x.lists].join(' ').toLowerCase().includes(w))).sort((a, b) => b.at - a.at); }, [quotes, f, q]);
  const groups = useMemo((): [string, Quote[]][] => { if (!group) return [['', shown]]; const m = new Map<string, Quote[]>(), add = (k: string, x: Quote) => m.set(k, [...(m.get(k) ?? []), x]); for (const x of shown) if (group === 'source') add(x.author ? `${x.title}, ${x.author}` : x.title, x); else if (group === 'meaning') add(prefs.meanings.find((y) => y.key === x.meaning)?.name ?? 'No colour yet', x); else if (group === 'tag') (x.tags.length ? x.tags : ['No tags yet']).forEach((t) => add(t, x)); else add(new Date(x.at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), x); return [...m]; }, [shown, group, prefs.meanings]);
  const pick = (v: string) => setF((o) => (o === v ? '' : v)), row = (v: string, t: string, n: number, c?: string) => <button key={v} type="button" aria-pressed={f === v} onClick={() => pick(v)}><span>{c && <i className="dab" style={{ '--c': c } as CSSProperties} aria-hidden />}{t}</span><small>{n}</small></button>;
  const margin = <>
    <div className="margin-list"><button type="button" aria-pressed={!f} onClick={() => setF('')}><span>Everything</span><small>{quotes.length}</small></button>{clips > 0 && row('clips:', 'Clippings', clips)}{asked.length > 0 && row('asked:', 'Questions you asked', asked.length)}</div>
    <div><h2>Colours</h2><div className="margin-list">{prefs.meanings.map((m) => row('mean:' + m.key, m.name, quotes.filter((x) => x.meaning === m.key).length, m.color))}</div></div>
    {lists.length > 0 && <div><h2>Collections</h2><div className="margin-list">{lists.map(([t, n]) => row('list:' + t, t, n))}</div></div>}
    {tags.length > 0 && <div><h2>Tags</h2><div className="margin-list">{tags.slice(0, 18).map(([t, n]) => row('tag:' + t, t, n))}</div></div>}
  </>;
  const md = () => `# Commonplace book\n\n${shown.map((x) => `> ${x.text.replace(/\n/g, '\n> ')}\n>\n> ${citeShort(x)}${x.note ? `\n\n${x.note}` : ''}${x.tags.length ? `\n\nTags: ${x.tags.join(', ')}` : ''}`).join('\n\n---\n\n')}\n`;
  const save = async () => { note('cite'); const ok = await saveFile('Commonplace book.md', md(), 'text/markdown;charset=utf-8'); say(ok ? `${plural(shown.length, 'quotation')} saved.` : 'This browser would not save the file.', ok ? {} : { kind: 'warn' }); };
  return <><Page title="Commonplace book" lead={quotes.length ? undefined : 'The sentences you want to keep, each with its source.'} margin={quotes.length || asked.length ? margin : undefined} marginLabel="Colours, collections and tags" act={<><Button look="solid" icon="plus" onClick={() => setAdding(true)}>Add a quotation</Button>{shown.length > 0 && <Menu label="More" items={[{ t: 'Practise remembering', icon: 'acorns', go: () => setPractise(true) }, { t: 'Copy what is shown', icon: 'copy', go: () => void copyText(plain(md())).then((ok) => say(ok ? 'Copied.' : 'Copying was not allowed here.')) }, { t: 'Save as a document', icon: 'download', go: () => void save() }]} />}</>}>
    {!quotes.length && !asked.length ? <Empty motif="quill" title="Nothing copied out yet" act={<Button look="solid" icon="library" onClick={() => go('library')}>Open a book</Button>}>Choose some words while you read and press “Keep”. They arrive here with the author, the title and the page.</Empty> : f === 'asked:' ? <Asked marks={asked} q={q} /> : <>
      <div className="mb-6 flex flex-wrap items-center gap-3"><div className="min-w-52 flex-1"><Input type="search" aria-label="Search your quotations" placeholder="Search words, authors, notes or tags" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select label="Gather by" className="w-auto!" value={group} onChange={setGroup} options={[{ v: '', t: 'Newest first' }, { v: 'source', t: 'By book or poem' }, { v: 'meaning', t: 'By colour' }, { v: 'tag', t: 'By tag' }, { v: 'month', t: 'By month' }]} />
        <div className="flex" role="group" aria-label="Show as">{([['written', 'text', 'Written out'], ['cards', 'grid', 'Index cards'], ['list', 'list', 'List']] as const).map(([v, i, t]) => <button key={v} type="button" className={cx('ibtn', view === v && 'on')} aria-pressed={view === v} aria-label={t} data-tip={t} onClick={() => setView(v)}><Icon name={i} /></button>)}</div></div>
      {!shown.length ? <p className="py-10 text-center text-soft">Nothing here matches. <button type="button" className="link" onClick={() => { setQ(''); setF(''); }}>Show everything</button></p> : groups.map(([t, l]) => <section key={t} className="kept-group">{t && <div className="index-head"><h2>{t}</h2><small className="text-soft">{l.length}</small></div>}<div className={'kept is-' + view}>{l.map((x) => <Kept key={x.id} x={x} view={view} colour={colourOf(x, prefs.meanings)} />)}</div></section>)}
    </>}
  </Page>
    {adding && <AddQuote onClose={() => setAdding(false)} />}
    {practise && <Recall only={shown} onClose={() => setPractise(false)} />}
    {id && <Detail key={id} id={id} />}
  </>;
}

function Kept({ x, view, colour }: { x: Quote; view: View; colour: string }) {
  const size = x.text.length < 90 ? 'l' : x.text.length < 240 ? 'm' : 's';
  return <a className={cx('kept-one', 'at-' + size, x.image && 'has-image')} style={{ '--c': colour } as CSSProperties} href={href({ room: 'collected', id: x.id })}>
    {x.image && view !== 'list' /* eslint-disable-next-line @next/next/no-img-element */ && <img src={x.image} alt={x.text ? '' : `Clipping from ${x.title}`} width={x.iw} height={x.ih} loading="lazy" />}
    {(x.text && !(x.image && view === 'written')) && <blockquote>{view === 'written' || x.text.length < 260 ? x.text : x.text.slice(0, 250).replace(/\s\S*$/, '') + '…'}</blockquote>}
    <footer>{[x.author, x.title, x.where].filter(Boolean).join(', ')}{x.demo && <Demo />}</footer>{x.note && view !== 'list' && <p className="hand">{x.note}</p>}
  </a>;
}
function Asked({ marks, q }: { marks: Mark[]; q: string }) {
  const w = q.trim().toLowerCase(), l = marks.filter((m) => !w || `${m.note} ${m.text}`.toLowerCase().includes(w)).sort((a, b) => b.at - a.at);
  return <ul className="asked">{l.map((m) => { const b = get('books', m.book); return <li key={m.id}><button type="button" onClick={() => go({ room: 'read', id: m.book, sub: m.id })}><b className="hand">{m.note}</b>{m.text && <q>{m.text.slice(0, 160)}</q>}<small>{b?.title ?? 'A book you removed'}, {when(m.at)}</small></button>{b && <Menu label="More" small items={[{ t: 'Plant in the idea garden', icon: 'ideas', go: () => gardenPlant({ kind: 'question', w: 220, text: m.note! }, { book: b.id }) }, { t: 'Ask Fig about it', icon: 'question', go: () => openFig({ book: b.id, passage: m.text, ask: m.note }) }]} />}</li>; })}</ul>;
}

/* ---------- one quotation ---------- */
function Detail({ id }: { id: Id }) {
  const q = useOne('quotes', id), prefs = usePrefs(), [edit, setEdit] = useState(false), close = () => go('collected', true); const tags = useMemo(() => count(all('quotes').flatMap((x) => x.tags)).map(([t]) => t), []), lists = useMemo(() => [...new Set(['Favourite lines', 'To memorise', ...all('quotes').flatMap((x) => x.lists)])], []);
  if (!q) return <Sheet title="Not in your book" routed onClose={close}><p className="text-soft">This quotation was removed, or was kept on another device.</p></Sheet>;
  const b = q.book ? get('books', q.book) : undefined, gaps = b ? missing(b) : [], set = (p: Partial<Quote>) => patch('quotes', id, p), here = !!(q.poem ? get('poems', q.poem) : b) || !!q.url;
  const copy = async (whole: boolean) => { const ok = await copyText(whole ? `“${q.text}” ${plain(citeShort(q))}` : q.text); if (ok && whole) note('cite', q.book); say(ok ? (whole ? 'Copied, with its source.' : 'Copied.') : 'Copying was not allowed here.'); };
  const remove = () => { const old = { ...q }; drop('quotes', id); close(); say('Quotation removed.', { act: { t: 'Undo', go: () => put('quotes', old) } }); };
  return <Sheet title={q.author || q.title} routed side="right" onClose={close} foot={<><Menu label="More" items={[{ t: 'Copy only the words', icon: 'copy', go: () => void copy(false) }, { t: 'Plant in the idea garden', icon: 'ideas', go: () => gardenPlant({ ...quoteBits(q) }, { book: q.book, quote: q.id }) }, { t: 'Ask Fig about it', icon: 'question', go: () => openFig({ book: q.book, poem: q.poem, passage: q.text, where: q.where, pos: q.pos }) }, { t: edit ? 'Stop correcting' : 'Correct the words', icon: 'edit', go: () => setEdit(!edit) }, { t: 'Remove', icon: 'trash', danger: true, go: remove }]} /><Button icon="copy" onClick={() => void copy(true)}>Copy</Button>{here && <Button look="solid" icon="read" onClick={() => goTo(q)}>{q.poem ? 'Open the poem' : b && b.format !== 'bookmark' ? 'Go to the page' : 'Open the source'}</Button>}</>}>
    <div className="grid gap-5">
      {q.image /* eslint-disable-next-line @next/next/no-img-element */ && <img className="clip-big" src={q.image} alt={`Clipping from ${q.title}`} />}
      {edit ? <div className="grid gap-3"><Field label="Words"><TextArea grow value={q.text} onChange={(e) => set({ text: e.target.value })} /></Field><Field label="Author"><Input value={q.author} onChange={(e) => set({ author: e.target.value })} /></Field><Field label="Title"><Input value={q.title} onChange={(e) => set({ title: e.target.value })} /></Field><Field label="Where in it"><Input value={q.where ?? ''} onChange={(e) => set({ where: e.target.value || undefined })} /></Field></div> : q.text && <blockquote className="quote-big" style={{ '--c': colourOf(q, prefs.meanings) } as CSSProperties}>{q.text}</blockquote>}
      <div><p>{plain(citeShort(q))}</p>{b && <p className="mt-1 text-soft">{plain(cite(b))}</p>}{gaps.length > 0 && <p className="mt-1 text-soft">Still missing: {gaps.join(', ')}. <a className="link" href={href({ room: 'library', id: b!.id })}>Fill it in</a></p>}</div>
      <Field label="Colour"><Chips label="Colour" value={q.meaning ? [q.meaning] : []} onToggle={(m) => set({ meaning: q.meaning === m ? undefined : m })} items={prefs.meanings.map((m) => ({ v: m.key, t: m.name }))} /></Field>
      <Field label="Why you kept it"><TextArea grow placeholder="A line for your future self" value={q.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></Field>
      <Field label="Tags"><TagInput label="Add a tag" value={q.tags} suggest={tags} onChange={(t) => set({ tags: t })} /></Field>
      <Field label="Collections"><TagInput label="Add to a collection" value={q.lists} suggest={lists} onChange={(l) => set({ lists: l })} /></Field>
      <small className="text-soft">Kept {when(q.at)}{q.demo ? '. This is one of the samples.' : '.'}</small>
    </div>
  </Sheet>;
}
const quoteBits = (q: Quote) => ({ id: 'q' + q.id, kind: (q.image ? 'image' : 'quote') as 'image' | 'quote', w: q.image ? 230 : 250, text: q.text || q.title, image: q.image, ...(q.image && { h: Math.round((230 * (q.ih ?? 160)) / (q.iw ?? 230)) }), ref: { type: 'quote' as const, id: q.id } });

/* ---------- by hand ---------- */
function AddQuote({ onClose }: { onClose: () => void }) {
  const books = useAll('books'), prefs = usePrefs(), [text, setText] = useState(''), [book, setBook] = useState(''), [title, setTitle] = useState(''), [author, setAuthor] = useState(''), [page, setPage] = useState(''), [url, setUrl] = useState(''), [why, setWhy] = useState(''), [tags, setTags] = useState<string[]>([]), [meaning, setMeaning] = useState<string>();
  const b = book ? get('books', book) : undefined, ok = text.trim() && (b || title.trim());
  const keep = () => { const n = /^\d+$/.test(page.trim()) ? +page : undefined, q = put('quotes', { text: text.trim(), book: b?.id, title: b?.title ?? title.trim(), author: b?.author ?? author.trim(), year: b?.year, page: n, where: page.trim() ? (n ? `page ${n}` : page.trim()) : undefined, url: !b && /^https?:/.test(url.trim()) ? url.trim() : undefined, note: why.trim() || undefined, tags, lists: [], color: '', meaning }); note('quote', b?.id); onClose(); say('Kept in your commonplace book.', { act: { t: 'See it', go: () => go({ room: 'collected', id: q.id }) } }); };
  return <Sheet title="Add a quotation" onClose={onClose} foot={<Button look="solid" disabled={!ok} onClick={keep}>Keep it</Button>}><div className="grid gap-4">
    <Field label="The words, exactly as printed"><TextArea grow autoFocus value={text} onChange={(e) => setText(e.target.value)} /></Field>
    <Field label="From"><Select label="From" value={book} onChange={setBook} options={[{ v: '', t: 'Something that is not on my shelves' }, ...[...books].sort((a, c) => a.title.localeCompare(c.title)).map((x) => ({ v: x.id, t: x.title }))]} /></Field>
    {!b && <><Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field><Field label="Author"><Input value={author} onChange={(e) => setAuthor(e.target.value)} /></Field><Field label="Link, if it has one"><Input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} /></Field></>}
    <Field label="Page or place" hint="Leave it empty if you are not sure. Nothing is guessed."><Input value={page} onChange={(e) => setPage(e.target.value)} /></Field>
    <Field label="Colour"><Chips label="Colour" value={meaning ? [meaning] : []} onToggle={(m) => setMeaning(meaning === m ? undefined : m)} items={prefs.meanings.map((m) => ({ v: m.key, t: m.name }))} /></Field>
    <Field label="Why you kept it"><TextArea grow value={why} onChange={(e) => setWhy(e.target.value)} /></Field><Field label="Tags"><TagInput label="Add a tag" value={tags} onChange={setTags} /></Field>
  </div></Sheet>;
}
