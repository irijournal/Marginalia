import { get } from '../../lib/store';
import { rng } from '../../art/pen';
import type { Theme } from '../../lib/themes';
import type { Board, BoardNode } from '../../lib/types';
import { drawStroke } from '../../ink/strokes';
import { tallOf } from '../../lib/garden';
import { ground, head, string, type Sizes } from './arrange';

/** The whole board as one picture, whatever part of it is on the screen. */
export async function boardPng(b: Board, sizes: Sizes, t: Theme): Promise<Blob> {
  const g = ground(b, sizes); if (!g) throw new Error('There is nothing on this board to save yet.'); const PAD = 46, W = g.x1 - g.x0 + PAD * 2, H = g.y1 - g.y0 + PAD * 2, K = Math.min(2, Math.sqrt(1.3e7 / (W * H))), c = document.createElement('canvas'); c.width = Math.round(W * K); c.height = Math.round(H * K);
  const x = c.getContext('2d')!, css = getComputedStyle(document.documentElement), hand = `${css.getPropertyValue('--hand') || 'cursive'}, "Kalam", cursive`, body = `${css.getPropertyValue('--body') || 'serif'}, serif`, display = `${css.getPropertyValue('--display') || 'serif'}, "Yatra One", serif`, ui = t.ui; x.scale(K, K); x.fillStyle = ui.paper; x.fillRect(0, 0, W, H); x.translate(PAD - g.x0, PAD - g.y0); x.lineJoin = x.lineCap = 'round';
  const size = (n: BoardNode) => sizes.get(n.id) ?? { w: n.w, h: tallOf(n) }, by = new Map(b.nodes.map((n) => [n.id, n])), line = (p: string, w = 2, s = ui.ink) => { x.strokeStyle = s; x.lineWidth = w; x.stroke(new Path2D(p)); };
  const wrap = (s: string, w: number) => s.split('\n').flatMap((p) => { const out: string[] = []; let l = ''; for (const q of p.split(' ')) { const m = l ? l + ' ' + q : q; if (l && x.measureText(m).width > w) { out.push(l); l = q; } else l = m; } out.push(l); return out; });
  for (const e of b.edges) { const A = by.get(e.a), B = by.get(e.b); if (!A || !B) continue; const s = string(A, B, e.id, size), col = e.kind === 'supports' ? ui.good : e.kind === 'opposes' ? ui.accent : ui.ink; x.setLineDash(e.kind === 'opposes' ? [9, 6] : []); line(s.path, 2, col); x.setLineDash([]); if (e.kind && e.kind !== 'link') line(head(s), 2, col); const w = e.label || (e.kind === 'supports' || e.kind === 'opposes' ? e.kind : ''); if (w) { x.font = `17px ${hand}`; const tw = x.measureText(w).width; x.fillStyle = ui.paper; x.fillRect(s.tx - tw / 2 - 5, s.ty - 12, tw + 10, 24); x.fillStyle = col; x.textAlign = 'center'; x.fillText(w, s.tx, s.ty + 6); x.textAlign = 'left'; } }
  const pic = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  for (const n of b.nodes) {
    const s = size(n), r = rng(n.id), q = n.ref?.type === 'quote' ? get('quotes', n.ref.id) : undefined, book = n.ref?.type === 'book' ? get('books', n.ref.id) : undefined; x.save(); x.translate(n.x, n.y); x.rotate(((n.r ?? 0) * Math.PI) / 180); const X = -s.w / 2, Y = -s.h / 2;
    if (n.kind !== 'title') { const j = () => r.range(-1.6, 1.6), p = `M${X + j()} ${Y + j()}L${X + s.w + j()} ${Y + j()}L${X + s.w + j()} ${Y + s.h + j()}L${X + j()} ${Y + s.h + j()}Z`; x.fillStyle = n.color || (n.kind === 'sticky' ? '#F8D66B' : ui.lift); x.fill(new Path2D(p)); if (n.kind !== 'sticky') line(p, 1.7); }
    let y = Y + 14; const dark = n.color || n.kind === 'sticky' ? '#1b1f3a' : ui.ink; if (n.image) { const i = await pic(n.image); if (i) { const h = n.h ?? s.h - 20; x.drawImage(i, X + 8, Y + 8, s.w - 16, h - 8); y = Y + h + 8; } }
    const label = n.kind === 'claim' ? 'Claim' : n.kind === 'evidence' ? 'Evidence' : n.kind === 'objection' ? 'Objection' : n.kind === 'event' ? n.date ?? '' : ''; if (label) { x.font = `18px ${n.kind === 'event' ? display : hand}`; x.fillStyle = n.kind === 'event' ? ui.accent : ui.soft; x.fillText(label, X + 14, y + 14); y += 24; }
    const font = n.kind === 'title' ? [27, 32, display] : n.kind === 'sticky' || n.kind === 'question' ? [19, 24, hand] : [17, 24, body]; x.font = `${font[0]}px ${font[2]}`; x.fillStyle = dark; const text = book ? book.title : n.image && q ? '' : n.text; if (n.kind === 'title') x.textAlign = 'center'; for (const l of text ? wrap(text, s.w - 26) : []) { x.fillText(l, n.kind === 'title' ? 0 : X + 14, y + (font[0] as number)); y += font[1] as number; } x.textAlign = 'left';
    const from = q ? [q.author, q.title].filter(Boolean).join(', ') : book ? book.author : ''; if (from) { x.font = `15px ${body}`; x.fillStyle = ui.soft; for (const l of wrap(from, s.w - 26)) { x.fillText(l, X + 14, y + 18); y += 19; } } x.restore();
  }
  for (const s of b.strokes) drawStroke(x, s, ui.paper); return new Promise((ok, no) => c.toBlob((z) => (z ? ok(z) : no(new Error('This board is too large to save as one picture.'))), 'image/png'));
}
