'use client';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { all, drop, get, getPrefs, patch, put, usePrefs } from '../lib/store';
import { go } from '../lib/router';
import { note } from '../lib/life';
import { citeShort } from '../lib/cite';
import { copyText, saveFile } from '../lib/platform';
import type { Mark, Meaning, Pos, RangeStyle } from '../lib/types';
import { Icon, type IconName } from '../ui/icons';
import { Button, Choice, Field, IconButton, Sheet, Slider, TagInput, TextArea, cx, say, useMedia } from '../ui/kit';
import { openFig } from '../ui/figstate';
import { Swatches, setInk } from '../ink/Tray';
import { addNote, addRange, keepQuote, markColor, type Desk, type Picked } from './desk';
import { LexicalPanel } from './LexicalPanel';

export const STYLES: { v: RangeStyle; t: string; icon: IconName }[] = [{ v: 'highlight', t: 'Highlight', icon: 'highlighter' }, { v: 'underline', t: 'Underline', icon: 'underline' }, { v: 'wavy', t: 'Wavy line', icon: 'wavy' }, { v: 'circle', t: 'Ring', icon: 'circle' }, { v: 'bracket', t: 'Bracket', icon: 'bracket' }, { v: 'strike', t: 'Cross out', icon: 'strike' }];
const letGo = () => getSelection()?.removeAllRanges();

/** What can be done with the words just chosen. On a phone it waits by the thumb; on a desk it stands beside the words. */
export function Pick({ d, p, stage, listen }: { d: Desk; p: Picked; stage: RefObject<HTMLDivElement | null>; listen?: () => void }) {
  const phone = useMedia('(max-width: 759px)'), prefs = usePrefs(), [more, setMore] = useState(false), [explore, setExplore] = useState(false), box = useRef<HTMLDivElement>(null), [at, setAt] = useState<CSSProperties>({ visibility: 'hidden' }), mark = p.mark ? get('marks', p.mark) : undefined;
  useLayoutEffect(() => {
    const s = stage.current?.getBoundingClientRect(), paper = stage.current?.querySelector('.sheet-paper')?.getBoundingClientRect(), b = box.current?.getBoundingClientRect(); if (!s || !paper || !b) return;
    const top = paper.top + p.box.y, bottom = top + p.box.h, mid = paper.left + p.box.x + p.box.w / 2; if (phone) { setAt(bottom > innerHeight - b.height - 24 && top > b.height + 40 ? { top: 0, bottom: 'auto' } : {}); return; }
    const above = top - b.height - 12 > 6, y = above ? top - b.height - 12 : Math.min(innerHeight - b.height - 8, bottom + 12); setAt({ left: Math.max(8, Math.min(innerWidth - b.width - 8, mid - b.width / 2)), top: y });
  }, [p, phone, more, stage]);
  const done = () => { letGo(); d.pick(null); };
  const ink = (style: RangeStyle, meaning?: Meaning, color?: string) => {
    if (mark) { d.hist.run([mark.id], () => patch('marks', mark.id, { style, meaning, color })); return; }
    setInk({ mark: style, ...(meaning && { meaning }) }); addRange(d, p, style, meaning, color); done();
  };
  const quote = () => { const q = keepQuote(d.book, { ...p, meaning: mark?.meaning }); done(); say('Kept in your commonplace book.', { act: { t: 'Undo', go: () => drop('quotes', q.id) } }); };
  const copy = async (whole: boolean) => { const q = { text: p.text, title: d.book.title, author: d.book.author, book: d.book.id, where: p.where } as Parameters<typeof citeShort>[0]; const ok = await copyText(whole ? `“${p.text}” ${citeShort(q).replace(/\*/g, '')}` : p.text); done(); say(ok ? 'Copied.' : 'Copying was not allowed here.'); };
  const chosen = mark ? prefs.meanings.find((m) => m.key === mark.meaning)?.name ?? (mark.color ? 'Your own colour' : 'Marked') : '';
  return <div ref={box} className={cx('pick', phone && 'pick-dock')} style={at} role="toolbar" aria-label={mark ? 'Change this mark' : 'Mark these words'} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input,select,textarea')) e.preventDefault(); }}>
    <div className="pick-row">{prefs.meanings.map((m) => <button key={m.key} type="button" className={cx('dot', mark?.meaning === m.key && 'on')} style={{ '--c': m.color } as CSSProperties} aria-label={m.name} data-tip={m.name} data-side="top" aria-pressed={mark ? mark.meaning === m.key : undefined} onClick={() => ink(mark?.style ?? prefs.ink.mark, m.key)}><i /></button>)}</div>
    {(chosen || p.mark) && <p className="pick-name hand">{chosen}</p>}
    <div className="pick-row pick-acts">
      <button type="button" onClick={quote}><Icon name="quote" size={21} />Keep</button>
      <button type="button" onClick={() => { letGo(); d.setNoting(mark ?? { fresh: p }); d.pick(null); }}><Icon name="note" size={21} />{mark?.note ? 'Edit note' : 'Note'}</button>
      <button type="button" onClick={() => void copy(false)}><Icon name="copy" size={21} />Copy</button>
      {mark && <button type="button" onClick={() => { d.hist.run([mark.id], () => drop('marks', mark.id)); done(); }}><Icon name="trash" size={21} />Rub out</button>}
      <button type="button" aria-expanded={explore} onClick={() => { setExplore(!explore); setMore(false); }}><Icon name="search" size={21} />Explore</button>
      <button type="button" aria-expanded={more} onClick={() => { setMore(!more); setExplore(false); }}><Icon name={more ? 'down' : 'dots'} size={21} />More</button>
    </div>
    {explore && <LexicalPanel key={p.text} context={[p.before, p.text, p.after].filter(Boolean).join(' ')} initial={p.text.trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').slice(0, 64)} />}
    {more && <div className="pick-more"><Choice icons small label="Kind of mark" value={mark?.style ?? prefs.ink.mark} options={STYLES} onChange={(v) => ink(v, mark ? mark.meaning : (prefs.ink.meaning as Meaning), mark?.color)} />
      <div className="pick-links"><button type="button" onClick={() => void copy(true)}>Copy with its source</button>{listen && <button type="button" onClick={() => { done(); listen(); }}>Read aloud from here</button>}<button type="button" onClick={() => { plant(d, p); done(); }}>Plant in an idea board</button>{prefs.fig.on && <button type="button" onClick={() => { openFig({ book: d.book.id, passage: p.text, where: p.where, pos: p.a as Pos }); done(); }}>Ask Fig about this</button>}</div></div>}
  </div>;
}
function plant(d: Desk, p: Picked) {
  const q = keepQuote(d.book, p), b = all('boards').filter((x) => x.type === 'garden').sort((a, c) => c.up - a.up)[0], node = { id: 'q' + q.id, kind: 'quote' as const, x: Math.round(Math.random() * 260 - 130), y: Math.round(Math.random() * 260 + 180), w: 240, text: p.text.trim(), ref: { type: 'quote' as const, id: q.id } };
  if (b) patch('boards', b.id, { nodes: [...b.nodes.filter((n) => n.id !== node.id), node] }); else put('boards', { title: 'Loose thoughts', type: 'garden', layout: 'free', paper: 'dotted', nodes: [node], edges: [], strokes: [], books: [d.book.id], quotes: [q.id] });
  const id = b?.id ?? all('boards').find((x) => x.title === 'Loose thoughts')?.id; say(`Planted in ${b?.title ?? 'a new board'}.`, { act: { t: 'See it', go: () => go({ room: 'ideas', id }) } });
}

/* ---------- a note, a question, a reference, or words typed on the page ---------- */
const KINDS = [{ v: 'note' as const, t: 'Note' }, { v: 'question' as const, t: 'Question' }, { v: 'reference' as const, t: 'Reference' }];
export function NoteSheet({ d }: { d: Desk }) {
  const src = d.noting!, fresh = 'fresh' in src ? src.fresh : null, m = fresh ? null : (src as Mark), typed = !!m?.spot, [t, setT] = useState(m?.note ?? ''), [kind, setKind] = useState<Mark['noteKind']>(m?.noteKind ?? 'note'), [size, setSize] = useState(m?.size ?? 17), [color, setColor] = useState(m?.color ?? '#3B3A44'), ink = usePrefs().ink, live = useRef({ t, kind, size, color }); live.current = { t, kind, size, color };
  const over = useRef(false);
  const keep = () => {
    if (over.current) return; over.current = true; const { t, kind, size, color } = live.current, s = t.trim(); d.setNoting(null);
    if (fresh) { if (!s) return; const at = fresh.a; if (fresh.to || fresh.rects) { const r = addRange(d, fresh, getPrefs().ink.mark, (kind === 'question' ? 'question' : getPrefs().ink.meaning) as Meaning); d.hist.run([r.id], () => patch('marks', r.id, { note: s, noteKind: kind }), true); note(kind === 'question' ? 'question' : 'note', d.book.id); } else addNote(d, at, s, kind); return; }
    if (!m) return; if (!s) { if (m.kind === 'range') d.hist.run([m.id], () => patch('marks', m.id, { note: undefined, noteKind: undefined })); else d.hist.run([m.id], () => drop('marks', m.id), !m.note); return; }
    d.hist.run([m.id], () => patch('marks', m.id, { note: s, noteKind: kind, ...(typed && { size, color }) }), !m.note); if (!m.note) note('note', d.book.id);
  };
  const said = fresh?.text ?? m?.text;
  return <Sheet title={typed ? 'Write on the page' : m?.note ? 'Your note' : 'A note in the margin'} onClose={keep} foot={<>{m && m.note && <Button icon="trash" className="mr-auto" onClick={() => { over.current = true; d.setNoting(null); d.hist.run([m.id], () => (m.kind === 'range' ? void patch('marks', m.id, { note: undefined, noteKind: undefined }) : drop('marks', m.id))); say('Note deleted.', { act: { t: 'Undo', go: () => d.hist.undo() } }); }}>Delete</Button>}<Button look="solid" onClick={keep}>Save</Button></>}>
    <div className="stack">
      {said && <p className="border-l-2 border-second pl-3 text-soft italic">{said.length > 180 ? said.slice(0, 180).trimEnd() + '…' : said}</p>}
      <TextArea data-autofocus aria-label="Your note" className="hand !text-[1.2rem]" placeholder={typed ? 'Type anything' : kind === 'question' ? 'What do you want to know?' : kind === 'reference' ? 'Where does this point to?' : 'What did this make you think?'} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); keep(); } }} />
      {typed ? <><Slider label="Size" min={10} max={40} step={1} value={size} onChange={setSize} /><Swatches value={color} onChange={setColor} own={ink.own} onOwn={(own) => setInk({ own })} /></> : <Choice small label="Kind of note" value={kind!} onChange={setKind} options={KINDS} />}
    </div>
  </Sheet>;
}

/* ---------- a clipping cut from the page ---------- */
export function ClipSheet({ d, p }: { d: Desk; p: Picked }) {
  const prefs = usePrefs(), [text, setText] = useState(p.text), [why, setWhy] = useState(''), [tags, setTags] = useState<string[]>([]), [meaning, setMeaning] = useState<string | undefined>(), known = [...new Set(all('quotes').flatMap((q) => q.tags))].sort(), c = p.clip!, close = () => d.pick(null);
  const keep = () => { const q = keepQuote(d.book, { ...p, text, meaning, image: c.src, iw: c.w, ih: c.h }); patch('quotes', q.id, { note: why.trim() || undefined, tags }); close(); say('Clipping kept.', { act: { t: 'See it', go: () => go({ room: 'collected', id: q.id }) } }); };
  return <Sheet title="Keep this clipping" onClose={close} foot={<><Button icon="download" className="mr-auto" onClick={async () => { const b = await (await fetch(c.src)).blob(); await saveFile(`${d.book.title} clipping.png`, b); }}>Save picture</Button><Button look="solid" onClick={keep}>Keep it</Button></>}>
    <div className="stack">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="clip-frame"><img src={c.src} width={c.w} height={c.h} alt={text ? `Clipping: ${text.slice(0, 120)}` : 'The clipping you cut out'} /></div>
      <Field label="The words in it" hint={p.text ? `From ${d.book.title}, ${p.where}. Check them against the picture.` : 'No text was found under this clipping, only the picture.'}><TextArea value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <Field label="Why keep it?"><TextArea value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
      <div className="pick-row" role="group" aria-label="What it means to you">{prefs.meanings.map((m) => <button key={m.key} type="button" className={cx('dot', meaning === m.key && 'on')} style={{ '--c': m.color } as CSSProperties} aria-label={m.name} data-tip={m.name} data-side="top" aria-pressed={meaning === m.key} onClick={() => setMeaning(meaning === m.key ? undefined : m.key)}><i /></button>)}</div>
      <TagInput label="Add a tag" value={tags} onChange={setTags} suggest={known} />
    </div>
  </Sheet>;
}
export const colourOf = (m: Mark) => markColor(m);
void useEffect; void IconButton;
