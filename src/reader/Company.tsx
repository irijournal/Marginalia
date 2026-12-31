'use client';
import { useEffect, useRef, useState } from 'react';
import { usePrefs } from '../lib/store';
import type { MotifName } from '../art/motifs';
import { Motif, cx } from '../ui/kit';

const CHARM: Record<string, MotifName> = { feather: 'quill', sprig: 'sprig', key: 'key' };
const dark = () => { const h = new Date().getHours(); return h >= 19 || h < 6; };
/** The bookmark you left on this page, and whoever you have invited to keep you company. Neither can be touched, so neither is ever in the way. */
export function Company({ at, frac, marked, quiet }: { at: string; frac: number; marked: boolean; quiet: boolean }) {
  const c = usePrefs().club, who = c.on ? c.companion : 'none', [turned, setTurned] = useState(0), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } setTurned((n) => n + 1); }, [at]);
  const charm = c.on ? CHARM[c.bookmark] : undefined, sat = turned % 6 < 3;
  return <>{marked && <span className={cx('ribbon', charm && 'has-charm')} aria-hidden><svg viewBox="0 0 26 92" width="26" height="92"><path d="M3 -4Q4 40 2.5 86L13 76.5 23.5 87Q22 40 23 -4Z" fill="var(--accent)" stroke="var(--line)" strokeWidth="1.6" strokeLinejoin="round" /><path d="M7.5 0Q8.5 34 7.4 70M18.6 0Q17.8 34 18.8 70" fill="none" stroke="var(--accent-ink)" strokeOpacity=".4" strokeWidth="1" /></svg>{charm && <Motif name={charm} size={42} tilt={8} />}</span>}
    {!quiet && who === 'snail' && <span className="pal" style={{ left: `clamp(4px, ${(frac * 100).toFixed(2)}%, calc(100% - 38px))` }} aria-hidden><Motif name="snail" size={30} /></span>}
    {!quiet && who === 'moth' && dark() && <span className="pal pal-mid" aria-hidden><Motif name="moth" size={26} tilt={-14} /></span>}
    {!quiet && who === 'swallow' && turned > 0 && <span key={turned} className="pal pal-flit" aria-hidden><Motif name="swallow" size={34} /></span>}
    {!quiet && who === 'cat' && <span className={cx('pal', sat ? 'pal-l' : 'pal-r')} aria-hidden><Motif name="cat" size={38} /></span>}
    {!quiet && who === 'owl' && <span className="pal pal-r" aria-hidden><Motif name="owl" size={36} /></span>}
  </>;
}
