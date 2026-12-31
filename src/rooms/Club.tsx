'use client';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { all, get, put, setPrefs, useAll, usePrefs } from '../lib/store';
import { acorns, checkCards, takeNews, tally, totalAcorns } from '../lib/life';
import { CARDS, QUESTS, UNLOCKS, type ClubCard } from '../data/club';
import { go } from '../lib/router';
import { HOODS, type Book, type Hood } from '../lib/types';
import type { MotifName } from '../art/motifs';
import { guessMotif } from '../lib/design';
import { Button, Empty, Motif, Page, Sheet, Toggle, cx, plural, say, useTheme } from '../ui/kit';

const BADGE: Record<Hood, MotifName> = { literature: 'swallow', history: 'scroll', philosophy: 'candle', poetry: 'quill', mystery: 'key', research: 'magnifier' };
type Stamp = { key: string; name: string; line: string; at: number; motif: MotifName; ink: number; go?: () => void };
/** Stamps are not awarded, only noticed: they come from what already happened. */
function stamps(): Stamp[] {
  const out: Stamp[] = [];
  for (const b of all('books')) if (!b.demo && b.state === 'completed') out.push({ key: 'b' + b.id, name: b.title, line: 'finished', at: b.finishedAt ?? b.up, motif: motifOf(b), ink: out.length, go: () => go({ room: 'library', id: b.id }) });
  const hoods = new Map<Hood, number>(); for (const s of all('sessions')) { if (s.demo) continue; const h: Hood | undefined = s.book ? get('books', s.book)?.hood : s.poem ? 'poetry' : undefined; if (h && s.start < (hoods.get(h) ?? Infinity)) hoods.set(h, s.start); }
  for (const [h, at] of hoods) out.push({ key: 'h' + h, name: HOODS[h], line: 'first visit', at, motif: BADGE[h], ink: Object.keys(HOODS).indexOf(h) });
  for (const p of all('poems')) if (p.known) out.push({ key: 'p' + p.id, name: p.title, line: 'by heart', at: p.known, motif: 'swallow', ink: 3, go: () => go({ room: 'poetry', id: p.id }) });
  for (const e of all('earned')) if (e.kind === 'stamp') { const q = QUESTS.find((x) => x.key === e.key); if (q) out.push({ key: e.id, name: q.name, line: 'errand', at: e.at, motif: 'acorn', ink: 5 }); }
  return out.sort((a, b) => b.at - a.at);
}
const motifOf = (b: Book): MotifName => b.design.motif ?? guessMotif(b.title, b.author, b.hood, b.id);

export default function Club() {
  const p = usePrefs(), earned = useAll('earned'), sessions = useAll('sessions'), events = useAll('events'), books = useAll('books'), poems = useAll('poems'), [big, setBig] = useState<ClubCard | null>(null);
  useEffect(() => { checkCards(); takeNews(); }, []);
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  const now = useMemo(() => tally(), [earned, sessions, events, books, poems]), list = useMemo(stamps, [earned, sessions, books, poems]), purse = totalAcorns(), have = new Map(earned.filter((e) => e.kind === 'card').map((e) => [e.key, e.at])), club = p.club, set = (x: Partial<typeof club>) => setPrefs((q) => ({ club: { ...q.club, ...x } }));
  if (!club.on) return <Page title="Bookworm’s Club"><Empty motif="fig" title="The Club is closed" act={<Button look="solid" onClick={() => set({ on: true })}>Open the Club</Button>}>Cards, stamps and acorns are switched off, and nothing is being counted for them. Your books do not mind either way.</Empty></Page>;
  const owns = (k: string) => earned.some((e) => e.kind === 'unlock' && e.key === k);
  const invite = (u: (typeof UNLOCKS)[0]) => { put('earned', { id: 'unlock' + u.key, kind: 'unlock', key: u.key, n: -u.cost }); wear(u); say(`${u.name} is yours to keep.`); };
  const wear = (u: (typeof UNLOCKS)[0]) => set(u.kind === 'companion' ? { companion: u.key as typeof club.companion } : u.kind === 'bookmark' ? { bookmark: u.key } : { lamp: 'moon' });
  const worn = (u: (typeof UNLOCKS)[0]) => (u.kind === 'companion' ? club.companion === u.key : u.kind === 'bookmark' ? club.bookmark === u.key : club.lamp === 'moon');
  const off = (u: (typeof UNLOCKS)[0]) => set(u.kind === 'companion' ? { companion: 'none' } : u.kind === 'bookmark' ? { bookmark: 'ribbon' } : { lamp: 'brass' });
  const cards = [...CARDS].sort((a, b) => (have.get(b.key) ?? 0) - (have.get(a.key) ?? 0) || b.need(now) - a.need(now));
  return <Page title="Bookworm’s Club" lead="Small paper things that turn up while you read. They are never taken back, and nothing here runs out.">
    <div className="club">
      <div className="purse"><Motif name="acorn" size={64} tilt={-8} /><p><b>{plural(purse, 'Curiosity Acorn')}</b><span>{purse ? 'They fall when you read, mark a page or join two ideas.' : 'Read for five minutes or underline something, and the first one falls.'}</span></p></div>
      <section><div className="index-head"><h2>Cards</h2><p className="text-soft">{have.size ? `${have.size} of ${CARDS.length} have turned up` : 'None yet. They arrive by themselves.'}</p></div>
        <ul className="deck">{cards.map((c) => <li key={c.key}><button type="button" className={cx('club-card', !have.has(c.key) && 'not-yet')} onClick={() => setBig(c)}><Face c={c} /><span className="sr-only">{have.has(c.key) ? 'Found' : `Not found yet. ${c.how}`}</span></button></li>)}</ul></section>
      <section><div className="index-head"><h2>Stamps</h2><p className="text-soft">For places visited, books closed and poems known by heart</p></div>
        {list.length ? <ul className="stamps">{list.map((s) => <li key={s.key}><StampArt s={s} /></li>)}</ul> : <p className="text-soft">Your first stamp comes from the first neighbourhood you read in.</p>}</section>
      <section><div className="index-head"><h2>Errands</h2><Toggle label="Show errands" on={club.quests} onChange={(quests) => set({ quests })} /></div>
        {club.quests ? <ul className="errands">{QUESTS.map((q) => { const got = earned.some((e) => e.kind === 'stamp' && e.key === q.key), k = q.need(now); return <li key={q.key} className={cx(got && 'got')}><div><b>{q.name}</b><p>{q.line}</p></div>{got ? <small>Done</small> : k >= 1 ? <Button look="solid" small icon="acorn" onClick={() => { put('earned', { id: 'errand' + q.key, kind: 'stamp', key: q.key }); acorns(q.acorns); say(`A stamp and ${plural(q.acorns, 'acorn')} for that.`); }}>Collect {q.acorns}</Button> : <small>{plural(q.acorns, 'acorn')}</small>}</li>; })}</ul> : <p className="text-soft">Six small things to try, if you like being given an idea. None of them expire.</p>}</section>
      <section><div className="index-head"><h2>For your acorns</h2><p className="text-soft">Company for the page, and things for the street</p></div>
        <ul className="wares">{UNLOCKS.map((u) => { const mine = owns(u.key), on = mine && worn(u); return <li key={u.key}><Motif name={u.motif} size={54} /><div><b>{u.name}</b><p>{u.line}</p></div>{mine ? <Button small look={on ? 'text' : 'line'} onClick={() => (on ? off(u) : wear(u))}>{on ? 'Send away' : u.kind === 'companion' ? 'Invite in' : 'Use it'}</Button> : <Button small icon="acorn" disabled={purse < u.cost} aria-label={`${u.name}, ${u.cost} acorns${purse < u.cost ? `, ${u.cost - purse} more needed` : ''}`} onClick={() => invite(u)}>{u.cost}</Button>}</li>; })}</ul></section>
    </div>
    {big && <Sheet title={big.name} plain onClose={() => setBig(null)}><div className="card-big"><div className={cx('club-card', !have.has(big.key) && 'not-yet')}><Face c={big} size={168} /></div><p className="text-soft">{have.has(big.key) ? <>{big.how}. It turned up on {new Date(have.get(big.key)!).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.</> : <>{big.how}. No hurry.</>}</p>{!have.has(big.key) && <span className="card-way" style={{ '--k': big.need(now) } as CSSProperties} role="img" aria-label={`${Math.round(big.need(now) * 100)}% of the way`} />}</div></Sheet>}
  </Page>;
}
function Face({ c, size = 76 }: { c: ClubCard; size?: number }) { const t = useTheme(), i = CARDS.indexOf(c), w = t.art.walls[i % t.art.walls.length]; return <span className="club-face" style={{ '--c': w.base, '--t': w.type } as CSSProperties}><span className="club-pic"><Motif name={c.motif} size={size} /></span><b>{c.name}</b><em>{c.line}</em></span>; }
/** A perforated stamp with a postmark across its corner. */
function StampArt({ s }: { s: Stamp }) {
  const t = useTheme(), w = t.art.walls[s.ink % t.art.walls.length], d = new Date(s.at), edge = useMemo(() => { const W = 96, H = 112, r = 3.2; let q = `M${r} 0`; const run = (n: number, dx: number, dy: number) => { for (let i = 0; i < n; i++) q += ` l${(dx * 1.6).toFixed(2)} ${(dy * 1.6).toFixed(2)} a${r} ${r} 0 0 0 ${dx * 6.4} ${dy * 6.4}`; q += ` l${(dx * 1.6).toFixed(2)} ${(dy * 1.6).toFixed(2)}`; }; run(11, 1, 0); q += ` L${W} ${r}`; run(13, 0, 1); q += ` L${W - r} ${H}`; run(11, -1, 0); q += ` L0 ${H - r}`; run(13, 0, -1); return q + 'Z'; }, []);
  const inside = <><svg viewBox="-2 -2 100 116" aria-hidden><path d={edge} fill={t.art.paper} stroke={t.ui.line} strokeWidth="1" /><rect x="8" y="8" width="80" height="96" fill={w.base} /><rect x="11.5" y="11.5" width="73" height="89" fill="none" stroke={w.type} strokeOpacity=".5" /></svg><Motif name={s.motif} size={54} /><svg className="postmark" viewBox="0 0 90 44" aria-hidden><g fill="none" stroke={t.art.line} strokeWidth="1.5" opacity=".72"><circle cx="22" cy="22" r="19" /><circle cx="22" cy="22" r="13.5" strokeWidth="1" /><path d="M43 11q6-4 12 0t12 0 12 0 8 0M44 19q6-4 12 0t12 0 12 0 8 0M43 27q6-4 12 0t12 0 12 0 8 0M42 35q6-4 12 0t12 0 12 0 8 0" /></g><text x="22" y="20.5" textAnchor="middle" fontSize="8.4" fill={t.art.line}>{d.getDate()} {d.toLocaleDateString('en', { month: 'short' })}</text><text x="22" y="29.5" textAnchor="middle" fontSize="8" fill={t.art.line}>{d.getFullYear()}</text></svg></>, words = <span><b>{s.name}</b><small>{s.line}</small></span>;
  return s.go ? <button type="button" className="stamp" onClick={s.go}><i>{inside}</i>{words}</button> : <div className="stamp"><i>{inside}</i>{words}</div>;
}
