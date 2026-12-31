'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE, type ReactNode } from 'react';
import { drop, get, getMeta, patch, put, setMeta, uid, useAll, useOne, usePrefs } from '../../lib/store';
import { go, holdBack, leave } from '../../lib/router';
import { clearing, quoteNode, tallOf } from '../../lib/garden';
import { note } from '../../lib/life';
import { saveFile } from '../../lib/platform';
import type { Board, BoardEdge, BoardNode, Id, Layout, NodeKind, Paper, Quote, Stroke } from '../../lib/types';
import { InkLayer, type Edit, type Two } from '../../ink/InkLayer';
import { Tray } from '../../ink/Tray';
import { useHistory } from '../../ink/history';
import { shift } from '../../ink/strokes';
import { Front } from '../../ui/BookArt';
import { openFig } from '../../ui/figstate';
import { Icon, type IconName } from '../../ui/icons';
import { Button, Chips, Choice, Empty, Field, IconButton, Input, Menu, Sheet, TextArea, Toggle, cx, say, useKeys, useMedia, useSize, useTheme } from '../../ui/kit';
import { LAYOUTS, arrange, dated, fresh, ground, head, string, type Size, type Sizes } from './arrange';
import { Diagram } from './Diagram';

type View = { x: number; y: number; k: number };
const MIN = 0.14, MAX = 2.6, NOBODY: Id[] = [];
export const KINDS: { v: NodeKind; t: string; icon: IconName }[] = [
  { v: 'card', t: 'Card', icon: 'card' }, { v: 'sticky', t: 'Sticky note', icon: 'note' }, { v: 'question', t: 'Question', icon: 'question' }, { v: 'title', t: 'Heading', icon: 'type' }, { v: 'quote', t: 'Quotation', icon: 'quote' }, { v: 'book', t: 'Book or poem', icon: 'read' }, { v: 'image', t: 'Picture', icon: 'upload' },
  { v: 'claim', t: 'Claim', icon: 'pin' }, { v: 'evidence', t: 'Evidence', icon: 'check' }, { v: 'objection', t: 'Objection', icon: 'strike' }, { v: 'event', t: 'Dated event', icon: 'timeline' },
];
const WRITTEN: NodeKind[] = ['card', 'sticky', 'question', 'title', 'claim', 'evidence', 'objection', 'event'];
const FIRST: Partial<Record<Layout, NodeKind[]>> = { argument: ['claim', 'evidence', 'objection'], timeline: ['event'], scrapbook: ['image', 'sticky'], mind: ['card'] };
export const TINTS = ['', '#F8D66B', '#F6AFC0', '#B9DFAE', '#CBB6EC', '#A6D0F2', '#F3A58B'];
const TELL: Partial<Record<NodeKind, string>> = { claim: 'Claim', evidence: 'Evidence', objection: 'Objection' };
const RELATION: { v: NonNullable<BoardEdge['kind']>; t: string }[] = [{ v: 'link', t: 'Goes with' }, { v: 'supports', t: 'Supports' }, { v: 'opposes', t: 'Opposes' }, { v: 'leads', t: 'Leads to' }];
type Open = { s: 'add' } | { s: 'write'; kind: NodeKind; node?: Id; at?: [number, number] } | { s: 'pick'; what: 'quote' | 'book' } | { s: 'edge'; id: Id } | { s: 'arrange' } | { s: 'about' } | null;

export function BoardRoom({ id }: { id: Id }) {
  const b = useOne('boards', id); if (!b) return <div className="board-room"><Empty motif="sprig" title="This board is not here" act={<Button look="solid" onClick={() => go('ideas', true)}>Back to the garden</Button>}>It was removed, or it was made on another device.</Empty></div>; return <OpenBoard key={id} b={b} />;
}

function OpenBoard({ b }: { b: Board }) {
  const theme = useTheme(), phone = useMedia('(max-width: 759px)'), ink = usePrefs().ink, [stage, size] = useSize<HTMLDivElement>(), hist = useHistory('boards'), world = useRef<HTMLDivElement>(null), inkBox = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null), [draw, setDraw] = useState(b.type === 'sketch' && !b.nodes.length), [sel, setSel] = useState<Id[]>(NOBODY), [join, setJoin] = useState<Id | null>(null), [open, setOpen] = useState<Open>(null), [drag, setDrag] = useState<{ ids: Id[]; dx: number; dy: number } | null>(null), [sizes, setSizes] = useState<Sizes>(new Map()), [settling, setSettling] = useState(false);
  const change = useCallback((f: (b: Board) => Partial<Board>, joined = false) => hist.run([b.id], () => { patch('boards', b.id, f); }, joined), [hist, b.id]), W = size.w, H = size.h, one = sel.length === 1 ? b.nodes.find((n) => n.id === sel[0]) : undefined;
  const live = useRef<View>({ x: 0, y: 0, k: 1 }), R = useRef({ view, W, H, b, sel, sizes, draw, join }); R.current = { view, W, H, b, sel, sizes, draw, join };

  /* ----- looking around ----- */
  const show = useCallback((v: View) => { live.current = v; const s = stage.current, c = R.current.view ?? v; if (world.current) world.current.style.transform = `translate(${-v.x * v.k}px, ${-v.y * v.k}px) scale(${v.k})`; if (inkBox.current) inkBox.current.style.transform = `translate(${(c.x - v.x) * v.k}px, ${(c.y - v.y) * v.k}px) scale(${v.k / c.k})`; if (s) { s.style.setProperty('--gx', `${s.clientWidth / 2 - v.x * v.k}px`); s.style.setProperty('--gy', `${s.clientHeight / 2 - v.y * v.k}px`); s.style.setProperty('--gk', String(v.k < 0.45 ? v.k * 4 : v.k)); } }, [stage]);
  const settle = useCallback(() => setView({ ...live.current }), []), keepView = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLayoutEffect(() => { if (view) show(view); }, [view, show, W, H]);
  useEffect(() => { if (!view) return; clearTimeout(keepView.current); keepView.current = setTimeout(() => setMeta('view:' + b.id, view), 500); return () => clearTimeout(keepView.current); }, [view, b.id]);
  const fitted = useCallback((bd: Pick<Board, 'nodes' | 'strokes'>, least = MIN, s?: Sizes): View => { const { W, H } = R.current, g = ground(bd, s ?? R.current.sizes); if (!g || !W) return { x: 0, y: 0, k: 1 }; const k = Math.max(least, Math.min(1.12, (W - 48) / (g.x1 - g.x0 + 1), (H - 178) / (g.y1 - g.y0 + 1))); return { x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2 + 6 / k, k }; }, []);
  useEffect(() => { if (!W || view) return; let off = false; void getMeta<View>('view:' + b.id).then((v) => { if (!off) setView(v ?? fitted(b, phone ? 0.5 : 0.4)); }); return () => { off = true; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [W > 0]);
  const toWorld = (cx: number, cy: number): [number, number] => { const r = stage.current!.getBoundingClientRect(), v = live.current; return [(cx - r.left - r.width / 2) / v.k + v.x, (cy - r.top - r.height / 2) / v.k + v.y]; };
  const zoom = useCallback((k: number, cx?: number, cy?: number) => { const r = stage.current!.getBoundingClientRect(), v = live.current, q = Math.max(MIN, Math.min(MAX, k)), mx = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, my = (cy ?? r.top + r.height / 2) - r.top - r.height / 2; show({ k: q, x: v.x + mx / v.k - mx / q, y: v.y + my / v.k - my / q }); }, [show, stage]);

  /* ----- how large everything came out ----- */
  useLayoutEffect(() => { const w = world.current; if (!w) return; const next: Sizes = new Map(); let diff = false; w.querySelectorAll<HTMLElement>('[data-node]').forEach((e) => { const s = { w: e.offsetWidth, h: e.offsetHeight }, was = sizes.get(e.dataset.node!); next.set(e.dataset.node!, s); if (!was || was.w !== s.w || was.h !== s.h) diff = true; }); if (diff || next.size !== sizes.size) setSizes(next); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [b.nodes, view === null, theme]);
  const sizeOf = useCallback((n: BoardNode): Size => sizes.get(n.id) ?? { w: n.w, h: tallOf(n) }, [sizes]);

  /* ----- changing things ----- */
  const setNodes = (f: (n: BoardNode[]) => BoardNode[]) => change((x) => ({ nodes: f(x.nodes) }));
  const place = (n: Omit<BoardNode, 'id' | 'x' | 'y'> & { id?: Id }, o: { at?: [number, number]; to?: Id; kind?: BoardEdge['kind'] } = {}): BoardNode => {
    const { b, sizes } = R.current, id = n.id && !b.nodes.some((x) => x.id === n.id) ? n.id : uid(), to = o.to ? b.nodes.find((x) => x.id === o.to) : undefined, tall = tallOf({ ...n, id, x: 0, y: 0 }), known = b.nodes.map((x) => ({ ...x, h: sizes.get(x.id)?.h ?? x.h })), side = to ? (b.nodes[0] && to.x < b.nodes[0].x - 10 ? -1 : 1) : 1;
    const near: [number, number] = o.at ?? (to ? (b.layout === 'argument' ? [to.x, to.y + tallOf(to) / 2 + tall / 2 + 80] : [to.x + side * (to.w / 2 + n.w / 2 + 64), to.y]) : [live.current.x, live.current.y]), [x, y] = o.at ? o.at : clearing(known, n.w, tall, near), node: BoardNode = { ...n, id, x: Math.round(x), y: Math.round(y) };
    change((q) => ({ nodes: [...q.nodes, node], edges: to ? [...q.edges, { id: uid(), a: b.layout === 'argument' ? id : to.id, b: b.layout === 'argument' ? to.id : id, kind: o.kind ?? 'link' }] : q.edges, books: node.ref?.type === 'book' && !q.books.includes(node.ref.id) ? [...q.books, node.ref.id] : q.books, quotes: node.ref?.type === 'quote' && !q.quotes.includes(node.ref.id) ? [...q.quotes, node.ref.id] : q.quotes }));
    if (to) note('link', to.ref?.type === 'book' ? to.ref.id : undefined); const v = live.current, sx = (x - v.x) * v.k, sy = (y - v.y) * v.k; if (Math.abs(sx) > W / 2 - 60 || Math.abs(sy) > H / 2 - 120) setView({ ...v, x: v.x + sx / v.k / 1.6, y: v.y + sy / v.k / 1.6 }); return node;
  };
  const connect = (a: Id, z: Id) => { const same = b.edges.find((e) => (e.a === a && e.b === z) || (e.a === z && e.b === a)); if (same) { setOpen({ s: 'edge', id: same.id }); return; } const A = b.nodes.find((n) => n.id === a), kind: BoardEdge['kind'] = A?.kind === 'evidence' ? 'supports' : A?.kind === 'objection' ? 'opposes' : 'link', id = uid(); change((q) => ({ edges: [...q.edges, { id, a, b: z, kind }] })); note('link'); say('Joined.', { act: { t: 'Say how', go: () => setOpen({ s: 'edge', id }) } }); };
  const remove = (ids: Id[]) => { if (!ids.length) return; change((q) => ({ nodes: q.nodes.filter((n) => !ids.includes(n.id)), edges: q.edges.filter((e) => !ids.includes(e.a) && !ids.includes(e.b)) })); setSel(NOBODY); say(ids.length > 1 ? 'Cards removed.' : 'Card removed.', { act: { t: 'Undo', go: hist.undo } }); };
  const tidy = (layout: Layout) => { const at = arrange(layout, b.nodes, b.edges, sizes), nodes = b.nodes.map((n) => { const p = at.get(n.id); return p ? { ...n, x: Math.round(p.x), y: Math.round(p.y), r: p.r } : layout === 'free' ? n : { ...n, r: undefined }; }); setSettling(true); setTimeout(() => setSettling(false), 420); change(() => ({ layout, nodes })); if (layout !== 'free') setView(fitted({ nodes, strokes: b.strokes }, phone ? 0.42 : 0.3)); setOpen(null); };

  /* ----- fingers and mouse ----- */
  const g = useRef<{ id: number; x: number; y: number; t: number; node?: Id; edge?: Id; moved: boolean; view: View; kind: string } | null>(null), fingers = useRef(new Map<number, [number, number]>()), pinch = useRef<{ d: number; x: number; y: number; view: View } | null>(null), lastTap = useRef({ t: 0, x: 0, y: 0 }), raf = useRef(0);
  const down = (e: PE) => {
    if ((e.target as Element).closest('.board-ui') || (e.pointerType === 'mouse' && e.button > 1) || draw) return; if (e.pointerType === 'pen' && !(e.target as Element).closest('[data-node]')) { setDraw(true); setSel(NOBODY); return; }
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]); stage.current!.setPointerCapture(e.pointerId);
    if (fingers.current.size === 2) { const [a, z] = [...fingers.current.values()]; pinch.current = { d: Math.hypot(a[0] - z[0], a[1] - z[1]) || 1, x: (a[0] + z[0]) / 2, y: (a[1] + z[1]) / 2, view: { ...live.current } }; g.current = null; setDrag(null); return; }
    const t = e.target as Element; g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, node: t.closest<HTMLElement>('[data-node]')?.dataset.node, edge: t.closest<SVGElement>('[data-edge]')?.dataset.edge, moved: false, view: { ...live.current }, kind: e.pointerType };
  };
  const around = (v: View, px: number, py: number, dx: number, dy: number, scale: number) => { const r = stage.current!.getBoundingClientRect(), mx = px - r.left - r.width / 2, my = py - r.top - r.height / 2, k = Math.max(MIN, Math.min(MAX, v.k * scale)); show({ k, x: v.x + mx / v.k - (mx + dx) / k, y: v.y + my / v.k - (my + dy) / k }); };
  const move = (e: PE) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, [e.clientX, e.clientY]); const p = pinch.current;
    if (p && fingers.current.size >= 2) { const [a, z] = [...fingers.current.values()]; around(p.view, p.x, p.y, (a[0] + z[0]) / 2 - p.x, (a[1] + z[1]) / 2 - p.y, Math.hypot(a[0] - z[0], a[1] - z[1]) / p.d); return; }
    const s = g.current; if (!s || s.id !== e.pointerId) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (!s.moved && Math.hypot(dx, dy) < (s.kind === 'mouse' ? 4 : 8)) return; s.moved = true;
    if (s.node && !join) { const ids = sel.includes(s.node) ? sel : [s.node], k = live.current.k; if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; if (g.current === s) setDrag({ ids, dx: dx / k, dy: dy / k }); }); (s as { at?: number[] }).at = [dx / k, dy / k]; return; }
    show({ k: s.view.k, x: s.view.x - dx / s.view.k, y: s.view.y - dy / s.view.k });
  };
  const up = (e: PE) => {
    fingers.current.delete(e.pointerId); if (pinch.current) { if (fingers.current.size < 2) { pinch.current = null; settle(); } return; } const s = g.current; g.current = null; if (!s || s.id !== e.pointerId) return;
    if (s.moved) { const at = (s as { at?: number[] }).at; if (s.node && at) { const ids = sel.includes(s.node) ? sel : [s.node]; cancelAnimationFrame(raf.current); raf.current = 0; setNodes((l) => { const held = l.filter((n) => ids.includes(n.id)), rest = l.filter((n) => !ids.includes(n.id)); return [...rest, ...held.map((n) => ({ ...n, x: Math.round(n.x + at[0]), y: Math.round(n.y + at[1]) }))]; }); setDrag(null); } else settle(); return; }
    if (join) { if (s.node && s.node !== join) connect(join, s.node); setJoin(null); return; }
    if (s.node) { if (e.shiftKey) setSel(sel.includes(s.node) ? sel.filter((x) => x !== s.node) : [...sel, s.node]); else if (sel.length === 1 && sel[0] === s.node) edit(s.node); else setSel([s.node]); return; }
    if (s.edge) { setSel(NOBODY); setOpen({ s: 'edge', id: s.edge }); return; }
    const l = lastTap.current; if (e.timeStamp - l.t < 340 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 26) { lastTap.current = { t: 0, x: 0, y: 0 }; setOpen({ s: 'write', kind: FIRST[b.layout]?.[0] ?? 'card', at: toWorld(e.clientX, e.clientY) }); return; } lastTap.current = { t: e.timeStamp, x: e.clientX, y: e.clientY }; if (sel.length) setSel(NOBODY);
  };
  const lost = (e: PE) => { fingers.current.delete(e.pointerId); g.current = null; pinch.current = null; setDrag(null); settle(); };
  useEffect(() => { const el = stage.current; if (!el) return; let t: ReturnType<typeof setTimeout>; const on = (e: WheelEvent) => { if ((e.target as Element).closest('.board-ui, .sheet')) return; e.preventDefault(); const u = e.deltaMode === 1 ? 18 : 1, v = live.current; if (e.ctrlKey || e.metaKey) zoom(v.k * Math.exp(-e.deltaY * u * 0.006), e.clientX, e.clientY); else show({ ...v, x: v.x + (e.shiftKey ? e.deltaY : e.deltaX) * u / v.k, y: v.y + (e.shiftKey ? 0 : e.deltaY) * u / v.k }); clearTimeout(t); t = setTimeout(settle, 130); }; el.addEventListener('wheel', on, { passive: false }); return () => { clearTimeout(t); el.removeEventListener('wheel', on); }; }, [stage, zoom, show, settle]);
  const twoBase = useRef<View>({ x: 0, y: 0, k: 1 }), two = (t: Two) => { if (t.phase === 'start') twoBase.current = { ...live.current }; else if (t.phase === 'move') around(twoBase.current, t.x, t.y, t.dx, t.dy, t.scale); else settle(); };
  useEffect(() => holdBack(() => { const { draw, join, sel, b } = R.current; if (join) { setJoin(null); return true; } if (sel.length) { setSel(NOBODY); return true; } if (draw && !(b.type === 'sketch' && !b.nodes.length)) { setDraw(false); return true; } return false; }), []);

  const edit = (id: Id) => { const n = b.nodes.find((x) => x.id === id); if (n) setOpen({ s: 'write', kind: n.kind, node: id }); };
  const follow = (n: BoardNode) => { const r = n.ref; if (!r) return; if (r.type === 'quote') go({ room: 'collected', id: r.id }); else if (r.type === 'book') go({ room: 'library', id: r.id }); else if (r.type === 'poem') go({ room: 'poetry', id: r.id }); else go({ room: 'ideas', id: r.id }); };
  const nudge = (dx: number, dy: number) => (e: KeyboardEvent) => { if (!sel.length) { const v = live.current; setView({ ...v, x: v.x + (dx * 6) / v.k, y: v.y + (dy * 6) / v.k }); return; } e.preventDefault(); change((q) => ({ nodes: q.nodes.map((n) => (sel.includes(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)) }), true); };
  useKeys({ n: (e) => { e.preventDefault(); setOpen({ s: 'add' }); }, d: () => setDraw((x) => !x), c: () => one && setJoin(one.id), Enter: (e) => { if (one && !(e.target as Element).closest('button')) { e.preventDefault(); edit(one.id); } }, Delete: () => remove(sel), Backspace: () => remove(sel), Escape: () => { setJoin(null); setSel(NOBODY); setDraw(false); }, 'mod+z': (e) => { e.preventDefault(); hist.undo(); }, 'mod+shift+z': (e) => { e.preventDefault(); hist.redo(); }, 'mod+y': (e) => { e.preventDefault(); hist.redo(); }, '0': () => setView(fitted(b)), '+': () => { zoom(live.current.k * 1.25); settle(); }, '=': () => { zoom(live.current.k * 1.25); settle(); }, '-': () => { zoom(live.current.k / 1.25); settle(); }, ArrowLeft: nudge(-12, 0), ArrowRight: nudge(12, 0), ArrowUp: nudge(0, -12), ArrowDown: nudge(0, 12) }, !open);

  /* ----- drawing ----- */
  const items = useMemo(() => (view && (b.strokes.length || draw) ? [{ id: b.id, strokes: b.strokes, x: W / 2 - view.x * view.k, y: H / 2 - view.y * view.k, k: view.k }] : []), [b.id, b.strokes, draw, view, W, H]);
  const onStroke = (s: Stroke) => { const v = R.current.view!, w = shift(s, -(W / 2 - v.x * v.k), -(H / 2 - v.y * v.k), 1 / v.k); change((q) => ({ strokes: [...q.strokes, w] })); if (b.strokes.length % 12 === 0) note('sketch'); }, onEdit = (e: Edit) => { const s = e.get(b.id); if (s) change(() => ({ strokes: s })); };
  const save = async () => { const { boardPng } = await import('./picture'); try { const ok = await saveFile((b.title || 'Board').replace(/[^\p{L}\p{N} ,’'-]/gu, '').slice(0, 80) + '.png', await boardPng(b, sizes, theme), 'image/png'); say(ok ? 'Picture saved.' : 'This browser would not save the file.', ok ? {} : { kind: 'warn' }); } catch (e) { say((e as Error).message, { kind: 'warn' }); } };
  const nodes = useMemo(() => new Map(b.nodes.map((n) => [n.id, drag?.ids.includes(n.id) ? { ...n, x: n.x + drag.dx, y: n.y + drag.dy } : n])), [b.nodes, drag]), bare = !b.nodes.length && !b.strokes.length && !draw;
  const foot = (icon: IconName, t: string, f: () => void, o: { main?: boolean; off?: boolean } = {}) => <button type="button" className={o.main ? 'main' : undefined} disabled={o.off} onClick={f}><Icon name={icon} size={22} />{t}</button>;

  return <div className={cx('board-room', phone ? 'is-phone' : 'is-desk', draw && 'is-writing', theme.dark && 'is-dark')}>
    <header className="poem-bar board-ui"><IconButton icon="back" label="Back" onClick={() => leave('ideas')} /><input className="board-name" aria-label="Name of this board" placeholder="Name this board" value={b.title} onChange={(e) => patch('boards', b.id, { title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <IconButton icon="undo" label="Undo" disabled={!hist.canUndo} onClick={hist.undo} /><IconButton icon="shrink" label="See everything" onClick={() => setView(fitted(b))} />
      <Menu label="More" items={[{ t: 'Do it again', icon: 'redo', go: hist.redo }, { t: 'Name, paper and question', icon: 'edit', go: () => setOpen({ s: 'about' }) }, { t: 'Save as a picture', icon: 'download', go: () => void save() }, { t: 'Make a copy', icon: 'copy', go: () => { const c = put('boards', { ...b, id: uid(), title: `${b.title || 'Board'}, a copy`, demo: undefined }); go({ room: 'ideas', id: c.id }, true); say('This is the copy.'); } }, { t: 'Ask Fig about this board', icon: 'question', go: () => openFig({ where: b.title, passage: b.nodes.map((n) => `${TELL[n.kind] ?? n.kind}: ${n.text}`).join('\n').slice(0, 6000), ask: b.type === 'project' ? 'What is missing from this argument?' : undefined }) }, { t: 'Remove this board', icon: 'trash', danger: true, go: () => { const old = { ...b }; leave('ideas'); drop('boards', b.id); say('Board removed.', { act: { t: 'Undo', go: () => put('boards', old) } }); } }]} /></header>
    <div ref={stage} className={cx('board-stage', 'on-' + b.paper, settling && 'settling', join && 'joining')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={lost}>
      <div ref={world} className="board-world">
        {view && <><Strings b={b} nodes={nodes} sizeOf={sizeOf} picked={open?.s === 'edge' ? open.id : undefined} />{b.nodes.map((n) => <Node key={n.id} n={n} x={nodes.get(n.id)!.x} y={nodes.get(n.id)!.y} on={sel.includes(n.id) || join === n.id} focus={() => { if (!g.current) setSel([n.id]); }} />)}</>}
      </div>
      {view && W > 0 && (items.length > 0 || draw) && <div ref={inkBox} className="board-ink"><InkLayer w={W} h={H} items={items} writing={draw} tool={ink.tool} paper={theme.ui.paper} dark={theme.dark} unit={1} pageKey={b.id} onStroke={onStroke} onEdit={onEdit} onTextAt={(x, y) => { const r = stage.current!.getBoundingClientRect(); setOpen({ s: 'write', kind: 'card', at: toWorld(r.left + x, r.top + y) }); }} onTwo={two} /></div>}
      {bare && <div className="board-hint"><Diagram v={b.layout} size={120} /><p>{b.type === 'sketch' ? 'Press “Draw” and begin anywhere.' : b.layout === 'argument' ? 'Begin with the claim you want to test.' : b.layout === 'timeline' ? 'Add something that happened, and when.' : 'Add a first thought. It does not have to be a good one.'}</p></div>}
    </div>
    {join && <p className="board-say board-ui" role="status">Tap what it belongs with. <button type="button" className="link" onClick={() => setJoin(null)}>Stop</button></p>}
    {draw ? <Tray clip={false} left={<IconButton icon="check" label="Finish drawing" side="top" className="tray-done" onClick={() => setDraw(false)} />} right={<><IconButton icon="undo" label="Undo" side="top" disabled={!hist.canUndo} onClick={hist.undo} /><IconButton icon="redo" label="Redo" side="top" disabled={!hist.canRedo} onClick={hist.redo} /></>} />
      : sel.length ? <div className="poem-foot board-ui" role="toolbar" aria-label="This card">{one && foot('edit', 'Edit', () => edit(one.id))}{one && foot('connect', 'Join', () => setJoin(one.id))}{one && foot('plus', 'Add to it', () => setOpen({ s: 'add' }), { main: true })}{one?.ref && foot('read', 'Open', () => follow(one))}{foot('trash', 'Remove', () => remove(sel))}</div>
        : <div className="poem-foot board-ui" role="toolbar" aria-label="Board">{foot('pencil', 'Draw', () => setDraw(true))}{foot('plus', 'Add', () => setOpen({ s: 'add' }), { main: true })}{foot('layers', 'Arrange', () => setOpen({ s: 'arrange' }), { off: b.nodes.length < 2 })}</div>}

    {open?.s === 'add' && <AddSheet layout={b.layout} to={one} onClose={() => setOpen(null)} choose={(k) => (k === 'quote' || k === 'book' ? setOpen({ s: 'pick', what: k }) : setOpen({ s: 'write', kind: k }))} picture={(src, w, h) => { place({ kind: 'image', w: 240, h: Math.round((240 * h) / w), text: '', image: src }, { to: one?.id }); setOpen(null); }} />}
    {open?.s === 'write' && <WriteSheet key={open.node ?? open.kind} kind={open.kind} node={open.node ? b.nodes.find((n) => n.id === open.node) : undefined} to={open.node || open.at ? undefined : one} layout={b.layout} onClose={() => setOpen(null)} add={(n, joined, rel, more) => { place(n, { at: open.at, to: joined ? one?.id : undefined, kind: rel }); if (!more) setOpen(null); }} save={(p) => { setNodes((l) => l.map((n) => (n.id === open.node ? { ...n, ...p } : n))); setOpen(null); }} />}
    {open?.s === 'pick' && <Picker what={open.what} have={b.nodes.flatMap((n) => (n.ref ? [n.ref.id] : []))} onClose={() => setOpen(null)} take={(n) => { place(n, { to: one?.id }); setOpen(null); }} />}
    {open?.s === 'edge' && <EdgeSheet key={open.id} e={b.edges.find((e) => e.id === open.id)} nodes={nodes} onClose={() => setOpen(null)} set={(p) => change((q) => ({ edges: q.edges.map((e) => (e.id === open.id ? { ...e, ...p } : e)) }), true)} remove={() => { change((q) => ({ edges: q.edges.filter((e) => e.id !== open.id) })); setOpen(null); }} />}
    {open?.s === 'arrange' && <Sheet title="Arrange the board" side={phone ? 'bottom' : 'centre'} onClose={() => setOpen(null)}><p className="mb-3 text-soft">Everything keeps its words and its lines. You can undo it.</p><div className="layouts">{LAYOUTS.filter((l) => l.v !== 'free').map((l) => <button key={l.v} type="button" aria-pressed={b.layout === l.v} onClick={() => tidy(l.v)}><Diagram v={l.v} size={74} /><b>{l.t}</b><small>{l.d}</small></button>)}</div></Sheet>}
    {open?.s === 'about' && <Sheet title="About this board" onClose={() => setOpen(null)} foot={<Button look="solid" onClick={() => setOpen(null)}>Done</Button>}><div className="grid gap-4"><Field label="Name"><Input value={b.title} onChange={(e) => patch('boards', b.id, { title: e.target.value })} /></Field><Field label="The question behind it"><TextArea grow value={b.question ?? ''} placeholder="What are you trying to find out?" onChange={(e) => patch('boards', b.id, { question: e.target.value || undefined })} /></Field><Field label="Paper"><Choice<Paper> label="Paper" small value={b.paper} onChange={(paper) => change(() => ({ paper }))} options={[{ v: 'blank', t: 'Plain' }, { v: 'dotted', t: 'Dotted' }, { v: 'graph', t: 'Squared' }, { v: 'ruled', t: 'Ruled' }]} /></Field></div></Sheet>}
  </div>;
}

/* ---------- lines ---------- */
const Strings = memo(function Strings({ b, nodes, sizeOf, picked }: { b: Board; nodes: Map<Id, BoardNode>; sizeOf: (n: BoardNode) => Size; picked?: Id }) {
  const road = b.layout === 'timeline' ? [...nodes.values()].filter((n) => dated(n.date) < Infinity).sort((a, z) => a.x - z.x) : [];
  return <><svg className="strings" aria-hidden>
    {road.length > 0 && <g className="road"><path d={`M${road[0].x - 130} 2Q${(road[0].x * 3 + road[road.length - 1].x) / 4} -5 ${(road[0].x + road[road.length - 1].x) / 2} 1T${road[road.length - 1].x + 130} 0`} />{road.map((n) => <path key={n.id} d={`M${n.x} ${n.y < 0 ? n.y + sizeOf(n).h / 2 : n.y - sizeOf(n).h / 2}L${n.x + 1} 0`} />)}{road.map((n) => <circle key={n.id} cx={n.x} cy={0} r={6} />)}</g>}
    {b.edges.map((e) => { const A = nodes.get(e.a), B = nodes.get(e.b); if (!A || !B) return null; const s = string(A, B, e.id, sizeOf); return <g key={e.id} data-edge={e.id} className={cx('string', 'is-' + (e.kind ?? 'link'), picked === e.id && 'on')}><path className="string-hit" d={s.path} /><path d={s.path} />{e.kind && e.kind !== 'link' && <path d={head(s)} />}</g>; })}
  </svg>{b.edges.map((e) => { const A = nodes.get(e.a), B = nodes.get(e.b), t = e.label || (e.kind === 'supports' ? 'supports' : e.kind === 'opposes' ? 'opposes' : ''); if (!A || !B || !t) return null; const s = string(A, B, e.id, sizeOf); return <span key={e.id} data-edge={e.id} className={cx('string-word', 'is-' + (e.kind ?? 'link'))} style={{ left: s.tx, top: s.ty }}>{t}</span>; })}</>;
});

/* ---------- one card ---------- */
const Node = memo(function Node({ n, x, y, on, focus }: { n: BoardNode; x: number; y: number; on: boolean; focus: () => void }) {
  const q = n.ref?.type === 'quote' ? get('quotes', n.ref.id) : undefined, book = n.ref?.type === 'book' ? get('books', n.ref.id) : undefined, poem = n.ref?.type === 'poem' ? get('poems', n.ref.id) : undefined;
  let body: ReactNode = <span className="node-text">{n.text}</span>;
  if (n.kind === 'image' && n.image) /* eslint-disable-next-line @next/next/no-img-element */ body = <><img src={n.image} alt={n.text || 'A picture on this board'} draggable={false} style={{ height: n.h }} />{n.text && !q && <span className="node-text">{n.text}</span>}{q && <small>{[q.author, q.title].filter(Boolean).join(', ')}</small>}</>;
  else if (n.kind === 'book') body = book ? <><Front b={book} /><span className="node-text">{book.title}</span></> : poem ? <span className="node-text">{poem.title}<small>{poem.poet}</small></span> : <span className="node-text">{n.text}</span>;
  else if (n.kind === 'quote') body = <><span className="node-text">{n.text}</span><small>{q ? [q.author, q.title].filter(Boolean).join(', ') : poem ? `${poem.poet}, ${poem.title}` : 'Source not recorded'}</small></>;
  else if (n.kind === 'event') body = <>{n.date && <b className="node-date">{n.date}</b>}<span className="node-text">{n.text}</span></>;
  else if (TELL[n.kind]) body = <><b className="node-tell">{TELL[n.kind]}</b><span className="node-text">{n.text}</span></>;
  return <div data-node={n.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${KINDS.find((k) => k.v === n.kind)?.t ?? 'Card'}: ${n.text || 'no words'}`} className={cx('node', 'node-' + n.kind, n.color && 'tinted', on && 'on')} style={{ left: x, top: y, width: n.w, '--c': n.color, '--r': `${n.r ?? (n.kind === 'sticky' ? ((n.id.charCodeAt(n.id.length - 1) % 5) - 2) * 0.9 : 0)}deg` } as CSSProperties} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) focus(); }}>{body}</div>;
});

/* ---------- sheets ---------- */
function AddSheet({ layout, to, onClose, choose, picture }: { layout: Layout; to?: BoardNode; onClose: () => void; choose: (k: NodeKind) => void; picture: (src: string, w: number, h: number) => void }) {
  const file = useRef<HTMLInputElement>(null), first = FIRST[layout] ?? [], list = [...KINDS].sort((a, b) => (first.includes(b.v) ? 1 : 0) - (first.includes(a.v) ? 1 : 0) || (first.includes(a.v) ? first.indexOf(a.v) - first.indexOf(b.v) : 0));
  const read = async (f?: File) => { if (!f) return; try { const im = await createImageBitmap(f), s = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); im.close(); picture(c.toDataURL(/png/.test(f.type) && f.size < 4e5 ? 'image/png' : 'image/jpeg', 0.84), c.width, c.height); } catch { say('That picture could not be opened. Try a JPG or PNG.', { kind: 'warn' }); } };
  return <Sheet title={to ? 'Add to this card' : 'Add to the board'} side="bottom" onClose={onClose}>{to && <p className="mb-3 text-soft">It will be joined to “{to.text.slice(0, 60) || 'this card'}”.</p>}<div className="kinds">{list.map((k) => <button key={k.v} type="button" onClick={() => (k.v === 'image' ? file.current?.click() : choose(k.v))}><Icon name={k.icon} size={24} />{k.t}</button>)}</div><input ref={file} type="file" accept="image/*" hidden onChange={(e) => void read(e.target.files?.[0])} /></Sheet>;
}
function WriteSheet({ kind: k0, node, to, layout, onClose, add, save }: { kind: NodeKind; node?: BoardNode; to?: BoardNode; layout: Layout; onClose: () => void; add: (n: Omit<BoardNode, 'id' | 'x' | 'y'>, joined: boolean, rel: BoardEdge['kind'], more: boolean) => void; save: (p: Partial<BoardNode>) => void }) {
  const [kind, setKind] = useState(k0), [text, setText] = useState(node?.text ?? ''), [date, setDate] = useState(node?.date ?? ''), [color, setColor] = useState(node?.color ?? ''), [w, setW] = useState(node?.w), [joined, setJoined] = useState(true), box = useRef<HTMLTextAreaElement>(null), picks = !node || WRITTEN.includes(node.kind), ok = !!text.trim() || node?.kind === 'image';
  const rel: BoardEdge['kind'] = kind === 'evidence' ? 'supports' : kind === 'objection' ? 'opposes' : 'link', send = (more: boolean) => { if (!ok) return; const p = { kind, text: text.trim(), color: color || undefined, date: date.trim() || undefined }; if (node) { save({ ...p, w: w ?? node.w }); return; } add({ ...p, w: fresh(kind, layout) }, !!to && joined, rel, more); if (more) { setText(''); setDate(''); box.current?.focus(); } };
  return <Sheet title={node ? 'Edit this card' : KINDS.find((k) => k.v === kind)?.t ?? 'Card'} side="bottom" onClose={onClose} foot={<>{!node && <Button disabled={!ok} onClick={() => send(true)}>Add another</Button>}<Button look="solid" disabled={!ok} onClick={() => send(false)}>{node ? 'Save' : 'Add it'}</Button></>}><div className="grid gap-4">
    <TextArea box={box} grow autoFocus aria-label="Words" placeholder={{ claim: 'What do you want to argue?', evidence: 'What supports it?', objection: 'What could someone say against it?', question: 'What do you want to know?', event: 'What happened?' }[kind as string] ?? 'Write it as it comes'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(false); } }} />
    {(kind === 'event' || layout === 'timeline') && <Field label="When"><Input value={date} placeholder="1851, or 14 November 1851" onChange={(e) => setDate(e.target.value)} /></Field>}
    {picks && <Field label="As"><Chips label="Kind of card" value={[kind]} onToggle={(v) => setKind(v as NodeKind)} items={KINDS.filter((k) => WRITTEN.includes(k.v)).map((k) => ({ v: k.v, t: k.t }))} /></Field>}
    <Field label="Colour"><div className="dabs" role="radiogroup" aria-label="Colour">{TINTS.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c ? 'Colour ' + (TINTS.indexOf(c)) : 'No colour'} style={{ '--c': c || 'var(--lift)' } as CSSProperties} onClick={() => setColor(c)} />)}</div></Field>
    {node && <Field label="Width"><Choice small label="Width" value={String(w ?? node.w)} onChange={(v) => setW(+v)} options={[...new Set([150, 220, 300, node.w])].sort((a, b) => a - b).map((v) => ({ v: String(v), t: v === node.w && ![150, 220, 300].includes(v) ? 'As it is' : { 150: 'Narrow', 220: 'Middle', 300: 'Wide' }[v] ?? String(v) }))} /></Field>}
    {to && <Toggle label={`Join it to “${to.text.slice(0, 40) || 'the chosen card'}”`} on={joined} onChange={setJoined} />}
  </div></Sheet>;
}
function EdgeSheet({ e, nodes, set, remove, onClose }: { e?: BoardEdge; nodes: Map<Id, BoardNode>; set: (p: Partial<BoardEdge>) => void; remove: () => void; onClose: () => void }) {
  if (!e) return null; const short = (id: Id) => { const t = nodes.get(id)?.text ?? ''; return t.length > 70 ? t.slice(0, 66) + '…' : t || 'a picture'; };
  return <Sheet title="How are they joined?" side="bottom" onClose={onClose} foot={<><Button icon="trash" onClick={remove}>Cut the line</Button><Button look="solid" onClick={onClose}>Done</Button></>}><div className="grid gap-4"><p>“{short(e.a)}” <b>{RELATION.find((r) => r.v === (e.kind ?? 'link'))!.t.toLowerCase()}</b> “{short(e.b)}”</p><Choice small label="Kind of link" value={e.kind ?? 'link'} onChange={(kind) => set({ kind })} options={RELATION} /><Field label="Words on the line"><Input value={e.label ?? ''} placeholder="because, unlike, before that" onChange={(x) => set({ label: x.target.value || undefined })} /></Field><button type="button" className="link justify-self-start" onClick={() => set({ a: e.b, b: e.a })}>Turn it the other way round</button></div></Sheet>;
}
export function Picker({ what, have = [], take, onClose }: { what: 'quote' | 'book'; have?: Id[]; take: (n: Omit<BoardNode, 'x' | 'y'>) => void; onClose: () => void }) {
  const quotes = useAll('quotes'), books = useAll('books'), poems = useAll('poems'), [q, setQ] = useState(''), w = q.trim().toLowerCase(), hit = (...s: (string | undefined)[]) => !w || s.join(' ').toLowerCase().includes(w), chosen = (id: Id) => have.includes(id);
  const row = (id: Id, t: ReactNode, d: string, f: () => void) => <li key={id}><button type="button" disabled={chosen(id)} onClick={f}><span>{t}</span><small>{chosen(id) ? 'Already here' : d}</small></button></li>;
  return <Sheet title={what === 'quote' ? 'Choose a quotation' : 'Choose a book or poem'} wide onClose={onClose}><Input type="search" aria-label="Search" placeholder={what === 'quote' ? 'Search your commonplace book' : 'Search your shelves and poems'} value={q} onChange={(e) => setQ(e.target.value)} />
    <ul className="picker">{what === 'quote' ? quotes.filter((x) => hit(x.text, x.author, x.title, ...x.tags)).sort((a, b) => b.at - a.at).slice(0, 60).map((x: Quote) => row(x.id, x.text.slice(0, 170) || 'A clipping', [x.author, x.title].filter(Boolean).join(', '), () => take(quoteNode(x))))
      : [...books.filter((x) => hit(x.title, x.author, ...x.tags)).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)).slice(0, 60).map((x) => row(x.id, x.title, x.author || 'Unknown author', () => take({ id: 'b' + x.id, kind: 'book', w: 128, text: x.title, ref: { type: 'book', id: x.id } }))), ...(w ? poems.filter((x) => hit(x.title, x.poet, x.lines[0])).slice(0, 30) : []).map((x) => row(x.id, x.title, `${x.poet}, a poem`, () => take({ id: 'p' + x.id, kind: 'quote', w: 230, text: x.lines.filter(Boolean).slice(0, 4).join('\n'), ref: { type: 'poem', id: x.id } })))]}</ul>
    {what === 'quote' && !quotes.length && <p className="mt-4 text-soft">Your commonplace book is empty. Keep some words while you read, then come back.</p>}{what === 'book' && !w && <p className="mt-3 text-soft">Type a poet’s name or a title to find poems as well.</p>}
  </Sheet>;
}
