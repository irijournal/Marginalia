'use client';
import { usePrefs } from '../lib/store';
import { go } from '../lib/router';
import { readingPaper } from '../lib/themes';
import type { Book } from '../lib/types';
import { Icon } from '../ui/icons';
import { Button, Empty, useTheme } from '../ui/kit';

export function Waiting({ book }: { book: Book }) { const t = useTheme(), p = readingPaper(usePrefs().reading.paper, t); return <div className="fixed inset-0 grid place-items-center" style={{ background: p.paper, color: p.ink }} aria-busy><p className="hand text-xl">Opening {book.title}…</p></div>; }
/** What stands in the reader's place when a book cannot be opened: why, and somewhere to go. */
export function Away({ title, text, link }: { title: string; text: string; link?: string }) { return <div className="grid min-h-dvh place-items-center bg-paper p-6"><Empty motif="key" title={title} act={<>{link && <a className="btn btn-solid" href={link} target="_blank" rel="noopener noreferrer"><Icon name="link" size={18} />Open the page</a>}<Button icon="town" look={link ? 'line' : 'solid'} onClick={() => go('town')}>Back to the town</Button></>}>{text}</Empty></div>; }
