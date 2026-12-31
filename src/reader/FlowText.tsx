'use client';
import { memo, type ReactNode } from 'react';
import type { Block, Chapter, Span } from '../lib/types';

/** Splits a block's plain text where the emphasis changes, so every character keeps its number. */
function inline(x: string, spans?: Span[], base = 0): ReactNode {
  if (!spans?.length) return x; const end = base + x.length, on = spans.filter(([a, z]) => a < end && z > base); if (!on.length) return x;
  const cuts = [...new Set([0, x.length, ...on.flatMap(([a, z]) => [Math.max(0, a - base), Math.min(x.length, z - base)])])].sort((p, q) => p - q);
  return cuts.slice(0, -1).map((a, i) => { const z = cuts[i + 1], s = x.slice(a, z), k = on.filter(([p, q]) => p - base <= a && q - base >= z).map((q) => q[2]); let n: ReactNode = s; if (k.includes('sup')) n = <sup>{n}</sup>; if (k.includes('sc')) n = <span className="sc">{n}</span>; if (k.includes('b')) n = <strong>{n}</strong>; if (k.includes('i')) n = <em>{n}</em>; return <span key={i}>{n}</span>; });
}
function verse(b: Block): ReactNode { let at = 0; const ls = b.x.split('\n'); return ls.map((l, i) => { const a = at; at += l.length + 1; return <span key={i}><span className="vl">{l ? inline(l, b.s, a) : null}</span>{i < ls.length - 1 ? '\n' : ''}</span>; }); }

export const FlowText = memo(function FlowText({ chapter, title, onImage }: { chapter: Chapter; title: boolean; onImage: () => void }) {
  return <>
    {title && chapter.title && <h2 className="ch-title">{chapter.title}</h2>}
    {chapter.blocks.map((b, i) => {
      switch (b.t) {
        case 'h': return <h3 key={i} data-b={i} className="t-h">{inline(b.x, b.s)}</h3>;
        case 'sub': return <h4 key={i} data-b={i} className="t-sub">{inline(b.x, b.s)}</h4>;
        case 'q': return <blockquote key={i} data-b={i} className="t-q">{inline(b.x, b.s)}</blockquote>;
        case 'v': return <p key={i} data-b={i} className="t-v">{verse(b)}</p>;
        case 'hr': return <div key={i} data-b={i} role="separator" className="t-hr" />;
        // eslint-disable-next-line @next/next/no-img-element
        case 'img': return <img key={i} data-b={i} className="t-img" src={b.src} alt={b.alt ?? ''} onLoad={onImage} />;
        case 'li': return <p key={i} data-b={i} className="t-li">{inline(b.x, b.s)}</p>;
        case 'pre': return <pre key={i} data-b={i} className="t-pre">{b.x}</pre>;
        case 'note': return <p key={i} data-b={i} className="t-note">{inline(b.x, b.s)}</p>;
        default: return <p key={i} data-b={i} className="t-p">{inline(b.x, b.s)}</p>;
      }
    })}
    <span data-end aria-hidden />
  </>;
});
