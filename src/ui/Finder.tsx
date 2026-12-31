'use client';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useAll } from '../lib/store';
import { go, href, type Route } from '../lib/router';
import { stateWord } from '../lib/books';
import { Icon, type IconName } from './icons';
import { Sheet, cx } from './kit';
import { ELSEWHERE, NAV } from './World';
import { openFig } from './figstate';

type Hit = { k: string; icon: IconName; t: string; d?: string; to?: Route; do?: () => void; score: number; group: string };
const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'");
const rank = (q: string, ...f: (string | undefined)[]) => { let best = 0; f.forEach((s, i) => { if (!s) return; const h = fold(s), at = h.indexOf(q); if (at < 0) { if (i === 0 && q.length > 2 && q.split(' ').every((w) => h.includes(w))) best = Math.max(best, 2); return; } best = Math.max(best, (i === 0 ? 10 : 5) + (at === 0 ? 5 : /\W/.test(h[at - 1] ?? ' ') ? 3 : 0) - Math.min(3, h.length / 60)); }); return best; };

/** One box for everything: books, sentences you kept, notes, poems, rooms. */
export function Finder({ onClose, onPark }: { onClose: () => void; onPark: () => void }) {
  const books = useAll('books'), quotes = useAll('quotes'), poems = useAll('poems'), marks = useAll('marks'), pages = useAll('pages'), boards = useAll('boards');
  const [raw, setRaw] = useState(''), q = fold(useDeferredValue(raw).trim()), [at, setAt] = useState(0), list = useRef<HTMLDivElement>(null);
  const hits = useMemo<Hit[]>(() => {
    const rooms: Hit[] = [...NAV, ...ELSEWHERE].map((n) => ({ k: 'r' + n.room, icon: n.icon, t: n.t, to: { room: n.room }, score: q ? rank(q, n.t) : 1, group: 'Rooms' }));
    const acts: Hit[] = [{ k: 'x1', icon: 'plus', t: 'Add books', to: { room: 'library', id: 'add' }, score: 0, group: 'Do' }, { k: 'x2', icon: 'thought', t: 'Park a thought', do: onPark, score: 0, group: 'Do' }, { k: 'x3', icon: 'club', t: 'Ask Fig', do: () => openFig(), score: 0, group: 'Do' }, { k: 'x4', icon: 'plus', t: 'New idea board', to: { room: 'ideas', id: 'new' }, score: 0, group: 'Do' }];
    acts.forEach((a) => (a.score = q ? rank(q, a.t) : 1));
    if (!q) return [...[...books].filter((b) => b.openedAt).sort((a, b) => b.openedAt! - a.openedAt!).slice(0, 5).map((b): Hit => ({ k: b.id, icon: 'read', t: b.title, d: `${b.author}. ${stateWord(b)}`, to: { room: 'read', id: b.id }, score: 1, group: 'Recently opened' })), ...acts, ...rooms];
    const out: Hit[] = [
      ...books.map((b): Hit => ({ k: b.id, icon: b.format === 'bookmark' ? 'link' : 'library', t: b.title, d: `${b.author || 'Unknown author'}. ${stateWord(b)}`, to: b.format === 'bookmark' ? { room: 'library', id: b.id } : { room: 'read', id: b.id }, score: rank(q, b.title, b.author, b.tags.join(' '), b.subjects?.join(' ')) * 1.4, group: 'Books' })),
      ...poems.map((p): Hit => ({ k: p.id, icon: 'poetry', t: p.title, d: p.poet, to: { room: 'poetry', id: p.id }, score: rank(q, p.title, p.poet, p.lines.join(' ')), group: 'Poems' })),
      ...quotes.map((x): Hit => ({ k: x.id, icon: 'quote', t: '“' + clip(x.text, q) + '”', d: `${x.author}, ${x.title}`, to: { room: 'collected', id: x.id }, score: rank(q, x.text, x.author, x.title, x.note, x.tags.join(' ')), group: 'Quotations' })),
      ...marks.filter((m) => m.note).map((m): Hit => ({ k: m.id, icon: 'note', t: clip(m.note!, q), d: 'Margin note in ' + (books.find((b) => b.id === m.book)?.title ?? 'a book'), to: { room: 'read', id: m.book, sub: m.id }, score: rank(q, m.note), group: 'Notes' })),
      ...pages.map((p): Hit => ({ k: p.id, icon: 'note', t: p.title, d: 'Notebook. ' + clip(p.body, q), to: { room: 'read', id: p.book ?? '', sub: 'notebook' }, score: rank(q, p.title, p.body), group: 'Notes' })),
      ...boards.map((b): Hit => ({ k: b.id, icon: 'ideas', t: b.title, d: b.question, to: { room: 'ideas', id: b.id }, score: rank(q, b.title, b.question, b.nodes.map((n) => n.text).join(' ')), group: 'Ideas' })), ...rooms, ...acts,
    ];
    return out.filter((h) => h.score > 0).sort((a, b) => b.score - a.score).slice(0, 24);
  }, [q, books, quotes, poems, marks, pages, boards, onPark]);
  useEffect(() => setAt(0), [q]);
  const pick = (h?: Hit) => { if (!h) return; onClose(); if (h.do) h.do(); else if (h.to) go(h.to); };
  useEffect(() => { list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' }); }, [at]);
  let group = '';
  return <Sheet title="Search everything" onClose={onClose} plain>
    <div className="-mt-1 mr-10 flex items-center gap-2 border-b-2 border-ink pb-1"><Icon name="search" /><input data-autofocus role="combobox" aria-expanded aria-controls="finds" aria-activedescendant={hits[at] ? 'find' + at : undefined} aria-label="Search books, quotations, notes and poems" className="w-full bg-transparent py-2 text-xl outline-none placeholder:text-soft" placeholder="A title, a phrase, a poet, a room" value={raw} onChange={(e) => setRaw(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(hits.length - 1, a + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); } if (e.key === 'Enter') { e.preventDefault(); pick(hits[at]); } }} /></div>
    <div ref={list} id="finds" role="listbox" aria-label="Results" className="mt-2 grid">
      {hits.map((h, i) => { const head = h.group !== group && !q ? (group = h.group) : ''; return <div key={h.k}>{head && <p className="hand mt-3 mb-1 text-soft">{head}</p>}<a id={'find' + i} data-i={i} role="option" aria-selected={i === at} tabIndex={-1} href={h.to ? href(h.to) : '#'} onPointerMove={() => setAt(i)} onClick={(e) => { e.preventDefault(); pick(h); }} className={cx('flex min-h-11 items-center gap-3 px-2 py-1.5', i === at && 'bg-(--glow)')}><Icon name={h.icon} size={19} /><span className="min-w-0"><span className="line-clamp-2 leading-snug font-bold">{h.t}</span>{h.d && <span className="block truncate text-soft">{h.d}</span>}</span></a></div>; })}
      {q && !hits.length && <p className="py-6 text-soft">Nothing here matches “{raw.trim()}”. Try fewer words, or a name.</p>}
    </div>
  </Sheet>;
}
function clip(s: string, q: string, n = 120) { const i = q ? fold(s).indexOf(q) : 0; const a = Math.max(0, i - 40); return (a ? '…' : '') + s.slice(a, a + n).replace(/\s+/g, ' ') + (s.length > a + n ? '…' : ''); }
