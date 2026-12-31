'use client';
import { useEffect, useRef, useState } from 'react';
import { all, get, getMeta, setMeta, useAll, usePrefs } from '../lib/store';
import { lastRead } from '../lib/books';
import { onNews, takeNews } from '../lib/life';
import { CARDS } from '../data/club';
import { go } from '../lib/router';
import { plural, say } from './kit';

/** At most one small message, only when you are not reading, and only if you asked for them. */
export function WelcomeBack({ reading }: { reading: boolean }) {
  const prefs = usePrefs(), [checked, setChecked] = useState(false);
  useEffect(() => {
    if (checked || reading) return; setChecked(true);
    void getMeta<number>('seen').then((t) => { setMeta('seen', Date.now()); if (prefs.fig.back !== 'gentle' || !t || Date.now() - t < 2 * 864e5) return; const b = lastRead(all('books')); if (b) say(`Good to see you. There is nothing to catch up on. ${b.title} kept your place.`, { ms: 9000, act: { t: 'Open it', go: () => go({ room: 'read', id: b.id }) } }); });
  }, [checked, reading, prefs.fig.back]);
  useEffect(() => {
    if (reading) return; const tell = () => { const n = takeNews(); if (!n.length) return; const c = CARDS.find((x) => x.key === n[0]); if (c) say(n.length > 1 ? `${n.length} new cards are waiting at the Club.` : `A new card: ${c.name}.`, { act: { t: 'See it', go: () => go('club') } }); };
    tell(); return onNews(tell);
  }, [reading]);
  return null;
}

/** Says once that a planned sitting is beginning. Never while a book is open, and never twice. */
export function Reminders({ reading }: { reading: boolean }) {
  const list = useAll('appointments'), on = usePrefs().session.remind, told = useRef(new Set<string>());
  useEffect(() => {
    if (!on || reading) return;
    const look = () => {
      const now = Date.now(), a = list.find((x) => x.kind === 'session' && !x.done && now >= x.start - 60e3 && now < x.start + 12 * 60e3 && !told.current.has(x.id + x.start)); if (!a) return; told.current.add(a.id + a.start);
      const b = a.book ? get('books', a.book) : undefined; say(b ? `${b.title} is ready, for ${plural(a.mins, 'minute')} or fewer.` : `Time to read a little, for ${plural(a.mins, 'minute')} or fewer.`, { ms: 20000, act: { t: 'Begin', go: () => { try { sessionStorage.setItem('candle', String(a.mins)); } catch { /* the candle is optional */ } go(b ? { room: 'read', id: b.id } : 'read'); } } });
    };
    look(); const t = setInterval(look, 20e3); return () => clearInterval(t);
  }, [list, on, reading]);
  return null;
}
