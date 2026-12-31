'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { drop, get, patch, put, useAll, usePrefs } from '../lib/store';
import { saveFile } from '../lib/platform';
import { note } from '../lib/life';
import { cite, citeShort } from '../lib/cite';
import type { Book, NotePage, Paper, Stroke } from '../lib/types';
import { InkLayer, type Edit, type Two } from '../ink/InkLayer';
import { boxOf, drawStroke, shift } from '../ink/strokes';
import { Tray } from '../ink/Tray';
import { useHistory } from '../ink/history';
import { Icon } from '../ui/icons';
import { Button, Choice, IconButton, Menu, Sheet, cx, say, useKeys, useMedia, useSize, useTheme } from '../ui/kit';
import { InkThumb } from './Panels';
import { pngOf } from './clip';

/** Pages are always 420 units across, so ink lands in the same place on a phone and on a desk. */
const W = 420, H = 594, LINE = 26;
export const SECTIONS = ['Freewriting', 'Chapter notes', 'Arguments', 'Quotations', 'Questions', 'Sketches', 'Research connections', 'Reflections'];
const PAPERS: { v: Paper; t: string }[] = [{ v: 'ruled', t: 'Ruled' }, { v: 'blank', t: 'Blank' }, { v: 'dotted', t: 'Dotted' }, { v: 'graph', t: 'Graph' }, { v: 'cream', t: 'Cream' }];
const usual: Record<string, Paper> = { Sketches: 'blank', Arguments: 'graph', Reflections: 'cream' };
const HINT: Record<string, string> = { Freewriting: 'Write without stopping. Nobody marks this.', 'Chapter notes': 'What happened, and what stayed with you?', Arguments: 'What is being claimed? What holds it up?', Quotations: 'Lines worth having to hand.', Questions: 'What do you not know yet?', Sketches: '', 'Research connections': 'What else does this speak to?', Reflections: 'What has changed since you began?' };

export default function Notebook({ book, chapter, onClose }: { book: Book; chapter?: string; onClose: () => void }) {
  const every = useAll('pages'), all = useMemo(() => every.filter((p) => p.book === book.id).sort((a, b) => a.order - b.order), [every, book.id]), [section, setSection] = useState<string>(''), list = useMemo(() => all.filter((p) => !section || p.section === section), [all, section]);
  const [at, setAt] = useState<string | undefined>(() => [...all].sort((a, b) => b.up - a.up)[0]?.id), page = list.find((p) => p.id === at) ?? list[list.length - 1], i = page ? list.indexOf(page) : -1, [writing, setWriting] = useState(false), [index, setIndex] = useState(false), [quotes, setQuotes] = useState(false), wide = useMedia('(min-width: 1000px)'), hist = useHistory('pages');
  const add = (o: { section?: string; paper?: Paper; after?: NotePage } = {}) => { const s = o.section ?? (section || page?.section || 'Chapter notes'), after = o.after ?? all[all.length - 1], next = after && all[all.indexOf(after) + 1], order = after ? (next ? (after.order + next.order) / 2 : after.order + 1) : 0, made = put('pages', { book: book.id, title: s === 'Chapter notes' && chapter ? chapter : '', section: s, paper: o.paper ?? usual[s] ?? page?.paper ?? 'ruled', body: '', strokes: [], order }); setAt(made.id); if (section && s !== section) setSection(s); return made; };
  const move = (d: number) => { const n = list[i + d]; if (n) setAt(n.id); };
  useKeys({ Escape: () => (writing ? setWriting(false) : onClose()), PageDown: () => move(1), PageUp: () => move(-1), 'mod+z': (e) => { e.preventDefault(); hist.undo(); }, 'mod+shift+z': (e) => { e.preventDefault(); hist.redo(); } });
  const tear = (p: NotePage) => { drop('pages', p.id); say('Page torn out.', { act: { t: 'Undo', go: () => put('pages', p) } }); };
  return createPortal(<div className={cx('notebook', writing && 'is-writing', wide && 'wide')} role="dialog" aria-label={`Notebook for ${book.title}`} data-live>
    <header className="nb-head"><IconButton icon="back" label="Back to the book" onClick={onClose} /><button type="button" className="bar-title" onClick={() => setIndex(true)}><b>Notebook</b><span>{page ? `${section || page.section}, page ${i + 1} of ${list.length}` : book.title}</span></button>
      {page && <Menu label="This page" items={[...PAPERS.map((x) => ({ t: `${x.t} paper`, on: page.paper === x.v, go: () => patch('pages', page.id, { paper: x.v }) })), null, { t: 'Insert a page after this', icon: 'plus', go: () => add({ after: page, section: page.section }) }, { t: 'Bring in a kept quotation', icon: 'quote', go: () => setQuotes(true) }, { t: 'Save as a picture', icon: 'download', go: () => void savePage(page, book) }, { t: 'Tear this page out', icon: 'trash', danger: true, go: () => tear(page) }] as never} />}
    </header>
    <div className="nb-body">
      {wide && <aside className="nb-side"><Index all={all} section={section} setSection={setSection} at={page?.id} go={setAt} add={add} /></aside>}
      {page ? <Leaf key={page.id} page={page} writing={writing} hist={hist} /> : <div className="nb-none"><h2>Start this notebook anywhere</h2><p>Type, draw, or both on the same page. It belongs to {book.title} and saves itself.</p><div className="nb-starts">{SECTIONS.map((s) => <button key={s} type="button" onClick={() => add({ section: s })}><Icon name="plus" size={16} />{s}</button>)}</div></div>}
    </div>
    {page && !writing && <footer className="nb-foot"><IconButton icon="back" label="Previous page" disabled={i <= 0} onClick={() => move(-1)} /><IconButton icon="next" label="Next page" disabled={i >= list.length - 1} onClick={() => move(1)} /><Button icon="pencil" look="solid" onClick={() => setWriting(true)}>Write</Button><Button icon="plus" onClick={() => add({ after: page })}>New page</Button></footer>}
    {page && writing && <Tray clip={false} extra={['coloured', 'crayon', 'shape', 'lasso', 'hand']} left={<IconButton icon="check" label="Finish writing" side="top" className="tray-done" onClick={() => setWriting(false)} />} right={<><IconButton icon="undo" label="Undo" side="top" disabled={!hist.canUndo} onClick={hist.undo} /><IconButton icon="redo" label="Redo" side="top" disabled={!hist.canRedo} onClick={hist.redo} /></>} />}
    {index && <Sheet title="Pages" side="left" onClose={() => setIndex(false)}><Index all={all} section={section} setSection={setSection} at={page?.id} go={(id) => { setAt(id); setIndex(false); }} add={(o) => { setIndex(false); return add(o); }} /></Sheet>}
    {quotes && page && <Bring book={book} onClose={() => setQuotes(false)} onPick={(t) => { hist.run([page.id], () => patch('pages', page.id, (p) => ({ body: (p.body ? p.body.trimEnd() + '\n\n' : '') + t }))); setQuotes(false); }} />}
  </div>, document.body);
}
function Index({ all, section, setSection, at, go, add }: { all: NotePage[]; section: string; setSection: (s: string) => void; at?: string; go: (id: string) => void; add: (o: { section?: string }) => NotePage }) {
  const t = useTheme(), shown = SECTIONS.filter((s) => !section || s === section);
  return <><Choice small label="Section" value={section || 'all'} onChange={(v) => setSection(v === 'all' ? '' : v)} options={[{ v: 'all', t: 'All' }, ...SECTIONS.filter((s) => all.some((p) => p.section === s)).map((s) => ({ v: s, t: s }))]} />
    {shown.map((s) => { const ps = all.filter((p) => p.section === s); return <section key={s} className="mt-3"><h3 className="flex items-center justify-between">{s}<IconButton icon="plus" label={`New page in ${s}`} size={17} onClick={() => add({ section: s })} /></h3><ul className="toc">{ps.map((p) => <li key={p.id}><button type="button" aria-current={p.id === at || undefined} onClick={() => go(p.id)}><b className="hand block">{p.title || p.body.split('\n')[0]?.slice(0, 50) || 'Untitled page'}</b>{p.strokes.length > 0 && <InkThumb strokes={p.strokes} w={150} h={36} paper={t.ui.paper} />}</button></li>)}</ul></section>; })}</>;
}
function Bring({ book, onClose, onPick }: { book: Book; onClose: () => void; onPick: (t: string) => void }) {
  const q = useAll('quotes').filter((x) => x.book === book.id && x.text); return <Sheet title="Bring in a quotation" onClose={onClose}>{q.length ? <ul className="toc">{q.map((x) => <li key={x.id}><button type="button" onClick={() => onPick(`“${x.text}”\n${citeShort(x).replace(/\*/g, '')}`)}><q>{x.text}</q></button></li>)}</ul> : <p>You have not kept any quotations from {book.title} yet. Choose some words on a page and press Keep.</p>}</Sheet>;
}

export const paperStyle = (p: Paper, dark: boolean, lift: string): CSSProperties => ({ '--nb': dark ? lift : p === 'cream' ? '#FBF0D4' : '#FFFDF8', '--nbr': dark ? 'rgb(190 205 255 / .17)' : p === 'cream' ? 'rgb(150 110 60 / .22)' : 'rgb(70 110 190 / .26)' }) as CSSProperties;
function Leaf({ page, writing, hist }: { page: NotePage; writing: boolean; hist: ReturnType<typeof useHistory<'pages'>> }) {
  const t = useTheme(), tool = usePrefs().ink.tool, [box, size] = useSize<HTMLDivElement>(), k = Math.min(1.45, Math.max(0.5, (size.w - (size.w < 700 ? 0 : 40)) / W)), text = useRef<HTMLTextAreaElement>(null), [tall, setTall] = useState(0), at = useRef(0), ink = page.strokes.length ? boxOf(page.strokes).y1 : 0, h = Math.max(H, size.h / k - (size.w < 700 ? 0 : 30), tall + 96 + LINE * 3, ink + 110), dark = t.dark, style = paperStyle(page.paper, dark, t.ui.lift), body = useRef(page.body), typed = useRef(false);
  useLayoutEffect(() => { const e = text.current; if (!e || !size.w) return; e.style.height = '0'; const n = e.scrollHeight; e.style.height = Math.max(n, (h - 96) * k) + 'px'; setTall(n / k); }, [page.body, k, size.w, h]);
  useEffect(() => { const b = body.current; return () => { if (typed.current && get('pages', page.id)?.body !== b) note('note', page.book); }; }, [page.id, page.book]);
  const two = (e: Two) => { const b = box.current; if (!b) return; if (e.phase === 'start') at.current = b.scrollTop; else if (e.phase === 'move') b.scrollTop = at.current - e.dy; };
  const stroke = (s: Stroke) => { hist.run([page.id], () => patch('pages', page.id, (p) => ({ strokes: [...p.strokes, shift(s, 0, 0, 1 / k)] }))); }, edit = (e: Edit) => { const s = e.get(page.id); if (s) hist.run([page.id], () => patch('pages', page.id, { strokes: s })); };
  const items = useMemo(() => [{ id: page.id, strokes: page.strokes, x: 0, y: 0, k }], [page.id, page.strokes, k]);
  return <div ref={box} className="nb-scroll">{size.w > 0 && <div className={cx('leaf', 'leaf-' + page.paper)} style={{ ...style, '--u': k + 'px', width: W * k, height: h * k } as CSSProperties}>
    <InkLayer w={W * k} h={h * k} items={items} writing={writing} tool={tool} paper={dark ? t.ui.lift : page.paper === 'cream' ? '#FBF0D4' : '#FFFDF8'} dark={dark} unit={k} onStroke={stroke} onEdit={edit} onTwo={two}>
      <input className="leaf-title" aria-label="Page title" placeholder={page.section} value={page.title} onChange={(e) => patch('pages', page.id, { title: e.target.value })} />
      <textarea ref={text} className="leaf-body" aria-label={`${page.section}, page text`} placeholder={HINT[page.section] ?? ''} value={page.body} onChange={(e) => { typed.current = true; patch('pages', page.id, { body: e.target.value }); }} />
    </InkLayer></div>}</div>;
}

/** The page as a picture: paper, typing and ink. */
export async function savePage(p: NotePage, book?: Book) {
  const k = 2.2, h = Math.max(H, (p.strokes.length ? boxOf(p.strokes).y1 : 0) + 60), leaf = document.querySelector<HTMLElement>('.leaf'), tall = leaf ? leaf.offsetHeight / (leaf.offsetWidth / W) : h, c = document.createElement('canvas'); c.width = W * k; c.height = Math.max(h, tall) * k; const g = c.getContext('2d')!, HH = Math.max(h, tall), cream = p.paper === 'cream', hand = getComputedStyle(document.documentElement).getPropertyValue('--hand') || 'cursive'; g.scale(k, k); g.fillStyle = cream ? '#FBF0D4' : '#FFFDF8'; g.fillRect(0, 0, W, HH); g.strokeStyle = g.fillStyle = cream ? 'rgba(150,110,60,.24)' : 'rgba(70,110,190,.28)'; g.lineWidth = 0.7;
  if (p.paper === 'ruled') for (let y = 96; y < HH; y += LINE) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } if (p.paper === 'graph') { for (let x = 0; x < W; x += 21) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, HH); g.stroke(); } for (let y = 0; y < HH; y += 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } } if (p.paper === 'dotted') for (let x = 14; x < W; x += 21) for (let y = 14; y < HH; y += 21) { g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill(); }
  const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;width:${W - 70}px;font:17px/${LINE}px ${hand},"Kalam",cursive`; d.textContent = p.body || ' '; document.body.append(d); const n = d.firstChild as Text, o = d.getBoundingClientRect(), r = document.createRange(); g.fillStyle = '#1f2747'; g.font = `17px ${hand}, "Kalam", cursive`; const m = g.measureText('Hg');
  for (const x of n.data.matchAll(/\S+/g)) { r.setStart(n, x.index!); r.setEnd(n, x.index! + x[0].length); const q = r.getClientRects()[0]; if (q) g.fillText(x[0], 52 + q.left - o.left, 74 + q.top - o.top + (m.fontBoundingBoxAscent * q.height) / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)); } d.remove();
  g.font = `22px ${hand}, "Kalam", cursive`; g.fillText(p.title || p.section, 52, 50); p.strokes.filter((s) => s.tool === 'highlighter').forEach((s) => drawStroke(g, s, '#fffdf8')); p.strokes.filter((s) => s.tool !== 'highlighter').forEach((s) => drawStroke(g, s, '#fffdf8'));
  const ok = await saveFile(`${book ? book.title + ', ' : ''}${p.title || p.section}`.replace(/[^\p{L}\p{N} ,’'-]/gu, '').slice(0, 90) + '.png', await pngOf(c), 'image/png'); say(ok ? 'Page saved.' : 'This browser would not save the file.', ok ? {} : { kind: 'warn' });
}
void cite;
