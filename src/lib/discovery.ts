'use client';
import { all } from './store';
import { go } from './router';

/** One small suggestion, made only when asked for, from what is already here. */
export function discover(): { text: string; label: string; go: () => void } | null {
  const books = all('books'), poems = all('poems'), quotes = all('quotes'), recs = all('recommendations').filter((r) => r.status === 'new'), day = Math.floor(Date.now() / 36e5);
  const options: (() => { text: string; label: string; go: () => void } | null)[] = [
    () => { const u = books.filter((b) => b.state === 'unread' && b.format !== 'bookmark'), b = u[day % (u.length || 1)]; return b ? { text: `${b.title} has not been opened yet. ${b.about ?? 'Try the first page and see.'}`, label: 'Open the first page', go: () => go({ room: 'read', id: b.id }) } : null; },
    () => { const p = poems[(day * 7) % (poems.length || 1)]; return p ? { text: `${p.title}, by ${p.poet}. It takes about ${Math.max(1, Math.round(p.lines.join(' ').split(' ').length / 130))} min.`, label: 'Read it', go: () => go({ room: 'poetry', id: p.id }) } : null; },
    () => { const q = quotes[(day * 3) % (quotes.length || 1)]; return q ? { text: `You once kept this: “${q.text.slice(0, 110)}${q.text.length > 110 ? '…' : ''}”`, label: 'Go back to it', go: () => go({ room: 'collected', id: q.id }) } : null; },
    () => { const r = recs[day % (recs.length || 1)]; return r ? { text: `${r.from} thinks you would like ${r.title}.`, label: 'See the note', go: () => go('letterbox') } : null; },
  ];
  for (let i = 0; i < options.length; i++) { const d = options[(turn++ + day) % options.length](); if (d) return d; } return null;
}
let turn = 0;
