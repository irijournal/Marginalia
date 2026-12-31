'use client';
import { useEffect, useState } from 'react';
import { all, getMeta, setMeta, usePrefs } from '../lib/store';
import { lastRead } from '../lib/books';
import { onNews, takeNews } from '../lib/life';
import { CARDS } from '../data/club';
import { go } from '../lib/router';
import { say } from './kit';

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
