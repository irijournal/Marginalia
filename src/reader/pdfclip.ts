'use client';
import { loadFile } from '../lib/books';
import { saveFile } from '../lib/platform';
import type { Book, Mark } from '../lib/types';
import { boxOf, drawStroke, inside, type V } from '../ink/strokes';
import { drawRange, isUnder } from '../ink/marks';
import { board, cutOut, paintNotes, pngOf, tidy, type Look } from './clip';
import { markColor, type Picked } from './desk';
import { placePdf, type PGeo } from './PdfReader';
import { clean, rectsOf, type Pages } from './pages';

/** Pieces and pages taken out of a PDF are shown as they were printed, on white, with your marks over them. */
type Scene = { book: Book; pages: Pages; geo: PGeo; look: Look; marks: Mark[] };
type Flat = Pick<PGeo, 'cols' | 'shown' | 'sizes' | 'k' | 'px' | 'py' | 'xs' | 'colW' | 'ml' | 'mr' | 'font' | 'paperW' | 'paperH'>;
const WHITE = '#ffffff', PLAIN: Look = { paper: WHITE, ink: '#1B1B22', soft: '#5E5C66', rule: '#D9D6DE', dark: false };

function marks(g: CanvasRenderingContext2D, under: boolean, list: Mark[], geo: Flat) {
  const { items, ranges } = placePdf(list, geo);
  for (const { m, ls } of ranges) if (isUnder(m.style) === under) drawRange(g, m.style ?? 'highlight', ls, markColor(m), m.id, geo.k, WHITE, false);
  for (const it of items) { g.save(); g.translate(it.x, it.y); g.scale(it.k, it.k); for (const s of it.strokes) if ((s.tool === 'highlighter') === under) drawStroke(g, s, WHITE); g.restore(); }
}
/** Highlighter darkens the page it lies on, so words stay as black as they were. */
const beneath = (g: CanvasRenderingContext2D, f: () => void) => { g.save(); g.globalCompositeOperation = 'multiply'; f(); g.restore(); };

export async function clipPdf(s: Scene, loop: V[], folio: (n: number) => string): Promise<Picked | null> {
  const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]), x = Math.min(...xs) - 1, y = Math.min(...ys) - 1, w = Math.max(...xs) - x + 1, h = Math.max(...ys) - y + 1; if (w < 12 || h < 12) return null;
  const { geo, pages } = s, K = Math.min(3, 1600 / Math.max(w, h)), parts: { c: HTMLCanvasElement; i: number }[] = [];
  for (let i = 0; i < geo.shown.length; i++) {
    const px = geo.px[i], py = geo.py[i], pw = geo.sizes[i].w * geo.k, ph = geo.sizes[i].h * geo.k; if (px > x + w || px + pw < x || py > y + h || py + ph < y) continue;
    const c = document.createElement('canvas'); c.width = Math.round(w * K); c.height = Math.round(h * K); const p = await pages.page(geo.shown[i]);
    await p.render({ canvas: c, viewport: p.getViewport({ scale: geo.k * K, offsetX: (px - x) * K, offsetY: (py - y) * K }), background: WHITE }).promise; parts.push({ c, i });
  }
  const cut = cutOut(loop, (g) => {
    g.fillStyle = WHITE; g.fillRect(x, y, w, h); for (const { c, i } of parts) { g.save(); g.beginPath(); g.rect(geo.px[i], geo.py[i], geo.sizes[i].w * geo.k, geo.sizes[i].h * geo.k); g.clip(); g.drawImage(c, x, y, w, h); g.restore(); }
    beneath(g, () => marks(g, true, s.marks, geo)); marks(g, false, s.marks, geo); paintNotes(g, placePdf(s.marks, geo).notes, placePdf(s.marks, geo).items, geo, PLAIN);
  }); if (!cut) return null;
  /* The words inside the cut, page by page. Words that do not follow one another are kept apart. */
  const said: string[] = []; let first: { n: number; a: number } | null = null; for (let i = 0; i < geo.shown.length; i++) {
    const t = await pages.text(geo.shown[i]), runs: [number, number][] = []; for (const m of t.s.matchAll(/\S+/g)) { const a = m.index!, z = a + m[0].length, r = rectsOf(t, a, z)[0]; if (!r || !inside(loop, geo.px[i] + (r.x + r.w / 2) * geo.k, geo.py[i] + (r.y + r.h / 2) * geo.k)) continue; const l = runs[runs.length - 1]; if (l && !t.s.slice(l[1], a).trim()) l[1] = z; else runs.push([a, z]); if (!first) first = { n: geo.shown[i], a }; }
    if (runs.length) said.push(runs.map(([a, z]) => clean(t.s.slice(a, z))).join(' … '));
  }
  const n = first?.n ?? geo.shown[geo.cols === 2 ? (x + w / 2 > geo.px[1] ? 1 : 0) : Math.max(0, geo.shown.findIndex((_, i) => y + h / 2 < geo.py[i] + geo.sizes[i].h * geo.k))]; return { text: said.join('\n'), a: { page: n }, box: { x: cut.x, y: cut.y, w: cut.w, h: cut.h }, where: `page ${folio(n)}`, folio: folio(n), clip: { src: cut.src, w: cut.w, h: cut.h } };
}

/** One page lying flat, with only as much paper beside it as its notes need. */
async function flat(pages: Pages, n: number, list: Mark[]): Promise<Flat> {
  const { w, h } = await pages.size(n); let l = 0, r = 0; for (const m of list) { if (m.strokes?.length) { const b = boxOf(m.strokes); l = Math.max(l, 10 - b.x0); r = Math.max(r, b.x1 - w + 10); } if (!m.spot && (m.kind === 'note' || (m.kind === 'range' && m.note))) r = Math.max(r, 172); }
  return { cols: 1, shown: [n], sizes: [{ w, h }], k: 1, px: [l], py: [0], xs: [l], colW: w, ml: l, mr: r, font: 11.5, paperW: l + w + r, paperH: h };
}
const LOCKED = 'The maker of this PDF does not allow its pages to be copied, so they stay in here. Your marks and quotations are safe.';
export async function exportPdf(how: 'png' | 'pdf' | 'all', s: Scene, tell: (t: string) => void) {
  const { pages } = s, on = (n: number) => s.marks.filter((m) => m.kind !== 'bookmark' && 'page' in m.a && m.a.page === n), may = await pages.doc.getPermissions().catch(() => null); if (may && !new Set(may).has(16)) throw new Error(LOCKED);
  const top = (g: CanvasRenderingContext2D, list: Mark[], f: Flat) => { marks(g, false, list, f); const p = placePdf(list, f); paintNotes(g, p.notes, p.items, f, PLAIN); };
  if (how === 'png') {
    const f = await Promise.all(s.geo.shown.map((n) => flat(pages, n, on(n)))), W = f.reduce((n, x) => n + x.paperW, 0), H = Math.max(...f.map((x) => x.paperH)), K = Math.min(3, Math.sqrt(14e6 / (W * H))), [c, g] = board(W, H, K); g.fillStyle = WHITE; g.fillRect(0, 0, W, H);
    for (const x of f) { const list = on(x.shown[0]), pic = await pages.draw(x.shown[0], K, false).done; g.drawImage(pic, x.px[0], 0, x.sizes[0].w, x.sizes[0].h); beneath(g, () => marks(g, true, list, x)); top(g, list, x); g.translate(x.paperW, 0); }
    if (!(await saveFile(tidy(`${s.book.title}, page ${s.geo.shown.join(' and ')}`) + '.png', await pngOf(c), 'image/png'))) throw new Error('This browser would not save the file.'); return;
  }
  const { PDFDocument, BlendMode, degrees } = await import('pdf-lib'), out = await PDFDocument.create(); out.setTitle(`${s.book.title}, annotated`); out.setAuthor(s.book.author || 'Unknown'); tell('Opening the original…');
  let src: Awaited<ReturnType<typeof PDFDocument.load>> | null = null; try { src = await PDFDocument.load(await loadFile(s.book), { updateMetadata: false }); } catch { /* an unusual file: its pages are drawn instead of copied */ }
  const list = how === 'all' ? Array.from({ length: pages.count }, (_, i) => i + 1) : [...new Set(s.marks.flatMap((m) => (m.kind !== 'bookmark' && 'page' in m.a ? [m.a.page] : [])))].filter((n) => n >= 1 && n <= pages.count).sort((a, b) => a - b); if (!list.length) throw new Error('There are no marked pages to gather yet.');
  for (const [i, n] of list.entries()) {
    if (i % 5 === 0 || on(n).length) { tell(`Page ${i + 1} of ${list.length}…`); await new Promise((ok) => setTimeout(ok)); } const mine = on(n), f = await flat(pages, n, mine), { w, h } = f.sizes[0];
    if (src && !mine.length) { try { out.addPage((await out.copyPages(src, [n - 1]))[0]); continue; } catch { /* drawn below */ } }
    const page = out.addPage([f.paperW, f.paperH]); let done = false;
    if (src) try { const p = src.getPage(n - 1), turn = ((p.getRotation().angle % 360) + 360) % 360, [x0, y0, x1, y1] = (await pages.page(n)).view, em = await out.embedPage(p, { left: x0, bottom: y0, right: x1, top: y1 }), side = turn % 180 !== 0, [dx, dy] = turn === 90 ? [0, h] : turn === 180 ? [w, h] : turn === 270 ? [w, 0] : [0, 0]; page.drawPage(em, { x: f.px[0] + dx, y: dy, width: side ? h : w, height: side ? w : h, rotate: degrees(-turn) }); done = true; } catch { /* drawn below */ }
    if (!done) { const pic = await pages.draw(n, Math.min(2.4, Math.sqrt(9e6 / (w * h))), false).done, jpg = await out.embedJpg(await (await new Promise<Blob>((ok, no) => pic.toBlob((b) => (b ? ok(b) : no(new Error('A page was too large to save.'))), 'image/jpeg', 0.9))).arrayBuffer()); page.drawImage(jpg, { x: f.px[0], y: 0, width: w, height: h }); }
    const lay = async (draw: (g: CanvasRenderingContext2D) => void, under: boolean) => { const [c, g] = board(f.paperW, f.paperH, Math.min(2.6, Math.sqrt(6e6 / (f.paperW * f.paperH)))); draw(g); page.drawImage(await out.embedPng(await (await pngOf(c)).arrayBuffer()), { x: 0, y: 0, width: f.paperW, height: f.paperH, ...(under && { blendMode: BlendMode.Multiply }) }); c.width = c.height = 0; };
    if (mine.some((m) => (m.kind === 'range' && isUnder(m.style)) || m.strokes?.some((q) => q.tool === 'highlighter'))) await lay((g) => marks(g, true, mine, f), true);
    if (mine.some((m) => m.kind === 'note' || m.note || (m.kind === 'range' && !isUnder(m.style)) || m.strokes?.some((q) => q.tool !== 'highlighter'))) await lay((g) => top(g, mine, f), false);
  }
  tell('Saving…'); if (!(await saveFile(tidy(`${s.book.title}, ${how === 'all' ? 'with my marks' : 'my marked pages'}`) + '.pdf', new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' })))) throw new Error('This browser would not save the file.');
}
