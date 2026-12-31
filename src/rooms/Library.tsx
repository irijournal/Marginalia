'use client';
import { useEffect, useMemo, useState } from 'react';
import { patch, setPrefs, useAll, usePrefs } from '../lib/store';
import { go, href } from '../lib/router';
import { clearSamples, demoCount, lengthWord, stateWord } from '../lib/books';
import { HOODS, type Book, type Hood } from '../lib/types';
import { Front, Spine } from '../ui/BookArt';
import { Icon } from '../ui/icons';
import { Button, Empty, Input, Menu, Page, Select, cx, plural, say, when } from '../ui/kit';
import { rng } from '../art/pen';
import { AddBooks } from './AddBooks';
import { BookSheet } from './BookSheet';
import { TownViews } from './Town';

type Sort = 'recent' | 'title' | 'author' | 'added' | 'progress';
export default function Library({ id, town }: { id?: string; town?: 'shelf' | 'catalogue' }) {
  const books = useAll('books'), prefs = usePrefs(), [q, setQ] = useState(''), [f, setF] = useState<string>(''), [sort, setSort] = useState<Sort>('recent'), [view, setView] = useState<'covers' | 'spines' | 'list'>(town === 'shelf' ? 'spines' : town === 'catalogue' ? 'list' : 'covers');
  const [adding, setAdding] = useState(id === 'add'), open = id && id !== 'add' ? id : undefined, [peek, setPeek] = useState<string>();
  useEffect(() => { if (id === 'add') setAdding(true); }, [id]); useEffect(() => { if (town) setView(town === 'shelf' ? 'spines' : 'list'); }, [town]);
  const shelves = useMemo(() => count(books.flatMap((b) => b.shelves)), [books]), tags = useMemo(() => count(books.flatMap((b) => b.tags)), [books]), hoods = useMemo(() => count(books.map((b) => b.hood)), [books]), inbox = books.filter((b) => b.shelves.includes('Inbox')).length;
  const shown = useMemo(() => {
    const [k, v] = f.split(':'), w = q.trim().toLowerCase();
    const l = books.filter((b) => (!k || (k === 'fav' ? b.fav : k === 'state' ? b.state === v : k === 'shelf' ? b.shelves.includes(v) : k === 'tag' ? b.tags.includes(v) : k === 'hood' ? b.hood === v : true)) && (!w || [b.title, b.author, ...b.tags, ...(b.subjects ?? []), b.about].join(' ').toLowerCase().includes(w)));
    const by: Record<Sort, (a: Book, b: Book) => number> = { recent: (a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0) || b.at - a.at, title: (a, b) => a.title.replace(/^(the|a|an) /i, '').localeCompare(b.title.replace(/^(the|a|an) /i, '')), author: (a, b) => last(a.author).localeCompare(last(b.author)), added: (a, b) => b.at - a.at, progress: (a, b) => b.progress - a.progress };
    return [...l].sort(by[sort]);
  }, [books, f, q, sort]);
  const pick = (v: string) => setF((o) => (o === v ? '' : v)), show = (b: Book) => (town ? setPeek(b.id) : go({ room: 'library', id: b.id }));
  const row = (v: string, t: string, n: number) => <button key={v} type="button" aria-pressed={f === v} onClick={() => pick(v)}><span>{t}</span><small>{n}</small></button>;
  const margin = <>
    <div className="margin-list"><button type="button" aria-pressed={!f} onClick={() => setF('')}><span>Everything</span><small>{books.length}</small></button>{inbox > 0 && row('shelf:Inbox', 'Inbox', inbox)}{row('state:reading', 'Reading now', books.filter((b) => b.state === 'reading').length)}{row('state:paused', 'Paused', books.filter((b) => b.state === 'paused').length)}{row('state:unread', 'Not started', books.filter((b) => b.state === 'unread').length)}{row('state:completed', 'Finished', books.filter((b) => b.state === 'completed').length)}{row('fav', 'Favourites', books.filter((b) => b.fav).length)}</div>
    {shelves.filter(([s]) => s !== 'Inbox').length > 0 && <div><h2>Shelves</h2><div className="margin-list">{shelves.filter(([s]) => s !== 'Inbox').map(([s, n]) => row('shelf:' + s, s, n))}</div></div>}
    <div><h2>Neighbourhoods</h2><div className="margin-list">{hoods.map(([h, n]) => row('hood:' + h, HOODS[h as Hood], n))}</div></div>
    {tags.length > 0 && <div><h2>Tags</h2><div className="margin-list">{tags.slice(0, 14).map(([t, n]) => row('tag:' + t, t, n))}</div></div>}
    {demoCount() > 0 && <p className="text-soft">{plural(demoCount(), 'sample book')} moved in to keep the street lit. <button type="button" className="link" onClick={() => { clearSamples(); say('The sample books, notes and reading days have gone. Your own things were not touched.'); }}>Clear the samples</button></p>}
  </>;
  return <><Page title={town ? 'Your books' : 'Library'} lead={f ? undefined : books.length ? undefined : 'Books, papers, essays and poems, all in one place.'} margin={books.length ? margin : undefined} marginLabel="Shelves and filters" act={<>{town && <TownViews />}<Button look="solid" icon="plus" onClick={() => setAdding(true)}>Add books</Button></>}>
    {!books.length ? <Empty motif="house" title="Nobody has moved in yet" act={<Button look="solid" icon="plus" onClick={() => setAdding(true)}>Add your first book</Button>}>Bring a PDF, EPUB or text file, paste a link, or choose something from the free libraries.</Empty> : <>
      <div className="mb-6 flex flex-wrap items-center gap-3"><div className="min-w-52 flex-1"><Input type="search" aria-label="Filter these books" placeholder="Filter by title, author or tag" value={q} onChange={(e) => setQ(e.target.value)} /></div><Select label="Sort by" className="w-auto!" value={sort} onChange={setSort} options={[{ v: 'recent', t: 'Recently opened' }, { v: 'added', t: 'Newest arrivals' }, { v: 'title', t: 'Title' }, { v: 'author', t: 'Author' }, { v: 'progress', t: 'Progress' }]} />
        {!town && <div className="flex" role="group" aria-label="Show as">{([['covers', 'grid', 'Front covers'], ['spines', 'library', 'Spines on a shelf'], ['list', 'list', 'List']] as const).map(([v, i, t]) => <button key={v} type="button" className={cx('ibtn', view === v && 'on')} aria-pressed={view === v} aria-label={t} data-tip={t} onClick={() => setView(v)}><Icon name={i} /></button>)}</div>}</div>
      {!shown.length ? <p className="py-10 text-center text-soft">No books match. <button type="button" className="link" onClick={() => { setQ(''); setF(''); }}>Show everything</button></p> : view === 'covers' ? <div className="covers">{shown.map((b) => <Cover key={b.id} b={b} show={show} />)}</div> : view === 'spines' ? <Shelves books={shown} show={show} /> : <Catalogue books={shown} show={show} />}
    </>}
  </Page>
    {adding && <AddBooks onClose={() => { setAdding(false); if (id === 'add') go('library', true); }} />}
    {(open || peek) && <BookSheet key={open ?? peek} routed={!!open} id={(open ?? peek)!} onClose={() => (open ? go('library', true) : setPeek(undefined))} />}
  </>;
  void prefs; void setPrefs;
}
const last = (s: string) => s.split(' ').pop() ?? '';
const count = (l: string[]) => { const m = new Map<string, number>(); l.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };

function Cover({ b, show }: { b: Book; show: (b: Book) => void }) {
  return <a className="cover-link" href={href({ room: 'library', id: b.id })} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); show(b); }}><Front b={b} /><span><b>{b.title}</b><small>{b.author || 'Unknown author'}</small>{b.state === 'reading' || b.state === 'paused' ? <span className="bar mt-1.5 block" role="img" aria-label={stateWord(b)}><i style={{ width: `${Math.max(3, b.progress * 100)}%` }} /></span> : b.state === 'completed' ? <small className="hand">Finished {b.finishedAt ? when(b.finishedAt) : ''}</small> : b.format === 'bookmark' ? <small className="hand">Link only</small> : null}</span></a>;
}
function Shelves({ books, show }: { books: Book[]; show: (b: Book) => void }) {
  const [per, setPer] = useState(18); useEffect(() => { const f = () => setPer(Math.max(5, Math.floor(Math.min(1000, innerWidth - (innerWidth > 900 ? 420 : 40)) / 43))); f(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const rows: Book[][] = []; let left = [...books], n = 0; while (left.length) { const faces = 1, take = Math.max(3, per - faces * 4); rows.push(left.slice(0, take)); left = left.slice(take); n++; } void n;
  return <div>{rows.map((r, i) => { const rr = rng('row' + i), face = r.length > 4 ? rr.int(1, r.length - 2) : -1; return <div key={i}><div className="shelf">{r.map((b, j) => { const h = Math.round(182 + rr.range(-13, 26)); return <a key={b.id} href={href({ room: 'library', id: b.id })} aria-label={`${b.title} by ${b.author}. ${stateWord(b)}.`} data-tip={b.title} data-side="top" className={cx(j === r.length - 1 && r.length > 3 && 'leaning')} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); show(b); }}>{j === face ? <span className="block px-2" style={{ width: h * 0.68 + 16 }}><Front b={b} /></span> : <Spine b={b} h={h} />}</a>; })}</div><div className="shelf-board" aria-hidden /></div>; })}</div>;
}
function Catalogue({ books, show }: { books: Book[]; show: (b: Book) => void }) {
  return <div className="overflow-x-auto"><table className="cat-table min-w-[40rem]"><thead><tr><th>Title</th><th>Author</th><th>Year</th><th>Length</th><th>Where you are</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{books.map((b) => <tr key={b.id}><td><a className="font-bold hover:text-accent" href={href({ room: 'library', id: b.id })} onClick={(e) => { e.preventDefault(); show(b); }}>{b.title}</a></td><td>{b.author}</td><td>{b.year}</td><td className="whitespace-nowrap">{lengthWord(b)}</td><td className="whitespace-nowrap">{stateWord(b)}</td><td className="py-0!"><Menu small label={`Actions for ${b.title}`} items={[...(b.format !== 'bookmark' ? [{ t: 'Read', icon: 'read' as const, go: () => go({ room: 'read', id: b.id }) }] : []), { t: b.fav ? 'Remove from favourites' : 'Add to favourites', icon: 'heart' as const, go: () => patch('books', b.id, { fav: !b.fav }) }, { t: 'Details', icon: 'edit' as const, go: () => show(b) }]} /></td></tr>)}</tbody></table></div>;
}
