'use client';
import { useEffect, useMemo, useState } from 'react';
import { all, get, getMeta, setMeta } from '../lib/store';
import { note } from '../lib/life';
import type { Id, Quote } from '../lib/types';
import { Icon } from './icons';
import { Button, Empty, Sheet } from './kit';

/** Practising from your own keeping: read the words, try to place them, then look. Nothing is scored. */
export function Recall({ book, only, onClose }: { book?: Id; only?: Quote[]; onClose: () => void }) {
  const [seen, setSeen] = useState<Record<Id, number> | null>(null), [at, setAt] = useState(0), [open, setOpen] = useState(false), [knew, setKnew] = useState(0);
  useEffect(() => { void getMeta<Record<Id, number>>('recalled').then((r) => setSeen(r ?? {})); }, []);
  const deck = useMemo(() => { if (!seen) return []; const from = (only ?? all('quotes').filter((q) => !book || q.book === book)).filter((q) => q.text.trim().length > 12); return [...from].sort((a, b) => (seen[a.id] ?? 0) - (seen[b.id] ?? 0) || a.at - b.at).slice(0, 5); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [seen === null]);
  if (!seen) return null; const q = deck[at];
  const next = (yes: boolean) => { const now = { ...seen, [q.id]: yes ? Date.now() : (seen[q.id] ?? 1) }; setSeen(now); setMeta('recalled', now); note('recall', q.book); if (yes) setKnew(knew + 1); setOpen(false); setAt(at + 1); };
  return <Sheet title="Do you remember?" onClose={onClose} foot={q ? open ? <><Button onClick={() => next(false)}>Not yet</Button><Button look="solid" onClick={() => next(true)}>I knew it</Button></> : <Button look="solid" icon="eye" onClick={() => setOpen(true)}>Show me</Button> : <Button look="solid" onClick={onClose}>Done</Button>}>
    {!deck.length ? <Empty motif="acorn" title="Nothing to practise yet">Keep a few quotations first. They come back here one at a time.</Empty> : !q ? <Empty motif="teacup" title={knew ? `You placed ${knew} of ${deck.length}` : 'That is enough for now'}>{knew < deck.length ? 'The others will come round first next time.' : 'They will come back when some time has passed.'}</Empty> : <div className="recall">
      <p className="text-soft">Whose words are these, and what was going on? Say it aloud if you can.</p>
      <blockquote>{q.text}</blockquote>
      {open ? <div className="recall-answer"><b>{q.author || 'Unknown author'}</b><span>{q.title}{q.where ? `, ${q.where}` : ''}</span>{q.note && <p className="hand">{q.note}</p>}{q.book && get('books', q.book)?.about && <small className="text-soft">{get('books', q.book)!.about!.slice(0, 180)}</small>}</div> : <p className="recall-hint"><Icon name="acorns" /> {at + 1} of {deck.length}</p>}
    </div>}
  </Sheet>;
}
