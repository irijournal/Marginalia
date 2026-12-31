'use client';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { setPrefs, useAll, useOne, usePrefs } from '../lib/store';
import { go } from '../lib/router';
import { lastRead, loadFlow, stateWord, touchBook } from '../lib/books';
import type { Book, Flow } from '../lib/types';
import { Front } from '../ui/BookArt';
import { Icon } from '../ui/icons';
import { Button, Empty, Page, cx, mins, plural, useTheme } from '../ui/kit';
import { readingPaper } from '../lib/themes';

const FlowReader = lazy(() => import('../reader/FlowReader').then((m) => ({ default: m.FlowReader })));
const PdfReader = lazy(() => import('../reader/PdfReader').then((m) => ({ default: m.PdfReader })));

export default function Read({ id, sub }: { id?: string; sub?: string }) {
  const book = useOne('books', id); useEffect(() => { if (book && book.format !== 'bookmark') touchBook(book.id); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);
  if (!id) return <Table />;
  if (!book) return <Away title="That book is not in this town" text="It may have been removed, or added on another device." />;
  if (book.format === 'bookmark') return <Away title={`Only a link to ${book.title} is kept here`} text="The site did not allow its text to be brought in, so it has to be read where it lives." link={book.source.url} />;
  return <Open key={id} book={book} jump={sub} />;
}
function Open({ book, jump }: { book: Book; jump?: string }) {
  const [flow, setFlow] = useState<Flow | null>(null), [err, setErr] = useState(''), pdf = book.format === 'pdf';
  useEffect(() => { if (pdf) return; let off = false; loadFlow(book).then((f) => { if (!off) { if (f.chapters.length) setFlow(f); else setErr('This file opened, but there were no words in it.'); } }, (e) => { if (!off) setErr((e as Error).message); }); return () => { off = true; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [book.id]);
  if (err) return <Away title={`${book.title} could not be opened`} text={err} />;
  if (pdf) return <Suspense fallback={<Waiting book={book} />}><PdfReader book={book} jump={jump} /></Suspense>;
  return flow ? <Suspense fallback={<Waiting book={book} />}><FlowReader book={book} flow={flow} jump={jump} /></Suspense> : <Waiting book={book} />;
}
export function Waiting({ book }: { book: Book }) { const t = useTheme(), p = readingPaper(usePrefs().reading.paper, t); return <div className="fixed inset-0 grid place-items-center" style={{ background: p.paper, color: p.ink }} aria-busy><p className="hand text-xl">Opening {book.title}…</p></div>; }
function Away({ title, text, link }: { title: string; text: string; link?: string }) { return <div className="grid min-h-dvh place-items-center bg-paper p-6"><Empty motif="key" title={title} act={<>{link && <a className="btn btn-solid" href={link} target="_blank" rel="noopener noreferrer"><Icon name="link" size={18} />Open the page</a>}<Button icon="town" look={link ? 'line' : 'solid'} onClick={() => go('town')}>Back to the town</Button></>}>{text}</Empty></div>; }

const SPANS = [5, 10, 15, 25, 45];
/** The table by the lamp: the book you had open, and one button. */
function Table() {
  const books = useAll('books'), sessions = useAll('sessions'), prefs = usePrefs(), last = lastRead(books), others = useMemo(() => books.filter((b) => b.id !== last?.id && b.openedAt && b.format !== 'bookmark' && b.state !== 'completed').sort((a, b) => b.openedAt! - a.openedAt!).slice(0, 8), [books, last]);
  const today = useMemo(() => { const m = new Date(); m.setHours(0, 0, 0, 0); return sessions.filter((s) => !s.demo && s.start >= m.getTime()).reduce((n, s) => n + s.secs, 0); }, [sessions]);
  if (!last) return <Page title="Reading room"><Empty motif="lamp" title="The lamp is lit and the table is clear" act={<Button look="solid" icon="library" onClick={() => go('library')}>Choose a book</Button>}>Pick any book and it will wait for you here.</Empty></Page>;
  const start = (m?: number) => { if (m) { setPrefs({ session: { ...prefs.session, mins: m } }); sessionStorage.setItem('candle', String(m)); } go({ room: 'read', id: last.id }); };
  return <Page title="Reading room">
    <section className="desk-table"><button type="button" className="table-book" onClick={() => start()} aria-label={`Open ${last.title}`}><Front b={last} eager /></button>
      <div><h2 className="text-[2rem]">{last.title}</h2><p className="text-lg">{last.author}</p><p className="hand mt-1 text-soft">{stateWord(last)}{today >= 60 ? `, and ${mins(today)} of reading today` : ''}</p>
        <div className="mt-4"><Button look="solid" icon="read" onClick={() => start()}>Carry on reading</Button></div>
        <div className="mt-6"><p className="hand text-soft">Or just for a little while</p><div className="spans mt-1">{SPANS.map((m) => <button key={m} type="button" onClick={() => start(m)} aria-label={`Read for ${plural(m, 'minute')}`}><b>{m}</b>min</button>)}</div></div></div></section>
    {others.length > 0 && <section className="mt-10"><h2>Also on the table</h2><div className={cx('mt-3 flex gap-5 overflow-x-auto pb-4 [scrollbar-width:thin]')}>{others.map((b) => <button key={b.id} type="button" className="w-[104px] flex-none text-left" onClick={() => go({ room: 'read', id: b.id })}><Front b={b} className="block w-full" /><b className="mt-2 block leading-tight">{b.title}</b><small className="hand text-soft">{stateWord(b)}</small></button>)}</div></section>}
  </Page>;
}
