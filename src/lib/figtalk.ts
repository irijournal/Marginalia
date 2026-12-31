'use client';
import { arrange } from '../rooms/board/arrange';
import { WIDTH, tallOf } from './garden';
import { note } from './life';
import { ApiError, borrow, isPreview } from './platform';
import { put, uid } from './store';
import { MAP_SHAPE, VOICE, compose, type ArgumentMap, type FigRequest } from './figvoice';
import type { Board, BoardEdge, BoardNode, Id } from './types';
import type { Source } from './shelfsearch';

export type Heard = { text: (v: string) => void; /** a source was leaned on, counted from 1, with the exact words */ cite: (n: number, words: string) => void; map: (m: unknown) => void };
/** Sends one question and reads the answer as it is written. The key to Fig's voice stays on the server. */
export async function talk(r: FigRequest, on: Heard, signal: AbortSignal): Promise<'done' | 'cut' | 'declined'> {
  if (isPreview) return talkHere(r, on, signal);
  const res = await fetch('/api/fig', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r), signal });
  if (!res.ok || !res.body) { const b = await res.json().catch(() => null) as { error?: string; code?: string } | null; throw new ApiError(b?.error ?? `The server answered ${res.status}.`, res.status, b?.code); }
  const read = res.body.getReader(), dec = new TextDecoder(); let buf = '', end: 'done' | 'cut' | 'declined' | undefined;
  for (;;) {
    const { done, value } = await read.read(); buf += dec.decode(value, { stream: !done }); const lines = buf.split('\n'); buf = done ? '' : lines.pop()!;
    for (const l of lines) { if (!l.trim()) continue; const e = JSON.parse(l) as { t: string; v?: string; n?: number; m?: unknown; stop?: 'done' | 'cut' | 'declined'; error?: string }; if (e.t === 'text') on.text(e.v ?? ''); else if (e.t === 'cite') on.cite(e.n ?? 0, e.v ?? ''); else if (e.t === 'map') on.map(e.m); else if (e.t === 'end') end = e.stop; else if (e.t === 'error') throw new ApiError(e.error ?? 'Fig lost the thread.', 502); }
    if (done) break;
  }
  if (!end) throw new ApiError('The connection broke before Fig had finished.', 0); return end;
}

const TROUBLE: Record<string, string> = {
  not_granted: 'Fig may only answer if you allow it. Reload the page to be asked again.', sampling_disabled: 'Claude is switched off for this account, so Fig cannot answer here.', session_expired: 'Your sign-in has run out. Sign in to Claude again, then ask once more.',
  rate_limited: 'That is as much as Fig may say for now. Try again in a little while.', prompt_too_large: 'That is more than Fig can read at once. Choose a shorter passage.', invalid_json: 'The map came back in pieces. Ask once more.', empty_completion: 'Fig had nothing to say. Try asking it another way.',
};
/** In the private copy on claude.ai there is no server: Fig speaks through the reader's own Claude, with their consent. */
async function talkHere(r: FigRequest, on: Heard, signal: AbortSignal): Promise<'done' | 'cut' | 'declined'> {
  const sample = await borrow('sample'); if (!sample) throw new ApiError('Fig cannot be reached from this page.', 503);
  const passages = r.sources.map((s, i) => `<passage number="${i + 1}" from="${s.title.replace(/"/g, "'")}">\n${s.text}\n</passage>`).join('\n\n'), wants = r.way === 'map' ? `Reply with only one JSON object of this shape, and nothing else:\n${JSON.stringify(MAP_SHAPE)}` : 'When a sentence rests on a passage, put the number of that passage in square brackets straight after the sentence, like [2]. Use only the numbers given.';
  const input = [{ role: 'user', content: VOICE + '\n\n' + wants }, ...r.history.map((h) => ({ role: h.who === 'me' ? 'user' : 'assistant', content: h.text })), { role: 'user', content: (passages ? `Passages from my own library:\n\n${passages}\n\n` : '') + compose(r) }];
  try {
    if (r.way === 'map') { on.map(await sample.json(input, { signal, cache: false, modelTier: 'complex' })); return 'done'; }
    let at = 0; const hear = (all: string, last: boolean) => {
      /* An unfinished bracket waits until it is whole, so a number is never shown as loose text. */
      const upTo = last ? all.length : (/\[[^\]]{0,16}$/.exec(all)?.index ?? all.length); if (upTo <= at) return; const part = all.slice(at, upTo); at = upTo;
      part.split(/(\[\d+(?:\s*,\s*\d+)*\])/).forEach((x, i) => { if (!x) return; if (i % 2) for (const n of x.match(/\d+/g)!) on.cite(+n, ''); else on.text(x); });
    };
    const out = await sample(input, { signal, cache: false, onText: ({ text }: { text: string }) => hear(text, false) }); hear(out.text, true); return out.truncated ? 'cut' : 'done';
  } catch (e) { const code = (e as { code?: string })?.code ?? ''; if (code === 'refused') return 'declined'; throw new ApiError(TROUBLE[code] ?? 'Fig lost the thread. Ask once more.', 502, code); }
}

/** Turns an argument into a real board in the idea garden, where everything can be moved and changed. */
export function plantMap(m: ArgumentMap, sources: Source[], book?: Id): Board {
  const kind = { reason: 'card', evidence: 'evidence', objection: 'objection', reply: 'card' } as const, ids = m.points.map(() => uid()), root = uid();
  const nodes: BoardNode[] = [{ id: root, kind: 'claim', x: 0, y: 0, w: WIDTH.claim, text: m.claim }, ...m.points.map((p, i): BoardNode => { const s = sources[p.source - 1]; return { id: ids[i], kind: kind[p.kind], x: 0, y: 0, w: WIDTH[kind[p.kind]], text: p.text + (s ? `\n(${s.label})` : '') }; })];
  const edges: BoardEdge[] = m.points.map((p, i) => ({ id: uid(), a: ids[i], b: p.under ? ids[p.under - 1] : root, kind: p.kind === 'objection' || p.kind === 'reply' ? 'opposes' : 'supports', label: p.kind === 'reply' ? 'answers' : undefined }));
  const at = arrange('argument', nodes, edges, new Map(nodes.map((n) => [n.id, { w: n.w, h: tallOf(n) }]))); for (const n of nodes) { const s = at.get(n.id); if (s) { n.x = s.x; n.y = s.y; } }
  note('sketch', book); return put('boards', { title: m.title, type: 'garden', layout: 'argument', paper: 'dotted', nodes, edges, strokes: [], books: book ? [book] : [], quotes: [] });
}
