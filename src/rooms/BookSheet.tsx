'use client';
import { useMemo, useRef, useState } from 'react';
import { all, get, patch, put, saveBlob, useAll, useOne } from '../lib/store';
import { go } from '../lib/router';
import { lengthWord, loadFile, removeBook, stateWord } from '../lib/books';
import { HOODS, isPage, type Book, type BookKind, type BookState, type Hood, type Id } from '../lib/types';
import type { Crown, DoorKind, Plan, WindowKind } from '../art/building';
import { COVER_LAYOUTS, type CoverLayout } from '../art/cover';
import { FACES, type FaceKey } from '../art/lettering';
import { MOTIFS, type MotifName } from '../art/motifs';
import { lookOf, useBuilding } from '../lib/design';
import { cite, citeShort } from '../lib/cite';
import { copyText, openLink, saveFile } from '../lib/platform';
import { note } from '../lib/life';
import { SolidBook } from '../ui/BookArt';
import { Icon } from '../ui/icons';
import { Button, Chips, Choice, Demo, Field, IconButton, Input, Menu, Motif, Select, Sheet, TagInput, TextArea, cx, plural, say, useTheme, when } from '../ui/kit';

type Tab = 'about' | 'look' | 'details' | 'marks';
/** The doorstep: what this book is, and one clear way in. */
export function BookSheet({ id, onClose, start = 'about', routed }: { id: Id; onClose: () => void; start?: Tab; routed?: boolean }) {
  const b = useOne('books', id), [tab, setTab] = useState<Tab>(start);
  if (!b) return null;
  const enter = () => { onClose(); if (b.format === 'bookmark') openLink(b.source.url); else go({ room: 'read', id: b.id }); };
  const gone = () => { const back = removeBook(b.id); onClose(); say(`${b.title} has moved out.`, { act: { t: 'Undo', go: back } }); };
  return <Sheet title={b.title} plain wide routed={routed} onClose={onClose}>
    <div className="grid gap-x-9 gap-y-6 md:grid-cols-[250px_1fr]">
      <div className="grid content-start justify-items-center gap-3 pt-2"><SolidBook b={b} w={176} /><p className="hand text-center text-soft">Drag to see the spine</p></div>
      <div className="min-w-0">
        <div className="flex items-start gap-2 pr-10"><div className="min-w-0 flex-1"><h2 aria-hidden className="text-[2rem]">{b.title}</h2><p className="mt-1 text-lg">{b.author || 'Unknown author'}{b.year ? `, ${b.year}` : ''}</p></div></div>
        <p className="hand mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-soft">{stateWord(b)}{lengthWord(b) && <span>{lengthWord(b)}</span>}{b.demo && <Demo />}</p>
        <div className="mt-4 flex items-center gap-1.5">
          <Button look="solid" className="max-sm:flex-1" icon={b.format === 'bookmark' ? 'link' : 'read'} onClick={enter} data-autofocus>{b.format === 'bookmark' ? 'Open the page' : b.state === 'unread' ? 'Start reading' : b.state === 'completed' ? 'Read again' : 'Continue reading'}</Button>
          <IconButton icon="heart" label={b.fav ? 'Remove from favourites' : 'Add to favourites'} on={!!b.fav} onClick={() => patch('books', id, { fav: !b.fav })} />
          <Menu label="More for this book" items={[{ t: 'Copy the citation', icon: 'quote', go: async () => { note('cite', b.id); say((await copyText(cite(b))) ? 'Citation copied.' : 'Copying was not allowed here.'); } }, b.file ? { t: 'Save the original file', icon: 'download', go: async () => { try { const d = await loadFile(b); await saveFile((b.source.file ?? b.title) + (b.source.file ? '' : b.format === 'pdf' ? '.pdf' : '.epub'), new Blob([d])); } catch (e) { say((e as Error).message, { kind: 'warn' }); } } } : null, b.source.url ? { t: 'Open where it came from', icon: 'link', go: () => openLink(b.source.url) } : null, { t: 'Export notes', icon: 'download', go: () => exportNotes(b) }, { t: 'Remove from the town', icon: 'trash', danger: true, go: gone }].filter(Boolean) as never} />
        </div>
        <div className="mt-6 -mx-1 overflow-x-auto border-b border-rule [scrollbar-width:none] *:flex-nowrap *:whitespace-nowrap"><Choice small label="Section" value={tab} onChange={setTab} options={[{ v: 'about', t: 'About' }, { v: 'marks', t: 'Marks' }, { v: 'look', t: 'Look' }, { v: 'details', t: 'Details' }]} /></div>
        <div className="pt-4">{tab === 'about' ? <About b={b} /> : tab === 'marks' ? <Marks b={b} close={onClose} /> : tab === 'look' ? <LookTab b={b} /> : <Details b={b} />}</div>
      </div>
    </div>
  </Sheet>;
}

function About({ b }: { b: Book }) {
  const books = useAll('books'), shelves = useMemo(() => [...new Set(books.flatMap((x) => x.shelves))].sort(), [books]), tags = useMemo(() => [...new Set(books.flatMap((x) => x.tags))].sort(), [books]);
  return <div className="stack">
    {b.about && <p className="max-w-[60ch]">{b.about}</p>}
    <Field label="Where are you with it?"><Choice small label="Reading state" value={b.state} onChange={(state: BookState) => { patch('books', b.id, { state, ...(state === 'completed' ? { finishedAt: Date.now(), progress: 1 } : {}) }); if (state === 'completed' && b.state !== 'completed') note('finish', b.id); }} options={[{ v: 'unread', t: 'Not started' }, { v: 'reading', t: 'Reading' }, { v: 'paused', t: 'Paused' }, { v: 'completed', t: 'Finished' }]} /></Field>
    <Field label="Shelves"><TagInput label="Add to a shelf" value={b.shelves} suggest={shelves} onChange={(v) => patch('books', b.id, { shelves: v })} /></Field>
    <Field label="Tags"><TagInput label="Add a tag" value={b.tags} suggest={tags} onChange={(v) => patch('books', b.id, { tags: v })} /></Field>
    <p className="text-[.95rem] text-soft">{provenance(b)}</p>
  </div>;
}
const provenance = (b: Book) => { const s = b.source, parts = { sample: 'Part of the starter shelf.', upload: `Added from ${s.file ?? 'a file'} on this device.`, gutenberg: 'From Project Gutenberg.', sarit: 'From the SARIT Sanskrit and Indic text corpus.', openlibrary: 'A catalogue record from Open Library. The text itself is not here.', link: `Saved from ${s.site ?? s.url ?? 'a link'}.`, paste: 'Pasted in by you.', feed: `From the feed ${s.site ?? ''}.`, friend: 'Recommended by a friend.' }[s.kind]; return [parts, s.note, s.rights && s.rights + '.', `Moved in ${when(b.at)}.`].filter(Boolean).join(' '); };

function Marks({ b, close }: { b: Book; close: () => void }) {
  const marks = useAll('marks').filter((m) => m.book === b.id), quotes = useAll('quotes').filter((q) => q.book === b.id);
  const list = marks.filter((m) => m.text || m.note).sort((p, q) => (isPage(p.a) ? p.a.page * 1e6 : p.a.ch * 1e6 + p.a.b) - (isPage(q.a) ? q.a.page * 1e6 : q.a.ch * 1e6 + q.a.b)), ink = marks.filter((m) => m.kind === 'ink').length;
  if (!marks.length && !quotes.length) return <p className="text-soft">Nothing in the margins yet. Open the book, press the pencil, and write anywhere.</p>;
  return <div><p className="text-soft">{[ink && plural(ink, 'handwritten mark'), list.length && plural(list.length, 'marked passage or note', 'marked passages and notes'), quotes.length && plural(quotes.length, 'quotation')].filter(Boolean).join(', ')}.</p>
    <ul className="mt-2">{list.slice(0, 60).map((m) => <li key={m.id}><button type="button" className="w-full border-b border-rule py-2 text-left leading-snug hover:bg-wash" onClick={() => { close(); go({ room: 'read', id: b.id, sub: m.id }); }}>{m.note ? <span className="hand text-[1.05rem]">{m.note}</span> : <q>{m.text}</q>}</button></li>)}</ul></div>;
}
function exportNotes(b: Book) {
  const marks = all('marks').filter((m) => m.book === b.id), quotes = all('quotes').filter((q) => q.book === b.id), pages = all('pages').filter((p) => p.book === b.id);
  const md = [`# ${b.title}`, b.author && `by ${b.author}`, '', cite(b), '', quotes.length ? '## Quotations\n' + quotes.map((q) => `> ${q.text.replace(/\n/g, '\n> ')}\n>\n> ${citeShort(q)}${q.note ? `\n\n${q.note}` : ''}`).join('\n\n') : '', marks.some((m) => m.text || m.note) ? '## In the margins\n' + marks.filter((m) => m.text || m.note).map((m) => (m.note ? `- ${m.noteKind === 'question' ? 'Question: ' : ''}${m.note}` : `- “${m.text}”${m.meaning ? ` (${m.meaning})` : ''}`)).join('\n') : '', pages.length ? '## Notebook\n' + pages.map((p) => `### ${p.title}\n${p.body}`).join('\n\n') : '', marks.some((m) => m.kind === 'ink') ? `\n${plural(marks.filter((m) => m.kind === 'ink').length, 'handwritten mark')} stay with the page. Export annotated pages from the reader to keep them as pictures.` : ''].filter(Boolean).join('\n\n');
  void saveFile(b.title.replace(/[^\p{L}\p{N} ]/gu, '') + ' notes.md', md, 'text/markdown').then((ok) => say(ok ? 'Notes saved.' : 'The file could not be saved here.'));
}

const WALL_OF = (n: number) => Array.from({ length: n }, (_, i) => i);
function LookTab({ b }: { b: Book }) {
  const t = useTheme(), d = b.design, set = (p: Partial<Book['design']>) => patch('books', b.id, (x) => ({ design: { ...x.design, ...p } })), look = lookOf(b, t), house = useBuilding(look, t), file = useRef<HTMLInputElement>(null);
  const opt = <T extends string>(vals: Record<T, string>) => [{ v: '' as T | '', t: 'As it falls' }, ...(Object.keys(vals) as T[]).map((v) => ({ v: v as T | '', t: vals[v] }))];
  const own = async (f?: File) => { if (!f) return; const { shrink } = await import('../lib/epub'); const u = await shrink(f, 700); if (!u) { say('That picture could not be read.', { kind: 'warn' }); return; } await saveBlob('cover/' + b.id, u); patch('books', b.id, { coverImage: undefined }); setTimeout(() => patch('books', b.id, { coverImage: 'cover/' + b.id }), 0); };
  const shuffle = () => { const r = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]; set({ wall: undefined, wallIndex: Math.floor(Math.random() * t.art.walls.length), cover: r(COVER_LAYOUTS), motif: r(MOTIFS), face: r(Object.keys(FACES) as FaceKey[]), plan: r(['classic', 'author', 'balcony', 'ornate'] as Plan[]), crown: r(['plain', 'gable', 'dome', 'turret', 'battlement', 'mansard', 'chimneys', 'pediment', 'grass'] as Crown[]), window: undefined, door: undefined, h: undefined }); };
  return <div className="grid gap-6 lg:grid-cols-[1fr_150px]"><div className="stack">
    <Field label="Colours"><div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Wall colours">{WALL_OF(t.art.walls.length).map((i) => { const w = t.art.walls[i], on = !d.wall && d.wallIndex === i; return <button key={i} type="button" role="radio" aria-checked={on} aria-label={`Colours ${i + 1}`} onClick={() => set({ wallIndex: i, wall: undefined })} className={cx('grid h-11 w-9 grid-rows-[3fr_1fr] overflow-hidden rounded-[3px_5px_4px_6px] border-2', on ? 'border-ink outline-2 outline-offset-2 outline-accent' : 'border-transparent')}><span style={{ background: w.base }} /><span style={{ background: w.trim }} /></button>; })}</div></Field>
    <div className="grid grid-cols-2 gap-3"><Field label="Front cover"><Select value={(d.cover ?? '') as CoverLayout | ''} onChange={(v) => set({ cover: v || undefined })} options={opt<CoverLayout>({ vignette: 'Framed picture', poster: 'Big letters', scene: 'Landscape', label: 'Pattern and label', folk: 'Folk flowers', arch: 'Through an arch' })} /></Field>
      <Field label="Lettering"><Select value={(d.face ?? '') as FaceKey | ''} onChange={(v) => set({ face: v || undefined })} options={opt(Object.fromEntries(Object.entries(FACES).map(([k, f]) => [k, f.family])) as Record<FaceKey, string>)} /></Field>
      <Field label="House"><Select value={(d.plan ?? '') as Plan | ''} onChange={(v) => set({ plan: v || undefined })} options={opt<Plan>({ classic: 'Town house', author: 'Author first', vertical: 'Tall and thin', shop: 'Corner shop', balcony: 'With a balcony', ornate: 'Ornate' })} /></Field>
      <Field label="Roof"><Select value={(d.crown ?? '') as Crown | ''} onChange={(v) => set({ crown: v || undefined })} options={opt<Crown>({ plain: 'Flat', gable: 'Gable', dome: 'Dome', turret: 'Turret', battlement: 'Battlements', mansard: 'Mansard', chimneys: 'Chimneys', pediment: 'Pediment', grass: 'Grass roof' })} /></Field>
      <Field label="Windows"><Select value={(d.window ?? '') as WindowKind | ''} onChange={(v) => set({ window: v || undefined })} options={opt<WindowKind>({ sash: 'Sash', arch: 'Arched', round: 'Porthole', gothic: 'Gothic', ogee: 'Ogee', deco: 'Deco', tall: 'Tall' })} /></Field>
      <Field label="Door"><Select value={(d.door ?? '') as DoorKind | ''} onChange={(v) => set({ door: v || undefined })} options={opt<DoorKind>({ arch: 'Arched', pilaster: 'Columns', studded: 'Studded', round: 'Round', double: 'Double', ogee: 'Ogee', tiny: 'With a tiny one beside it', plain: 'Plain' })} /></Field></div>
    <Field label="Picture"><div className="flex max-h-40 flex-wrap gap-1 overflow-auto p-1" role="radiogroup" aria-label="Picture">{MOTIFS.map((m) => <button key={m} type="button" role="radio" aria-checked={look.cover.motif === m} aria-label={m} className={cx('rounded-md p-1 hover:bg-wash', look.cover.motif === m && 'bg-(--glow)')} onClick={() => set({ motif: m })}><Motif name={m} size={34} /></button>)}</div></Field>
    <div className="flex flex-wrap gap-2"><Button small icon="refresh" onClick={shuffle}>Surprise me</Button><Button small icon="upload" onClick={() => file.current?.click()}>Use my own cover</Button>{b.coverImage && <Button small look="text" onClick={() => patch('books', b.id, { coverImage: undefined })}>Back to the drawn cover</Button>}<input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void own(e.target.files?.[0]); e.target.value = ''; }} /></div>
  </div><div className="hidden justify-self-center lg:block">{house && <svg className="lit" width={132} viewBox={`-4 ${house.top - 6} ${house.w + house.d + 8} ${30 - house.top}`} role="img" aria-label="Its building in the town" dangerouslySetInnerHTML={{ __html: house.svg }} />}</div></div>;
}
function Details({ b }: { b: Book }) {
  const set = (p: Partial<Book>) => patch('books', b.id, p);
  return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Title"><Input defaultValue={b.title} onBlur={(e) => e.target.value.trim() && set({ title: e.target.value.trim() })} /></Field><Field label="Author"><Input defaultValue={b.author} onBlur={(e) => set({ author: e.target.value.trim() })} /></Field>
    <Field label="Year"><Input defaultValue={b.year} onBlur={(e) => set({ year: e.target.value.trim() || undefined })} /></Field><Field label="Publisher"><Input defaultValue={b.publisher} onBlur={(e) => set({ publisher: e.target.value.trim() || undefined })} /></Field>
    <Field label="Kind"><Select value={b.kind} onChange={(kind: BookKind) => set({ kind })} options={[{ v: 'book', t: 'Book' }, { v: 'article', t: 'Article' }, { v: 'essay', t: 'Essay' }, { v: 'paper', t: 'Academic paper' }, { v: 'poem', t: 'Poem' }]} /></Field>
    <Field label="Neighbourhood"><Select value={b.hood} onChange={(hood: Hood) => set({ hood })} options={(Object.keys(HOODS) as Hood[]).map((v) => ({ v, t: HOODS[v] }))} /></Field>
    <div className="sm:col-span-2"><Field label="Subjects"><TagInput label="Add a subject" value={b.subjects ?? []} onChange={(subjects) => set({ subjects })} /></Field></div>
    <div className="sm:col-span-2"><Field label="About it"><TextArea value={b.about ?? ''} onChange={(e) => set({ about: e.target.value })} /></Field></div>
    <Field label="Link"><Input type="url" defaultValue={b.source.url} onBlur={(e) => set({ source: { ...b.source, url: e.target.value.trim() || undefined } })} /></Field>
  </div>;
}
void Chips; void Icon; void get; void put;
