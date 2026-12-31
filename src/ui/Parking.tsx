'use client';
import { useState } from 'react';
import { all, drop, patch, put, useAll, useOne } from '../lib/store';
import { useRoute } from '../lib/router';
import { note } from '../lib/life';
import { Icon } from './icons';
import { Button, IconButton, Menu, Sheet, TextArea, say, when } from './kit';

/** Somewhere to put a thought down so it stops asking to be thought. */
export function Parking({ onClose }: { onClose: () => void }) {
  const [t, setT] = useState(''), list = useAll('parked'), route = useRoute(), book = useOne('books', route.room === 'read' ? route.id : undefined), [old, setOld] = useState(false);
  const save = () => { if (!t.trim()) return; put('parked', { text: t.trim(), book: book?.id, where: book?.title }); note('thought', book?.id); setT(''); say('Parked. It will still be here later.'); onClose(); };
  const open = list.filter((p) => !p.done).sort((a, b) => b.at - a.at), done = list.filter((p) => p.done).sort((a, b) => b.up - a.up).slice(0, 12);
  return <Sheet title="Park a thought" onClose={onClose}>
    <TextArea data-autofocus aria-label="Your thought" placeholder="Anything. It does not have to make sense yet." value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !e.shiftKey)) { e.preventDefault(); save(); } }} />
    <div className="mt-3 flex items-center justify-between gap-3"><span className="hand text-soft">{book ? `You were reading ${book.title}.` : ''}</span><Button look="solid" onClick={save} disabled={!t.trim()}>Park it</Button></div>
    {open.length > 0 && <section className="mt-6"><h3 className="hand mb-1 text-lg">Waiting for you</h3><ul className="grid">{open.map((p) => <li key={p.id} className="flex items-start gap-2 border-b border-rule py-2"><button type="button" className="tick mt-0.5" aria-label="Mark as dealt with" onClick={() => patch('parked', p.id, { done: true })}><Icon name="check" size={15} /></button><span className="flex-1 leading-snug">{p.text}<small className="block text-soft">{when(p.at)}{p.where ? `, while reading ${p.where}` : ''}</small></span><Menu label="More" small items={[{ t: 'Copy into an idea board', icon: 'ideas', go: () => { const b = all('boards').filter((x) => x.type === 'garden').sort((a, c) => c.up - a.up)[0]; const node = { id: p.id, kind: 'sticky' as const, x: Math.random() * 200 - 100, y: Math.random() * 200 - 100, w: 200, text: p.text, color: '#F2C230' }; if (b) patch('boards', b.id, { nodes: [...b.nodes.filter((n) => n.id !== p.id), node] }); else put('boards', { title: 'Loose thoughts', type: 'garden', layout: 'free', paper: 'dotted', nodes: [node], edges: [], strokes: [], books: [], quotes: [] }); patch('parked', p.id, { done: true }); say(`Planted in ${b?.title ?? 'a new board'}.`); } }, { t: 'Delete', icon: 'trash', danger: true, go: () => { drop('parked', p.id); say('Deleted.', { act: { t: 'Undo', go: () => put('parked', p) } }); } }]} /></li>)}</ul></section>}
    {done.length > 0 && <div className="mt-4"><Button look="hand" small onClick={() => setOld(!old)}>{old ? 'Hide' : 'Show'} {done.length} dealt with</Button>{old && <ul className="mt-1">{done.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 py-1 text-soft line-through">{p.text}<IconButton icon="undo" label="Bring back" size={16} onClick={() => patch('parked', p.id, { done: false })} /></li>)}</ul>}</div>}
  </Sheet>;
}
