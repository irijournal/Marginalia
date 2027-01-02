'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { all, patch, put, setPrefs, useAll } from '../lib/store';
import { go } from '../lib/router';
import { addBook, addPasted, findTwin, importFile, type NewBook } from '../lib/books';
import { api, isPreview, useStatus } from '../lib/platform';
import { flowFromText } from '../lib/flow';
import { note } from '../lib/life';
import type { Block, Book, BookKind, Flow } from '../lib/types';
import { Icon, type IconName } from '../ui/icons';
import { Button, Choice, Field, Input, Motif, Select, Sheet, TextArea, cx, plural, say } from '../ui/kit';

type Way = 'file' | 'link' | 'gutenberg' | 'sanskrit' | 'catalogue' | 'paste' | 'feed';
const WAYS: { v: Way; t: string; d: string; icon: IconName }[] = [
  { v: 'file', t: 'From this device', d: 'PDF, EPUB or text', icon: 'upload' }, { v: 'link', t: 'Paste a link', d: 'Articles, essays, poems', icon: 'link' }, { v: 'gutenberg', t: 'Free library', d: 'Project Gutenberg', icon: 'library' }, { v: 'sanskrit', t: 'Sanskrit library', d: 'Indic texts and editions', icon: 'library' },
  { v: 'catalogue', t: 'Look up any book', d: 'Open Library records', icon: 'search' }, { v: 'paste', t: 'Paste text', d: 'Anything you copied', icon: 'edit' }, { v: 'feed', t: 'Reading list', d: 'An RSS or Atom feed', icon: 'list' },
];
export function AddBooks({ onClose, start = 'file' }: { onClose: () => void; start?: Way }) {
  const [way, setWay] = useState<Way>(start), [pasted, setPasted] = useState<{ url?: string; title?: string; author?: string } | undefined>();
  return <Sheet title="Add books" wide onClose={onClose}>
    <div className="grid gap-x-8 gap-y-5 md:grid-cols-[13.5rem_1fr]">
      <nav aria-label="Ways to add" className="grid grid-cols-3 content-start gap-1 md:grid-cols-1">{WAYS.map((w) => <button key={w.v} type="button" aria-current={way === w.v ? 'true' : undefined} onClick={() => { setPasted(undefined); setWay(w.v); }} className={cx('flex min-h-12 flex-col items-center gap-1.5 rounded-[7px_10px_8px_11px] px-1.5 py-2 text-center text-[.95rem] leading-tight hover:bg-wash md:flex-row md:gap-2.5 md:px-2.5 md:py-1.5 md:text-left md:text-base', way === w.v && 'bg-(--glow)')}><Icon name={w.icon} size={22} /><span><b className="block">{w.t}</b><small className="hand hidden text-soft md:inline">{w.d}</small></span></button>)}</nav>
      <div className="min-w-0">{way === 'file' ? <Files done={onClose} /> : way === 'link' ? <Links done={onClose} paste={(p) => { setPasted(p); setWay('paste'); }} /> : way === 'gutenberg' ? <Gutenberg /> : way === 'sanskrit' ? <SanskritLibrary /> : way === 'catalogue' ? <Catalogue /> : way === 'paste' ? <Paste done={onClose} from={pasted} /> : <Feeds />}</div>
    </div>
  </Sheet>;
}
const Lead = ({ children }: { children: ReactNode }) => <p className="mb-4 max-w-[60ch] text-soft">{children}</p>;
const arrived = (b: Book, done?: () => void) => { note('source', b.id); say(`${b.title} has moved in.`, { act: { t: 'Open it', go: () => { done?.(); go(b.format === 'bookmark' ? { room: 'library', id: b.id } : { room: 'read', id: b.id }); } } }); };

function Files({ done }: { done: () => void }) {
  const [over, setOver] = useState(false), [list, setList] = useState<{ name: string; state: 'wait' | 'ok' | 'bad' | 'twin'; msg?: string; book?: Book }[]>([]), input = useRef<HTMLInputElement>(null), busy = useRef(false);
  const take = async (files: File[]) => {
    if (!files.length || busy.current) return; busy.current = true; const at = list.length; setList((l) => [...l, ...files.map((f) => ({ name: f.name, state: 'wait' as const }))]);
    for (let i = 0; i < files.length; i++) {
      const set = (x: Partial<(typeof list)[0]>) => setList((l) => l.map((y, j) => (j === at + i ? { ...y, ...x } : y)));
      try { const before = new Set(all('books').map((b) => b.id)), b = await importFile(files[i]), twin = all('books').find((x) => x.id !== b.id && before.has(x.id) && x.title.toLowerCase() === b.title.toLowerCase() && x.author === b.author); set({ state: twin ? 'twin' : 'ok', book: b, msg: twin ? 'You already have a book with this title. Both are kept.' : undefined }); note('source', b.id); }
      catch (e) { set({ state: 'bad', msg: (e as Error).message }); }
    }
    busy.current = false;
  };
  const ok = list.filter((x) => x.book);
  return <div>
    <button type="button" data-autofocus className={cx('card grid w-full justify-items-center gap-1 px-4 py-6 text-center md:py-9 transition-colors hover:bg-(--glow)', over && 'bg-(--glow)')} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}>
      <Motif name="letter" size={86} /><b className="text-xl">Choose files<span className="hidden md:inline">, or drop them here</span></b><span className="text-soft">PDF, EPUB, TXT, Markdown or HTML. As many as you like.</span>
    </button>
    <input ref={input} type="file" multiple hidden accept=".pdf,.epub,.txt,.md,.markdown,.html,.htm,application/pdf,application/epub+zip,text/plain" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ''; }} />
    {list.length > 0 && <ul className="mt-4" aria-live="polite">{list.map((x, i) => <li key={i} className="flex items-center gap-3 border-b border-rule py-2"><Icon name={x.state === 'wait' ? 'clock' : x.state === 'bad' ? 'close' : 'check'} size={18} /><span className="min-w-0 flex-1"><b className="block truncate">{x.book?.title ?? x.name}</b>{(x.msg || x.state === 'wait') && <small className={x.state === 'bad' ? 'text-warn' : 'text-soft'}>{x.msg ?? 'Reading it…'}</small>}</span>{x.book && <Button small look="text" onClick={() => { done(); go({ room: 'read', id: x.book!.id }); }}>Open</Button>}</li>)}</ul>}
    {ok.length > 1 && <Button className="mt-4" look="solid" onClick={() => { done(); go('town'); }}>See them in the town</Button>}
    <p className="mt-4 text-soft">Your files stay on this device unless you sign in to keep a private copy. Books protected with DRM cannot be opened here, and Marginalia will not try to get round that.</p>
  </div>;
}

type Found = { url: string; title: string; author?: string; site?: string; year?: string; publisher?: string; about?: string; kind: BookKind; readable: boolean; why?: string; blocks?: Block[]; lines?: string[]; image?: string; lang?: string; license?: string; file?: 'pdf' | 'epub' | 'text' };
export const poemFlow = (title: string, lines: string[]): Flow => ({ chapters: [{ id: 'c0', title, blocks: lines.join('\n').split(/\n\s*\n/).map((x) => ({ t: 'v' as const, x })) }] });

function Links({ done, paste }: { done: () => void; paste: (p: { url: string; title?: string; author?: string }) => void }) {
  const st = useStatus(), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState<string>(), [f, setF] = useState<Found>();
  const good = (() => { try { return /^https?:$/.test(new URL(url.trim()).protocol); } catch { return false; } })(), live = st.links === 'ready';
  const look = async () => { if (!good) { setErr('That does not look like a web address. It should start with https://'); return; } const twin = findTwin('\u0000', '', url.trim()); if (twin) { setErr(`You already saved this: ${twin.title}.`); return; } setErr(undefined); setBusy(true); try { setF(await api<Found>('import', { json: { url: url.trim() } })); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const mark = async () => { const u = new URL(url.trim()), name = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? u.host).replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim(); const b = await addBook({ title: name ? name[0].toUpperCase() + name.slice(1) : u.host, kind: 'article', format: 'bookmark', shelves: ['Inbox'], source: { kind: 'link', url: u.href, site: u.host.replace(/^www\./, '') } }); setUrl(''); arrived(b, done); };
  if (f) return <Confirm f={f} back={() => setF(undefined)} done={done} paste={paste} />;
  return <form onSubmit={(e) => { e.preventDefault(); if (live) void look(); }}>
    <Lead>{live ? 'Marginalia reads what the page openly offers. If a site keeps the text behind a login or a paywall, you get a tidy bookmark instead.' : 'Reading a page for you needs the hosted app, because this preview is not allowed to reach other websites. You can still save the link, or paste the text you copied and keep the link with it.'}</Lead>
    <Field label="Web address"><Input data-autofocus type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => { setUrl(e.target.value); setErr(undefined); }} /></Field>
    {err && <p className="mt-2 text-warn" role="alert">{err}</p>}
    <div className="mt-4 flex flex-wrap gap-2">{live ? <Button type="submit" look="solid" disabled={busy || !url.trim()}>{busy ? 'Reading the page…' : 'Read this page'}</Button> : <><Button look="solid" disabled={!good} onClick={() => paste({ url: url.trim() })}>Paste its text</Button><Button disabled={!good} onClick={() => void mark()}>Save the link only</Button></>}</div>
  </form>;
}
function Confirm({ f, back, done, paste }: { f: Found; back: () => void; done: () => void; paste: (p: { url: string; title?: string; author?: string }) => void }) {
  const [t, setT] = useState(f.title), [a, setA] = useState(f.author ?? ''), [k, setK] = useState<BookKind>(f.kind), [y, setY] = useState(f.year ?? ''), [busy, setBusy] = useState(false), twin = findTwin(t, a, f.url), shelves = [...new Set(['Inbox', ...all('books').flatMap((b) => b.shelves)])], [shelf, setShelf] = useState('Inbox');
  const save = async () => {
    setBusy(true); try {
      const base: NewBook = { title: t.trim() || f.title, author: a.trim(), year: y || undefined, publisher: f.publisher, about: f.about, kind: k, language: f.lang, shelves: [shelf], source: { kind: 'link', url: f.url, site: f.site, rights: f.license } }; let b: Book;
      if (f.file) { const r = await fetch('/api/import/file?url=' + encodeURIComponent(f.url)); if (!r.ok) throw new Error('The file could not be downloaded.'); const blob = await r.blob(); b = await importFile(new File([blob], `${base.title}.${f.file === 'text' ? 'txt' : f.file}`)); b = patch('books', b.id, { ...base, source: { ...base.source, file: b.source.file } })!; }
      else if (f.readable && k === 'poem' && f.lines) { const flow = poemFlow(base.title, f.lines); put('poems', { title: base.title, poet: base.author || 'Unknown', year: base.year, lines: f.lines, source: { kind: 'link', name: f.site ?? '', url: f.url }, lists: [], marks: [], responses: [] }); b = await addBook({ ...base, format: 'web', pos: { ch: 0, b: 0, o: 0 } }, { flow }); }
      else if (f.readable && f.blocks?.length) b = await addBook({ ...base, format: 'web', pos: { ch: 0, b: 0, o: 0 } }, { flow: { chapters: [{ id: 'c0', title: base.title, blocks: f.blocks }], lang: f.lang } });
      else b = await addBook({ ...base, format: 'bookmark' });
      arrived(b, done); done();
    } catch (e) { say((e as Error).message, { kind: 'warn' }); } setBusy(false);
  };
  return <div className="stack">
    <p className={cx('card', !f.readable && !f.file && 'bg-(--blush)')}>{f.file ? `This is a ${f.file.toUpperCase()} file. It will be downloaded and opened in the reader.` : f.readable ? 'The page shares its full text, so it will open in the reader.' : f.why ?? 'This page does not share its text openly, so only a bookmark can be kept.'}</p>
    <div className="grid gap-3 sm:grid-cols-2"><Field label="Title"><Input value={t} onChange={(e) => setT(e.target.value)} /></Field><Field label="Author"><Input value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Kind"><Select value={k} onChange={setK} options={[{ v: 'article', t: 'Article' }, { v: 'essay', t: 'Essay' }, { v: 'poem', t: 'Poem' }, { v: 'paper', t: 'Academic paper' }, { v: 'book', t: 'Book' }]} /></Field><Field label="Published"><Input value={y} onChange={(e) => setY(e.target.value)} /></Field><Field label="Shelf"><Select value={shelf} onChange={setShelf} options={shelves} /></Field></div>
    <p className="text-soft">From {f.site}. The original address is always kept with it.</p>
    {twin && <p className="text-warn">You may already have this: {twin.title}.</p>}
    <div className="flex flex-wrap gap-2"><Button look="solid" onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : f.readable || f.file ? 'Save to read' : 'Save the bookmark'}</Button>{!f.readable && !f.file && <Button onClick={() => paste({ url: f.url, title: t, author: a })}>Paste its text instead</Button>}<Button look="text" onClick={back}>Try another link</Button></div>
  </div>;
}

type Guten = { id: number; title: string; author: string; languages: string[]; subjects: string[]; downloads: number; epub?: boolean; text?: boolean; rights: string; formatCheck?: boolean };
const Offline = ({ name, url, children }: { name: string; url: string; children: ReactNode }) => <div className="card grid justify-items-start gap-3"><Motif name="lantern" size={64} /><p className="max-w-[56ch]">{children}</p><a className="btn btn-line" href={url} target="_blank" rel="noopener noreferrer"><Icon name="link" size={18} />Open {name}</a></div>;
function Gutenberg() {
  const [q, setQ] = useState(''), [by, setBy] = useState<'any' | 'subject'>('any'), [lang, setLang] = useState(''), [items, setItems] = useState<Guten[]>(), [next, setNext] = useState<number>(), [busy, setBusy] = useState<string>(), [err, setErr] = useState<string>(), books = useAll('books');
  if (isPreview) return <Offline name="Project Gutenberg" url="https://www.gutenberg.org/ebooks/">Searching the free library inside this embedded preview needs the hosted app. Open Project Gutenberg, download an EPUB, then bring it in with “From this device”.</Offline>;
  const find = async (page = 1) => { setBusy('find'); setErr(undefined); try { const r = await api<{ items: Guten[]; next?: number }>(`gutenberg?${new URLSearchParams({ [by === 'subject' ? 'topic' : 'q']: q, lang, page: String(page) })}`); setItems((o) => (page > 1 ? [...(o ?? []), ...r.items] : r.items)); setNext(r.next); } catch (e) { setErr((e as Error).message); } setBusy(undefined); };
  const add = async (g: Guten) => {
    setBusy('g' + g.id); try {
      let kind: 'epub' | 'text' = g.epub ? 'epub' : 'text';
      let r = await fetch(`/api/gutenberg/file?id=${g.id}&kind=${kind}`);
      if (!r.ok && kind === 'epub' && g.text) { kind = 'text'; r = await fetch(`/api/gutenberg/file?id=${g.id}&kind=text`); }
      if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The book could not be fetched.');
      const base: NewBook = { title: g.title, author: g.author, subjects: g.subjects, language: g.languages[0], source: { kind: 'gutenberg', ref: String(g.id), url: `https://www.gutenberg.org/ebooks/${g.id}`, site: 'Project Gutenberg', rights: g.rights }, pos: { ch: 0, b: 0, o: 0 } }; let b: Book;
      if (kind === 'epub') { const buf = await r.arrayBuffer(), { readEpub } = await import('../lib/epub'), { flow, meta } = await readEpub(buf.slice(0)); b = await addBook({ ...base, about: meta.about, format: 'epub' }, { flow, file: new Blob([buf], { type: 'application/epub+zip' }) }); }
      else b = await addBook(base, { flow: flowFromText(await r.text(), { title: g.title }) });
      arrived(b);
    } catch (e) { say((e as Error).message, { kind: 'warn' }); } setBusy(undefined);
  };
  return <div><Lead>Over seventy thousand books whose copyright has ended in the United States, free to keep. Check the law where you live.</Lead>
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void find(); }}><div className="flex gap-2"><Input data-autofocus type="search" aria-label="Search Project Gutenberg" placeholder={by === 'subject' ? 'A subject, like witchcraft' : 'A title or an author'} value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit" look="solid" disabled={!!busy || !q.trim()}>Search</Button></div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><Choice small label="Search in" value={by} onChange={setBy} options={[{ v: 'any', t: 'Title and author' }, { v: 'subject', t: 'Subject' }]} /><Select label="Language" className="w-auto!" value={lang} onChange={setLang} options={[{ v: '', t: 'Any language' }, { v: 'en', t: 'English' }, { v: 'fr', t: 'French' }, { v: 'de', t: 'German' }, { v: 'es', t: 'Spanish' }, { v: 'it', t: 'Italian' }, { v: 'la', t: 'Latin' }, { v: 'pt', t: 'Portuguese' }, { v: 'zh', t: 'Chinese' }, { v: 'fi', t: 'Finnish' }]} /></div></form>
    {err && <p className="mt-3 text-warn" role="alert">{err}</p>}{busy === 'find' && !items && <p className="hand mt-4 text-soft">Asking the librarian…</p>}
    {items && <ul className="mt-4">{items.map((g) => { const have = books.find((b) => b.source.ref === String(g.id) && b.source.kind === 'gutenberg'); return <li key={g.id} className="flex items-start gap-3 border-b border-rule py-2.5"><span className="min-w-0 flex-1 leading-snug"><b className="block">{g.title}</b><span className="text-soft">{g.author}. {g.languages.join(', ')}{g.formatCheck ? ', formats checked when adding' : g.epub ? ', EPUB' : g.text ? ', plain text' : ''}</span></span>{have ? <Button small look="text" onClick={() => go({ room: 'read', id: have.id })}>Open</Button> : g.epub || g.text ? <Button small icon="plus" disabled={!!busy} onClick={() => void add(g)}>{busy === 'g' + g.id ? 'Fetching…' : 'Add'}</Button> : <span className="hand text-soft">No text file</span>}</li>; })}</ul>}
    {items && !items.length && <p className="py-5 text-soft">Nothing found. Try the author’s surname, or fewer words.</p>}{next && <Button className="mt-3" look="text" onClick={() => void find(next)}>Show more</Button>}
  </div>;
}

type SanskritEntry = { file: string; title: string; author: string; transcriber?: string; year?: string; rights: string; license: string; source: string; readable: boolean };
function SanskritLibrary() {
 const [q,setQ]=useState(''),[items,setItems]=useState<SanskritEntry[]>(),[busy,setBusy]=useState<string>(),[err,setErr]=useState<string>(),books=useAll('books');
 const find=async()=>{setBusy('find');setErr(undefined);try{setItems((await api<{items:SanskritEntry[]}>('sanskrit?q='+encodeURIComponent(q.trim()))).items);}catch(e){setErr((e as Error).message);}setBusy(undefined);};
 const add=async(entry:SanskritEntry)=>{setBusy(entry.file);try{const result=await api<{title:string;author:string;transcriber?:string;rights:string;source:string;flow:Flow}>('sanskrit/file?file='+encodeURIComponent(entry.file));const book=await addBook({title:result.title,author:result.author,language:'Sanskrit',kind:'book',subjects:['Sanskrit literature','Primary text'],source:{kind:'sarit',ref:entry.file,url:result.source,site:'SARIT',note:result.transcriber?'Transcribed by '+result.transcriber+'.':undefined,rights:result.rights}},{flow:result.flow});arrived(book);}catch(e){say((e as Error).message,{kind:'warn'});}setBusy(undefined);};
 return <div>
  <Lead>A growing collection of machine-readable Sanskrit and Prakrit editions. Search by title in Roman transliteration; open a text in your reader and explore its words in context.</Lead>
  <form className="flex gap-2" onSubmit={e=>{e.preventDefault();if(q.trim().length>=2)void find();}}><Input data-autofocus type="search" aria-label="Search Sanskrit texts" placeholder="Try Aṣṭāvakra, Kālidāsa, Mahābhārata…" value={q} onChange={e=>setQ(e.target.value)}/><Button type="submit" look="solid" disabled={!!busy||q.trim().length<2}>{busy==='find'?'Searching…':'Search'}</Button></form>
  {err&&<p className="mt-3 text-warn" role="alert">{err}</p>}
  {items&&<ul className="mt-4">{items.map(entry=>{const have=books.find(b=>b.source.kind==='sarit'&&b.source.ref===entry.file);return <li key={entry.file} className="flex items-start gap-3 border-b border-rule py-3"><span className="min-w-0 flex-1 leading-snug"><b className="block">{entry.title}</b><span className="text-soft">{entry.author}{entry.transcriber?' · transcribed by '+entry.transcriber:''}{entry.year?', '+entry.year:''}</span><small className="hand block text-soft">{entry.readable?entry.license+' · SARIT':'Reuse terms unconfirmed · source only'}</small></span>{have?<Button small look="text" onClick={()=>go({room:'read',id:have.id})}>Open</Button>:entry.readable?<Button small icon="plus" disabled={!!busy} onClick={()=>void add(entry)}>{busy===entry.file?'Fetching…':'Add'}</Button>:<a className="link text-sm" href={'https://github.com/sarit/SARIT-corpus/blob/master/'+entry.file} target="_blank" rel="noopener noreferrer">Source</a>}</li>;})}</ul>}
  {items&&!items.length&&<p className="py-5 text-soft">No matching title found. Try a shorter title or the author’s name.</p>}
  <p className="mt-4 text-soft">Texts are imported only when the edition’s TEI header identifies a compatible Creative Commons licence. Other records remain links to their source.</p>
  <p className="mt-2 text-soft">Collection: <a className="link" href="https://github.com/sarit/SARIT-corpus" target="_blank" rel="noopener noreferrer">SARIT Corpus</a>.</p>
 </div>;
}

type OL = { key: string; title: string; author: string; year?: string; publisher?: string; subjects: string[]; cover?: number; gutenberg?: string; access: 'public' | 'borrow' | 'none' };
function Catalogue() {
  const st = useStatus(), [q, setQ] = useState(''), [items, setItems] = useState<OL[]>(), [busy, setBusy] = useState(false), [err, setErr] = useState<string>(), books = useAll('books'), [hand, setHand] = useState(false);
  const live = st.books === 'ready';
  const find = async () => { setBusy(true); setErr(undefined); try { setItems((await api<{ items: OL[] }>('openlibrary?q=' + encodeURIComponent(q))).items); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const add = async (o: OL) => { const b = await addBook({ title: o.title, author: o.author, year: o.year, publisher: o.publisher, subjects: o.subjects.slice(0, 8), format: 'bookmark', coverImage: o.cover ? `/api/openlibrary/cover?id=${o.cover}` : undefined, source: { kind: 'openlibrary', ref: o.key, url: 'https://openlibrary.org' + o.key, site: 'Open Library' } }); arrived(b); };
  return <div><Lead>A catalogue card for almost any book ever printed: title, author, year, cover. It is a record, not the book itself. Add your own copy of the text whenever you have one.</Lead>
    {live && !hand ? <><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(); }}><Input data-autofocus type="search" aria-label="Search Open Library" placeholder="A title, author or ISBN" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit" look="solid" disabled={busy || !q.trim()}>{busy ? 'Looking…' : 'Search'}</Button></form>
      {err && <p className="mt-3 text-warn" role="alert">{err}</p>}
      {items && <ul className="mt-4">{items.map((o) => { const have = books.find((b) => b.source.ref === o.key); return <li key={o.key} className="flex items-start gap-3 border-b border-rule py-2.5">{o.cover ? <img src={`/api/openlibrary/cover?id=${o.cover}&size=S`} alt="" className="h-14 w-10 object-cover" loading="lazy" /> : <span className="h-14 w-10 bg-wash" />}<span className="min-w-0 flex-1 leading-snug"><b className="block">{o.title}</b><span className="text-soft">{[o.author, o.year].filter(Boolean).join(', ')}</span>{o.gutenberg && <small className="hand block text-soft">Free text exists in Project Gutenberg, number {o.gutenberg}</small>}</span>{have ? <span className="hand text-soft">On your street</span> : <Button small icon="plus" onClick={() => void add(o)}>Add card</Button>}</li>; })}</ul>}{items && !items.length && <p className="py-5 text-soft">No records found for that.</p>}
      <Button className="mt-3" look="text" onClick={() => setHand(true)}>Write the card yourself</Button></> : <ByHand note={live ? undefined : isPreview ? 'Searching Open Library needs the hosted app. You can write the card yourself here.' : 'Open Library is not answering just now. You can write the card yourself.'} />}
  </div>;
}
function ByHand({ note: n }: { note?: string }) {
  const [t, setT] = useState(''), [a, setA] = useState(''), [y, setY] = useState(''), [p, setP] = useState('');
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; void addBook({ title: t.trim(), author: a.trim(), year: y.trim() || undefined, publisher: p.trim() || undefined, format: 'bookmark', source: { kind: 'paste', note: 'A paper book, or one you read elsewhere.' } }).then((b) => arrived(b)); setT(''); setA(''); setY(''); setP(''); }}>
    {n && <p className="hand text-soft">{n}</p>}<div className="grid gap-3 sm:grid-cols-2"><Field label="Title"><Input value={t} onChange={(e) => setT(e.target.value)} /></Field><Field label="Author"><Input value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Year"><Input value={y} onChange={(e) => setY(e.target.value)} /></Field><Field label="Publisher"><Input value={p} onChange={(e) => setP(e.target.value)} /></Field></div><Button type="submit" look="solid" disabled={!t.trim()}>Add the card</Button></form>;
}

function Paste({ done, from }: { done: () => void; from?: { url?: string; title?: string; author?: string } }) {
  const [t, setT] = useState(from?.title ?? ''), [a, setA] = useState(from?.author ?? ''), [x, setX] = useState(''), [k, setK] = useState<BookKind>('article'), [u, setU] = useState(from?.url ?? ''), [guess, setGuess] = useState(true);
  useEffect(() => { if (!guess || !x) return; const l = x.split('\n').filter((s) => s.trim()); if (l.length > 3) setK(l.reduce((n, s) => n + s.length, 0) / l.length < 56 ? 'poem' : x.length > 60000 ? 'book' : 'article'); }, [x, guess]);
  const save = async () => { const title = t.trim() || x.trim().split('\n')[0].slice(0, 80); if (k === 'poem') { const lines = x.replace(/\r/g, '').replace(/^\n+|\s+$/g, '').split('\n'); const p = put('poems', { title, poet: a.trim() || 'Unknown', lines, source: { kind: u ? 'link' : 'paste', name: u ? new URL(u).host : 'Pasted in', url: u || undefined }, lists: [], marks: [], responses: [] }); note('source'); done(); go({ room: 'poetry', id: p.id }); return; } const b = await addPasted({ title, author: a.trim(), text: x, url: u || undefined, kind: k }); note('source', b.id); done(); go({ room: 'read', id: b.id }); };
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}><Lead>For words you are allowed to keep. Line breaks in poems stay exactly where they are.</Lead>
    <Field label="Text"><TextArea data-autofocus rows={9} grow={false} value={x} onChange={(e) => setX(e.target.value)} /></Field>
    <div className="grid gap-3 sm:grid-cols-2"><Field label="Title"><Input value={t} onChange={(e) => setT(e.target.value)} /></Field><Field label="Author"><Input value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Kind"><Select value={k} onChange={(v) => { setGuess(false); setK(v); }} options={[{ v: 'article', t: 'Article' }, { v: 'essay', t: 'Essay' }, { v: 'poem', t: 'Poem, for the poetry room' }, { v: 'paper', t: 'Academic paper' }, { v: 'book', t: 'Book' }]} /></Field><Field label="Link, if there is one"><Input type="url" value={u} onChange={(e) => setU(e.target.value)} /></Field></div>
    <Button type="submit" look="solid" disabled={!x.trim()}>Save and open</Button></form>;
}

type FeedItem = { title: string; url: string; author?: string; date?: string; about?: string };
function Feeds() {
  const st = useStatus(), [url, setUrl] = useState(''), [feed, setFeed] = useState<{ title: string; items: FeedItem[] }>(), [err, setErr] = useState<string>(), [busy, setBusy] = useState(false), books = useAll('books'), [xml, setXml] = useState<string>(), input = useRef<HTMLInputElement>(null);
  const load = async () => { setBusy(true); setErr(undefined); try { setFeed(await api('feed?url=' + encodeURIComponent(url.trim()))); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const read = (raw: string) => { const d = new DOMParser().parseFromString(raw, 'text/xml'), items = [...d.querySelectorAll('item, entry, outline[htmlUrl], outline[url]')].slice(0, 60).map((n): FeedItem => ({ title: n.querySelector('title')?.textContent?.trim() || n.getAttribute('title') || n.getAttribute('text') || 'Untitled', url: n.querySelector('link')?.getAttribute('href') || n.querySelector('link')?.textContent?.trim() || n.getAttribute('htmlUrl') || n.getAttribute('url') || '', author: n.querySelector('author name, creator')?.textContent?.trim() || undefined })).filter((i) => /^https?:/.test(i.url)); if (!items.length) setErr('No articles were found in that file.'); else setFeed({ title: d.querySelector('channel > title, feed > title, head > title')?.textContent?.trim() || 'Your list', items }); };
  const add = (i: FeedItem) => void addBook({ title: i.title, author: i.author ?? '', year: i.date?.slice(0, 4), about: i.about, kind: 'article', format: 'bookmark', shelves: ['Inbox'], source: { kind: 'feed', url: i.url, site: feed?.title } }).then((b) => arrived(b)); void xml; void setXml;
  return <div><Lead>{st.links === 'ready' ? 'Paste the address of a feed to see its latest pieces, then keep only the ones you want.' : 'Following a feed by its address needs the hosted app. Here you can open a feed or reading list file (RSS, Atom or OPML) saved on your device.'}</Lead>
    {st.links === 'ready' && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(); }}><Input data-autofocus type="url" aria-label="Feed address" placeholder="https://example.com/feed" value={url} onChange={(e) => setUrl(e.target.value)} /><Button type="submit" look="solid" disabled={busy || !url.trim()}>{busy ? 'Opening…' : 'Open the feed'}</Button></form>}
    <Button className="mt-3" look={st.links === 'ready' ? 'text' : 'line'} icon="upload" onClick={() => input.current?.click()}>Choose a feed or list file</Button><input ref={input} type="file" hidden accept=".xml,.rss,.atom,.opml" onChange={async (e) => { const f = e.target.files?.[0]; if (f) read(await f.text()); e.target.value = ''; }} />
    {err && <p className="mt-3 text-warn" role="alert">{err}</p>}
    {feed && <section className="mt-5"><h3>{feed.title}</h3><p className="text-soft">{plural(feed.items.length, 'piece')}</p><ul className="mt-1">{feed.items.map((i, n) => { const have = books.some((b) => b.source.url === i.url); return <li key={n} className="flex items-start gap-3 border-b border-rule py-2"><span className="min-w-0 flex-1 leading-snug"><b className="block">{i.title}</b>{i.author && <span className="text-soft">{i.author}</span>}</span>{have ? <span className="hand text-soft">Saved</span> : <Button small icon="plus" onClick={() => add(i)}>Keep</Button>}</li>; })}</ul></section>}
  </div>;
}
void setPrefs;
