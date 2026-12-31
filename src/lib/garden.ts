import { all, get, patch, put, uid } from './store';
import type { Board, BoardNode, Id, NodeKind, Quote } from './types';

/** Things on a board are placed by their middle, so lines between them never need measuring. */
export const boardsOf = (type: Board['type']) => all('boards').filter((b) => b.type === type).sort((a, b) => b.up - a.up);
export const WIDTH: Record<NodeKind, number> = { title: 300, card: 220, sticky: 180, quote: 250, question: 220, image: 220, book: 130, claim: 250, evidence: 230, objection: 230, event: 210 };
export const tallOf = (n: BoardNode) => n.h ?? (n.kind === 'book' ? 190 : n.kind === 'image' ? n.w * 0.8 : 44 + Math.ceil((n.text.length * 9.4) / Math.max(80, n.w - 30)) * 25);
/** A clear patch of ground, as near as possible to where you are looking. */
export function clearing(nodes: BoardNode[], w: number, h: number, near: [number, number] = [0, 0]): [number, number] {
  const hit = (x: number, y: number) => nodes.some((n) => Math.abs(n.x - x) < (n.w + w) / 2 + 22 && Math.abs(n.y - y) < (tallOf(n) + h) / 2 + 22);
  for (let r = 0; r < 60; r++) { const steps = Math.max(1, r * 6); for (let i = 0; i < steps; i++) { const a = (i / steps) * Math.PI * 2 + 0.6, x = Math.round(near[0] + Math.cos(a) * r * 58), y = Math.round(near[1] + Math.sin(a) * r * 46); if (!hit(x, y)) return [x, y]; } } return near;
}
export const quoteNode = (q: Quote): Omit<BoardNode, 'x' | 'y'> => ({ id: 'q' + q.id, kind: q.image ? 'image' : 'quote', w: q.image ? 230 : 250, text: q.text || q.title, image: q.image, ...(q.image && { h: Math.round((230 * (q.ih ?? 160)) / (q.iw ?? 230)) }), ref: { type: 'quote', id: q.id } });
/** Puts something on a board: the one asked for, the one used last, or a new one for loose thoughts. */
export function plant(n: Omit<BoardNode, 'id' | 'x' | 'y'> & { id?: Id }, o: { board?: Id; book?: Id; quote?: Id } = {}): Board {
  const b = get('boards', o.board) ?? boardsOf('garden')[0], node = { ...n, id: n.id ?? uid() }, add = (l: Id[], x?: Id) => (x && !l.includes(x) ? [...l, x] : l);
  if (!b) return put('boards', { title: 'Loose thoughts', type: 'garden', layout: 'free', paper: 'dotted', nodes: [{ ...node, x: 0, y: 0 }], edges: [], strokes: [], books: add([], o.book), quotes: add([], o.quote) });
  const rest = b.nodes.filter((x) => x.id !== node.id), last = rest[rest.length - 1], [x, y] = clearing(rest, node.w, tallOf({ ...node, x: 0, y: 0 }), last ? [last.x, last.y] : [0, 0]);
  return patch('boards', b.id, { nodes: [...rest, { ...node, x, y }], books: add(b.books, o.book), quotes: add(b.quotes, o.quote) })!;
}
