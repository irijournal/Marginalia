'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { figWorm } from '../art/fig';
import { lastRead } from '../lib/books';
import { cite, missing } from '../lib/cite';
import { plantMap, talk } from '../lib/figtalk';
import { WAYS, compose, readMap, type ArgumentMap, type FigRequest, type Way } from '../lib/figvoice';
import { note } from '../lib/life';
import { copyText, isPreview, useStatus } from '../lib/platform';
import { go } from '../lib/router';
import { keyWords, searchShelf, soFar, type Source } from '../lib/shelfsearch';
import { all, drop, get, patch, put, setPrefs, useAll, useOne, usePrefs } from '../lib/store';
import type { Turn } from '../lib/types';
import { Icon } from './icons';
import { Button, IconButton, Menu, Sheet, cx, say, useTheme } from './kit';
import { Recall } from './Recall';
import { closeFig, openFig, useFigOpen, type FigAsk } from './figstate';

const CLAIMS = { evidence: 'In the text', interpretation: 'A reading', speculation: 'A guess' } as const;
type Claim = keyof typeof CLAIMS; type Busy = { q: string; text: string; stage: string; sources: Source[] };
const plainText = (t: string) => t.replace(/⟦\d+⟧/g, '').replace(/\[(evidence|interpretation|speculation)\]\s*/gi, (_, k: string) => `(${CLAIMS[k.toLowerCase() as Claim]}) `).replace(/\*+/g, '');

/** The bookworm. It says nothing until it is asked, and shows what each answer stands on. */
export default function Fig() {
  const a = useFigOpen(), status = useStatus(); if (!a) return null;
  return <Panel key={(a.book ?? '') + (a.poem ?? '') + (a.passage ?? '').slice(0, 60)} a={a} awake={status.fig === 'ready'} waking={status.fig === 'checking'} />;
}

function Panel({ a, awake, waking }: { a: FigAsk; awake: boolean; waking: boolean }) {
  const theme = useTheme(), prefs = usePrefs(), status = useStatus(), book = useOne('books', a.book), poem = useOne('poems', a.poem), chats = useAll('chats');
  const chat = useMemo(() => [...chats].filter((c) => c.book === a.book && c.poem === a.poem).sort((x, y) => y.up - x.up)[0], [chats, a.book, a.poem]), [since] = useState(() => (a.passage ? chat?.turns.length ?? 0 : 0)), [older, setOlder] = useState(false);
  const [q, setQ] = useState(a.ask ?? ''), [busy, setBusy] = useState<Busy | null>(null), [err, setErr] = useState(''), [more, setMore] = useState(false), [found, setFound] = useState<{ q: string; list: Source[]; looked: number } | null>(null), [recall, setRecall] = useState(false), stop = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const about = book ? { title: book.title, author: book.author || undefined, year: book.year, where: a.where } : poem ? { title: poem.title, author: poem.poet, year: poem.year } : a.where ? { title: a.where } : undefined, passage = a.passage?.trim().slice(0, 5000) || (poem ? poem.lines.join('\n').slice(0, 5000) : undefined), topic = !!(passage || book), turns = chat?.turns ?? [], shown = older ? turns : turns.slice(since);
  const ways = WAYS.filter((w) => topic && (w.key !== 'summary' || (!!book && !poem && !a.passage && book.format !== 'bookmark'))).sort((x, y) => (a.passage ? 0 : Number(y.key === 'summary') - Number(x.key === 'summary')));

  async function gather(way: Way, question: string, signal: AbortSignal, on: (s: string) => void): Promise<Source[]> {
    const say = (what: string) => on(`Looking in ${what}`);
    if (book && !a.passage && (way === 'summary' || (!question && way !== 'connect'))) { const s = await soFar(book); return way === 'summary' ? s : s.slice(-4).map((x, i) => ({ ...x, n: i + 1 })); }
    const wide = way === 'connect' || !a.book, r = await searchShelf(question || (passage ? '' : [book?.title, ...(book?.subjects ?? [])].join(' ')), { book: wide ? undefined : a.book, passage, pos: a.pos, where: a.where, on: say, signal, most: way === 'map' ? 5 : 7 });
    if (way === 'connect') { const first = passage ? r.sources[0] : undefined, l = r.sources.filter((s) => s !== first && (s.book ? s.book !== a.book : s.poem !== a.poem)); return [...(first ? [first] : []), ...l].slice(0, 7).map((s, i) => ({ ...s, n: i + 1 })); }
    const last = [...turns].reverse().find((t) => t.sources?.length)?.sources; return r.sources.length ? r.sources : (last ?? []);
  }
  async function ask(way: Way, question = '') {
    if (busy) return; const ac = new AbortController(); stop.current = ac; const words = question || WAYS.find((w) => w.key === way)!.t; setErr(''); setFound(null); setMore(false); setQ(''); let b: Busy = { q: words, text: '', stage: 'Looking through your books', sources: [] }; const show = (p: Partial<Busy>) => { b = { ...b, ...p }; setBusy(b); }; show({});
    const history = shown.slice(-6).map((t) => ({ who: t.who, text: plainText(t.text).slice(0, 3500) })), drawn: { map: ArgumentMap | null } = { map: null };
    try {
      const sources = await gather(way, question, ac.signal, (stage) => show({ stage })); if (ac.signal.aborted) return; show({ sources, stage: 'Thinking' });
      const r: FigRequest = { way, tone: prefs.fig.tone, question, passage, about, history, sources: sources.map((s) => ({ title: s.label, text: s.text.slice(0, 3200) })) };
      const how = await talk(r, { text: (v) => show({ text: b.text + v }), cite: (n) => { if (n > 0 && n <= sources.length && !b.text.endsWith(`⟦${n}⟧`)) show({ text: b.text.replace(/\s+$/, '') + `⟦${n}⟧` }); }, map: (m) => { drawn.map = readMap(m); } }, ac.signal), map = drawn.map;
      if (how === 'declined') { setErr('Fig would rather not answer that one. Try asking it another way.'); setQ(question); return; } if (way === 'map' && !map) throw new Error('The map came back in pieces. Ask once more.'); if (way !== 'map' && !b.text.trim()) throw new Error('Fig had nothing to say. Ask once more.');
      const now = Date.now(), mine: Turn = { who: 'me', text: words, at: now, passage: a.passage?.slice(0, 600) }, its: Turn = { who: 'fig', text: map ? inWords(map) : b.text.trim(), at: now, sources: sources.map((s) => ({ ...s, text: s.text.slice(0, 1400) })), ...(map && { map }), ...(how === 'cut' && { cut: true }) };
      if (chat && get('chats', chat.id)) patch('chats', chat.id, { turns: [...get('chats', chat.id)!.turns, mine, its].slice(-60) }); else put('chats', { book: a.book, poem: a.poem, turns: [mine, its] }); note('question', a.book);
    } catch (e) { if (ac.signal.aborted) return; setErr((e as Error).message || 'Fig lost the thread. Ask once more.'); setQ(question); }
    finally { if (stop.current === ac) stop.current = null; setBusy(null); }
  }
  async function find() {
    const question = q.trim(); if (!question && !passage) return; const ac = new AbortController(); stop.current = ac; setErr(''); setBusy({ q: question, text: '', stage: 'Looking through your books', sources: [] });
    try { const r = await searchShelf(question || passage!, { book: a.book && question ? a.book : undefined, on: (s) => setBusy({ q: question, text: '', stage: `Looking in ${s}`, sources: [] }), signal: ac.signal, most: 9 }); if (!ac.signal.aborted) setFound({ q: question || passage!, list: r.sources, looked: r.looked }); } catch (e) { if (!ac.signal.aborted) setErr((e as Error).message); } finally { setBusy(null); }
  }
  useEffect(() => { if (a.go && awake && a.ask) void ask('free', a.ask); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [awake]);
  const asked = shown.length; useEffect(() => { if (busy || asked) end.current?.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [!!busy, asked]);
  const submit = () => { if (awake) { if (q.trim()) void ask('free', q.trim()); } else void find(); };
  const handOver = async () => { const s = found?.list ?? (passage ? (await searchShelf('', { book: a.book, passage, pos: a.pos, where: a.where })).sources : []); const r: FigRequest = { way: 'free', tone: prefs.fig.tone, question: q.trim() || found?.q || 'Explain this to me.', passage, about, history: [], sources: s.map((x) => ({ title: x.label, text: x.text })) }; say((await copyText([compose(r), ...s.map((x) => `(${x.n}) ${x.label}\n${x.text}`)].join('\n\n'))) ? 'Copied with its passages. Paste it wherever you like to ask.' : 'Copying was not allowed here.'); };
  const last = lastRead(all('books')), menu = [
    { t: prefs.fig.tone === 'simple' ? 'Speak like a seminar' : 'Speak simply', icon: 'thought' as const, go: () => { setPrefs((p) => ({ fig: { ...p.fig, tone: p.fig.tone === 'simple' ? 'academic' : 'simple' } })); say(prefs.fig.tone === 'simple' ? 'Fig will speak like a seminar tutor.' : 'Fig will keep it simple.'); } },
    { t: 'Practise remembering', icon: 'acorn' as const, go: () => setRecall(true) },
    book ? { t: 'Copy the citation', icon: 'quote' as const, go: () => { const gone = missing(book); void copyText(cite(book).replace(/\*/g, '')).then((ok) => { if (ok) note('cite', book.id); say(ok ? `Citation copied.${gone.length ? ` No ${gone.join(' or ')} is known for it.` : ''}` : 'Copying was not allowed here.'); }); } } : null,
    turns.length ? { t: 'Forget this conversation', icon: 'trash' as const, danger: true, go: () => { const c = chat!; drop('chats', c.id); say('Forgotten.', { act: { t: 'Undo', go: () => put('chats', c) } }); } } : null,
  ];
  if (recall) return <Recall book={all('quotes').some((x) => x.book === a.book) ? a.book : undefined} onClose={() => setRecall(false)} />;
  return <Sheet title="Fig" side="right" onClose={closeFig} foot={<form className="fig-ask" onSubmit={(e) => { e.preventDefault(); submit(); }}>
    <textarea rows={1} aria-label={awake ? 'Your question for Fig' : 'What to look for in your books'} placeholder={a.passage ? 'Ask about these words' : book ? `Ask about ${book.title}` : poem ? 'Ask about this poem' : 'Ask your whole library'} value={q} onChange={(e) => { setQ(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(150, e.target.scrollHeight) + 'px'; }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
    {busy ? <Button icon="stop" onClick={() => { stop.current?.abort(); setBusy(null); }}>Stop</Button> : <Button look="solid" onClick={submit} disabled={awake ? !q.trim() : !q.trim() && !passage}>{awake ? 'Ask' : 'Find'}</Button>}
  </form>}>
    <div className="fig-top"><span className="fig-worm" aria-hidden dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 144 128">${figWorm(theme.art, !awake)}</svg>` }} />
      <p className="hand">{awake ? (a.passage ? 'I have read these words. What would help?' : topic ? 'What shall we look at?' : 'Ask me about anything on your shelves.') : waking ? 'Waking Fig…' : 'Fig is asleep here, but your books can still answer.'}</p><Menu label="More" items={menu} /></div>
    {a.passage && <Clamp text={a.passage} from={[book?.title, a.where].filter(Boolean).join(', ')} />}
    {!awake && !waking && <p className="fig-why">{status.note === 'sign-in' ? <>Sign in to wake Fig up. <button type="button" className="link" onClick={() => { closeFig(); go({ room: 'settings', id: 'account' }); }}>Open your account</button></> : status.fig === 'setup' ? 'Fig needs a key on the server before it can answer. The setup notes say how. Until then, type a question and it will find the places in your books that speak about it.' : isPreview ? 'This open copy of Marginalia has no server, so nobody can write you an answer. Type a question and it will find the places in your own books, notes and quotations that speak about it.' : 'The server could not be reached. Type a question to look through your own books instead.'}</p>}
    {awake && since > 0 && !older && <button type="button" className="hand link fig-older" onClick={() => setOlder(true)}>Show what you asked before</button>}
    {awake && shown.map((t, i) => <div key={t.at + t.who} ref={!busy && i === shown.length - 2 ? end : undefined}>{t.who === 'me' ? <Mine t={t} passage={a.passage} /> : <Its t={t} chat={chat!.id} at={since && !older ? since + i : i} />}</div>)}
    {busy && <div ref={end}>{busy.q && <Mine t={{ who: 'me', text: busy.q, at: 0 }} />}{busy.text ? <div className="fig-a" aria-busy><Words text={busy.text} live /></div> : <p className="hand fig-stage" role="status">{busy.stage}…</p>}</div>}
    {err && <p className="notice fig-err" role="alert">{err}</p>}
    {found && !busy && <Found f={found} again={() => void handOver()} />}
    {awake && !busy && topic && <div className="fig-ways">{(more ? ways : ways.slice(0, 3)).map((w) => <button key={w.key} type="button" onClick={() => void ask(w.key, q.trim())}>{w.t}</button>)}{!more && ways.length > 3 && <button type="button" className="fig-more" aria-expanded={false} onClick={() => setMore(true)}>More ways</button>}</div>}
    {!busy && !topic && !shown.length && !found && last && <div className="fig-ways"><button type="button" onClick={() => openFig({ book: last.id })}>Talk about {last.title}</button><button type="button" onClick={() => setRecall(true)}>Practise remembering</button></div>}
    {!awake && !waking && !busy && !found && topic && <div className="fig-ways"><button type="button" onClick={() => void handOver()}>Copy the question with its passage</button><button type="button" onClick={() => setRecall(true)}>Practise remembering</button>{q.trim() && <button type="button" onClick={() => { put('parked', { text: q.trim(), book: a.book, where: a.where }); note('thought', a.book); setQ(''); say('Parked. It will still be here later.'); }}>Park the question</button>}</div>}
  </Sheet>;
}
const inWords = (m: ArgumentMap) => [`Main claim: ${m.claim}`, ...m.points.map((p) => `${{ reason: 'Reason', evidence: 'Evidence', objection: 'Objection', reply: 'Reply' }[p.kind]}: ${p.text}`)].join('\n');

function Clamp({ text, from }: { text: string; from?: string }) {
  const [open, setOpen] = useState(false), long = text.length > 190; return <figure className="fig-passage"><blockquote className={cx(!open && long && 'line-clamp-3')}>{text}</blockquote><figcaption>{from}{long && <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Show all of it'}</button>}</figcaption></figure>;
}
const Mine = ({ t, passage }: { t: Turn; passage?: string }) => <div className="fig-q"><p>{t.text}</p>{t.passage && t.passage !== passage?.slice(0, 600) && <small>About “{t.passage.slice(0, 70).trim()}…”</small>}</div>;

function Its({ t, chat, at }: { t: Turn; chat: string; at: number }) {
  const [open, setOpen] = useState(0), [all, setAll] = useState(false), used = [...new Set([...t.text.matchAll(/⟦(\d+)⟧/g)].map((m) => +m[1]).concat(t.map?.points.map((p) => p.source).filter(Boolean) ?? []))], src = (t.sources ?? []).filter((s) => used.includes(s.n)), rest = (t.sources ?? []).length - src.length;
  const keep = () => { const c = get('chats', chat), before = c?.turns[at - 1]?.text ?? 'Fig'; put('pages', { book: c?.book, title: before.slice(0, 80), section: 'Fig', paper: 'ruled', body: plainText(t.text) + (src.length ? '\n\n' + src.map((s) => `(${s.n}) ${s.label}`).join('\n') : ''), strokes: [], order: Date.now() }); note('note', c?.book); say('Saved in your notebook.'); };
  const plant = () => { const c = get('chats', chat); if (t.board && get('boards', t.board)) { closeFig(); go({ room: 'ideas', id: t.board }); return; } const b = plantMap(t.map!, t.sources ?? [], c?.book); if (c) patch('chats', chat, { turns: c.turns.map((x, i) => (i === at ? { ...x, board: b.id } : x)) }); closeFig(); go({ room: 'ideas', id: b.id }); };
  return <div className="fig-a">
    {t.map ? <MapList m={t.map} onSource={(n) => setOpen(open === n ? 0 : n)} /> : <Words text={t.text} onSource={(n) => setOpen(open === n ? 0 : n)} open={open} />}
    {t.cut && <p className="text-soft">Fig ran out of room here. Ask it to go on.</p>}
    {open > 0 && <Where s={t.sources?.find((s) => s.n === open)} onClose={() => setOpen(0)} />}
    <div className="fig-acts">{t.map && <Button small look="solid" icon="ideas" onClick={plant}>{t.board && get('boards', t.board) ? 'Open the board' : 'Plant it in the idea garden'}</Button>}<IconButton icon="copy" label="Copy" size={19} onClick={() => void copyText(plainText(t.text)).then((ok) => say(ok ? 'Copied.' : 'Copying was not allowed here.'))} /><IconButton icon="note" label="Save in the notebook" size={19} onClick={keep} />
      {src.length ? <button type="button" className="hand link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Hide the places' : src.length === 1 ? 'The place it stands on' : `The ${src.length} places it stands on`}</button> : <span className="hand text-soft">{t.map ? '' : 'Not taken from your own books.'}</span>}</div>
    {all && <ol className="fig-from">{src.map((s) => <li key={s.n}><Where s={s} /></li>)}{rest > 0 && <li className="text-soft">Fig was also shown {rest === 1 ? 'one other passage' : `${rest} other passages`} and did not lean on {rest === 1 ? 'it' : 'them'}.</li>}</ol>}
  </div>;
}
const placeOf = (s: Omit<Source, 'n'>) => () => { closeFig(); if (s.poem) go({ room: 'poetry', id: s.poem }); else if (s.quote && !s.book) go({ room: 'collected', id: s.quote }); else if (s.book) go({ room: 'read', id: s.book, sub: s.pos ? ('page' in s.pos ? `p${s.pos.page}` : `p${s.pos.ch}x${s.pos.b}x${s.pos.o}`) : undefined }); };
const reachable = (s: Omit<Source, 'n'>) => !!((s.book && get('books', s.book)) || (s.poem && get('poems', s.poem)) || (s.quote && get('quotes', s.quote)));
function Where({ s, onClose }: { s?: Omit<Source, 'n'> & { n: number }; onClose?: () => void }) {
  if (!s) return null; return <figure className="fig-where"><figcaption><span className="cite-n on">{s.n}</span> {s.label}</figcaption><blockquote className="line-clamp-6">{s.text}</blockquote><div className="flex gap-2">{reachable(s) && <Button small icon="read" onClick={placeOf(s)}>Go to this place</Button>}{onClose && <Button small onClick={onClose}>Close</Button>}</div></figure>;
}
function MapList({ m, onSource }: { m: ArgumentMap; onSource: (n: number) => void }) {
  const under = (n: number): ReactNode => { const l = m.points.map((p, i) => ({ p, i: i + 1 })).filter((x) => x.p.under === n); return l.length ? <ul>{l.map(({ p, i }) => <li key={i} className={'arg-' + p.kind}><span className="claim">{{ reason: 'Because', evidence: 'In the text', objection: 'But', reply: 'Then again' }[p.kind]}</span> {p.text}{p.source > 0 && <button type="button" className="cite-n" aria-label={`Source ${p.source}`} onClick={() => onSource(p.source)}>{p.source}</button>}{under(i)}</li>)}</ul> : null; };
  return <div className="fig-map"><p><b>{m.claim}</b></p>{under(0)}</div>;
}

/** Plain words with a little emphasis. Whatever comes back is only ever shown as text. */
function Words({ text, live, onSource, open }: { text: string; live?: boolean; onSource?: (n: number) => void; open?: number }) {
  const t = (live ? text.replace(/\[[a-z]*$/i, '') : text).replace(/(⟦\d+⟧)(?:\s*\1)+/g, '$1'), paras = t.split(/\n\s*\n|\n(?=\**\[(?:evidence|interpretation|speculation)\])/i).map((s) => s.trim()).filter(Boolean);
  return <>{paras.map((p, i) => {
    const m = /^\**\[(evidence|interpretation|speculation)\]\**:?\s*/i.exec(p), kind = m?.[1].toLowerCase() as Claim | undefined, body = (m ? p.slice(m[0].length) : p).replace(/^#+\s*/, ''), lines = body.split('\n').map((l) => l.trim()).filter(Boolean), tag = kind && <span className={'claim claim-' + kind}>{CLAIMS[kind]}</span>, item = (l: string) => /^(?:[-•*]|\d+[.)])\s+/.exec(l), first = lines.findIndex(item);
    if (first < 0) return <p key={i}>{tag} {lines.map((l, j) => <span key={j}>{j > 0 && <br />}{inline(l, onSource, open)}</span>)}</p>;
    const num = /^\d/.test(lines[first]), List = num ? 'ol' : 'ul'; return <div key={i} className="fig-list">{(first > 0 || tag) && <p>{tag} {lines.slice(0, first).map((l, j) => <span key={j}>{inline(l, onSource, open)} </span>)}</p>}<List>{lines.slice(first).map((l, j) => <li key={j}>{inline(l.replace(item(l)?.[0] ?? '', ''), onSource, open)}</li>)}</List></div>;
  })}</>;
}
function inline(s: string, onSource?: (n: number) => void, open?: number): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|⟦\d+⟧)/).map((x, i) => { const n = /^⟦(\d+)⟧$/.exec(x); if (n) return <button key={i} type="button" className={cx('cite-n', open === +n[1] && 'on')} disabled={!onSource} aria-label={`Source ${n[1]}`} onClick={() => onSource?.(+n[1])}>{n[1]}</button>; if (/^\*\*[^*]+\*\*$/.test(x)) return <b key={i}>{x.slice(2, -2)}</b>; if (/^\*[^*]+\*$/.test(x)) return <em key={i}>{x.slice(1, -1)}</em>; return x; });
}
/** What was found on your own shelves, for when there is nobody to put it into words. */
function Found({ f, again }: { f: { q: string; list: Source[]; looked: number }; again: () => void }) {
  if (!f.list.length) return <div className="fig-none"><p><b>Nothing on your shelves speaks about that yet.</b></p><p className="text-soft">Try one strong word, the way the book itself would say it.</p></div>;
  return <div className="fig-found"><p className="hand" role="status">{f.list.length === 1 ? 'One place speaks' : `${f.list.length} places speak`} about this</p><ul>{f.list.map((s) => <li key={s.n}><button type="button" onClick={placeOf(s)}><b>{s.label}</b><span className="line-clamp-4">{lit(s.text, f.q)}</span></button></li>)}</ul><Button small icon="copy" onClick={again}>Copy the question with these passages</Button></div>;
}
function lit(text: string, q: string): ReactNode { const ws = keyWords(q); if (!ws.length) return text; const re = new RegExp(`((?<![\\p{L}\\p{M}])(?:${ws.join('|')})[\\p{L}\\p{M}]*)`, 'giu'), i = text.search(re), from = i > 90 ? text.indexOf(' ', i - 70) + 1 : 0; return <>{from > 0 && '…'}{text.slice(from, from + 420).split(re).map((x, j) => (j % 2 ? <mark key={j}>{x}</mark> : x))}</>; }
