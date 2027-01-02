'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { all, eraseEverything, isDurable, setPrefs, uid, useAll, usePrefs } from '../lib/store';
import { go, href } from '../lib/router';
import { BODY_FACES, DISPLAY_FACES, HAND_FACES, THEMES, buildTheme, dressed, findTheme, readingPaper, type ThemeSeed } from '../lib/themes';
import { MEANINGS, type Prefs } from '../lib/prefs';
import { clearDemoDays, clearSamples, demoCount, seedSamples } from '../lib/books';
import { isPreview, saveFile, useStatus, type Reach } from '../lib/platform';
import { coloursOf, readCodes, themeFrom } from '../lib/colours';
import { postcard } from '../art/postcard';
import { Icon, type IconName } from '../ui/icons';
import { Button, Choice, Field, IconButton, Input, Page, Select, Sheet, Slider, Toggle, cx, plural, say, useMedia, useTheme } from '../ui/kit';
import { Account } from '../ui/Account';

const PARTS: { v: string; t: string; d: string; icon: IconName }[] = [
  { v: 'marginalia', t: 'Your Marginalia', d: 'Profile, bookshelf and reading life', icon: 'person' },
  { v: 'look', t: 'Themes and look', d: 'Colours, letters, illustration', icon: 'drop' }, { v: 'town', t: 'The town', d: 'What the street shows', icon: 'town' }, { v: 'reading', t: 'Reading', d: 'Pages, paper, voice', icon: 'read' }, { v: 'marks', t: 'Marks and citations', d: 'What your colours mean', icon: 'highlighter' },
  { v: 'help', t: 'Gentle help', d: 'Fig, sessions, reminders', icon: 'thought' }, { v: 'account', t: 'Account and connections', d: 'Sync, calendar, links', icon: 'lock' }, { v: 'data', t: 'Your data', d: 'Backup, samples, starting over', icon: 'layers' },
];
export default function Settings({ id }: { id?: string }) {
  const wide = useMedia('(min-width: 900px)'), part = PARTS.find((p) => p.v === id) ?? (wide ? PARTS[0] : undefined);
  if (id === 'marginalia') return <Marginalia />;
  if (!part) return <Page title="Settings"><div className="grid gap-6"><Now /><ul className="parts">{PARTS.map((p) => <li key={p.v}><a href={href({ room: 'settings', id: p.v })} onClick={(e) => { e.preventDefault(); go({ room: 'settings', id: p.v }); }}><Icon name={p.icon} size={24} /><span><b>{p.t}</b><small>{p.d}</small></span><Icon name="next" size={17} /></a></li>)}</ul></div></Page>;
  const Part = { look: Look, town: TownPart, reading: ReadingPart, marks: Marks, help: Help, account: AccountPart, data: Data }[part.v]!;
  const list = wide ? <ul className="margin-list" aria-label="Settings">{PARTS.map((p) => <li key={p.v}><a href={href({ room: 'settings', id: p.v })} aria-current={p.v === part.v ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go({ room: 'settings', id: p.v }, !!id); }}>{p.t}</a></li>)}</ul> : undefined;
  return <Page key={part.v} title={part.t} margin={list} marginLabel="Settings"><div className="settings"><Part /></div></Page>;
}
const useLook = () => { const p = usePrefs(); return [p.look, (x: Partial<Prefs['look']>) => setPrefs((q) => ({ look: { ...q.look, ...x } }))] as const; };
function Card({ s, className }: { s: ThemeSeed; className?: string }) { const html = useMemo(() => postcard(s), [s]); return <svg className={cx('postcard', className)} viewBox="0 0 320 190" preserveAspectRatio="xMidYMax slice" aria-hidden dangerouslySetInnerHTML={{ __html: html }} />; }
function Now() { const p = usePrefs(), t = findTheme(p.theme, p.themes); return <button type="button" className="now" onClick={() => go({ room: 'settings', id: 'look' })}><Card s={dressed(t, p.look.art, p.town.sky)} /><span><b>{t.name}</b><small>Change the theme</small></span></button>; }
const Part = ({ t, children, hint }: { t: string; hint?: ReactNode; children: ReactNode }) => <section className="setting"><h2>{t}</h2>{hint && <p className="text-soft">{hint}</p>}{children}</section>;

/* ---------- themes ---------- */
function Look() {
  const p = usePrefs(), [look, set] = useLook(), [edit, setEdit] = useState<ThemeSeed | null>(null), seed = findTheme(p.theme, p.themes), pick = (t: ThemeSeed) => setPrefs({ theme: t.id });
  const start = () => setEdit({ ...seed, id: '', name: '', own: true, rev: undefined, walls: seed.walls.map((w) => (typeof w === 'string' ? w : w.base)) });
  return <>
    <section className="setting"><div className="themes" role="radiogroup" aria-label="Theme">{[...p.themes, ...THEMES].map((t) => <div key={t.id} className="theme-one"><button type="button" role="radio" aria-checked={p.theme === t.id} className={cx('theme-card', p.theme === t.id && 'on')} style={{ '--tp': t.paper, '--ti': t.ink, '--ta': t.accent } as CSSProperties} onClick={() => pick(t)}><Card s={t} /><span style={{ fontFamily: `"${t.display}", serif` }}>{t.name}</span></button>{t.own && <IconButton icon="edit" size={17} label={`Change ${t.name}`} onClick={() => setEdit(t)} />}</div>)}</div>
      <div className="flex flex-wrap gap-2"><Button look="solid" icon="plus" onClick={start}>Make your own theme</Button></div></section>
    <Part t="Light"><Choice label="Light" value={p.mode} onChange={(mode) => setPrefs({ mode })} options={[{ v: 'theme', t: 'As the theme' }, { v: 'light', t: 'Light', icon: 'sun' }, { v: 'dark', t: 'Dark', icon: 'moon' }, { v: 'sepia', t: 'Sepia' }]} /></Part>
    <Part t="Letters"><Slider label="Size of everything" min={0.85} max={1.4} step={0.05} value={look.size} onChange={(size) => set({ size })} show={(v) => Math.round(v * 100) + '%'} />
      <div className="grid gap-4 sm:grid-cols-3">{([['display', 'Titles', DISPLAY_FACES], ['body', 'Reading words', BODY_FACES], ['hand', 'Handwriting', HAND_FACES]] as const).map(([k, t, faces]) => <Field key={k} label={t}><Select value={look[k] ?? ''} onChange={(v) => set({ [k]: v || undefined })} options={[{ v: '', t: `As the theme (${seed[k]})` }, ...faces.map((f) => ({ v: f, t: f }))]} /></Field>)}</div></Part>
    <Part t="Illustration"><Choice label="Illustration" value={look.art} onChange={(art) => set({ art })} options={[{ v: 'painted', t: 'As the theme' }, { v: 'rich', t: 'Full brush' }, { v: 'light', t: 'Light wash' }, { v: 'line', t: 'Mostly ink' }]} /></Part>
    <Part t="Paper"><Choice label="Lines on the paper" value={look.ground} onChange={(ground) => set({ ground })} options={[{ v: 'plain', t: 'As the theme' }, { v: 'ruled', t: 'Ruled' }, { v: 'dotted', t: 'Dotted' }, { v: 'laid', t: 'Laid' }]} /><Toggle label="Paper grain" hint="Turning it off can help an older phone." on={look.grain} onChange={(grain) => set({ grain })} /></Part>
    <Part t="Space and movement"><Choice label="Space" value={look.density} onChange={(density) => set({ density })} options={[{ v: 'airy', t: 'Roomy' }, { v: 'snug', t: 'Snug' }]} /><Toggle label="Keep still" hint="Nothing drifts, slides or turns. Your device’s own reduced-motion setting is always respected." on={look.motion === 'calm'} onChange={(on) => set({ motion: on ? 'calm' : 'system' })} /></Part>
    {edit && <Studio start={edit} onClose={() => setEdit(null)} />}
  </>;
}
const Dot = ({ v, label, set }: { v: string; label: string; set: (c: string) => void }) => <label className="tint"><input type="color" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888'} onChange={(e) => set(e.target.value.toUpperCase())} /><span>{label}</span></label>;
function Studio({ start, onClose }: { start: ThemeSeed; onClose: () => void }) {
  const [t, setT] = useState(start), [busy, setBusy] = useState(false), [codes, setCodes] = useState(''), [paste, setPaste] = useState(false), file = useRef<HTMLInputElement>(null), isNew = !start.id, set = (x: Partial<ThemeSeed>) => setT((q) => ({ ...q, ...x })), at = (k: 'sky' | 'leaf' | 'bloom' | 'walls', i: number) => (c: string) => setT((q) => ({ ...q, [k]: (q[k] as string[]).map((o, j) => (j === i ? c : o)) })), walls = t.walls.map((w) => (typeof w === 'string' ? w : w.base));
  const view = useMemo(() => ({ ...t, id: 'studio' + JSON.stringify([t.sky, t.walls, t.leaf, t.ink, t.paper]) }), [t]), ui = useMemo(() => buildTheme(t).ui, [t]);
  const picture = async (f?: File) => { if (!f) return; setBusy(true); try { const list = await coloursOf(f), next = themeFrom(list, t, t.name); setT((q) => ({ ...next, id: q.id, rev: q.rev, name: q.name })); say(`${plural(list.length, 'colour')} taken from the picture.`); } catch (e) { say((e as Error).message || 'That picture could not be opened. Try a JPG or PNG.', { kind: 'warn' }); } finally { setBusy(false); } };
  const use = () => { const list = readCodes(codes); if (list.length < 3) { say('Paste at least three colour codes, such as #17224D.', { kind: 'warn' }); return; } setT((q) => ({ ...themeFrom(list, q, q.name), id: q.id, rev: q.rev, name: q.name })); setPaste(false); };
  const save = () => { const s: ThemeSeed = { ...t, own: true, id: t.id || 'own' + uid(), rev: (t.rev ?? 0) + 1, name: t.name.trim() || 'My theme' }; setPrefs((p) => ({ themes: [s, ...p.themes.filter((x) => x.id !== s.id)], theme: s.id })); say('Theme saved.'); onClose(); };
  const bin = () => { const old = start; setPrefs((p) => ({ themes: p.themes.filter((x) => x.id !== old.id), theme: p.theme === old.id ? 'blue-storybook' : p.theme })); say('Theme removed.', { act: { t: 'Undo', go: () => setPrefs((p) => ({ themes: [old, ...p.themes], theme: old.id })) } }); onClose(); };
  return <Sheet title={isNew ? 'Your own theme' : 'Change your theme'} wide onClose={onClose} foot={<>{!isNew && <Button icon="trash" onClick={bin}>Remove</Button>}<Button look="solid" onClick={save}>Save the theme</Button></>}><div className="studio">
    <div className="studio-view" style={{ background: ui.paper, color: ui.ink, borderColor: ui.line }}><Card s={view} /><div><p style={{ fontFamily: `"${t.display}", serif` }}>{t.name || 'My theme'}</p><p style={{ fontFamily: `"${t.body}", serif` }}>The page looks like this, with <b style={{ color: ui.accent }}>this for what matters</b>.</p><p style={{ fontFamily: `"${t.hand}", cursive`, color: ui.soft }}>and this for the margins</p></div></div>
    <div className="grid content-start gap-5">
      <div className="flex flex-wrap gap-2"><Button look="solid" icon="upload" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Looking at the colours…' : 'Take the colours from a picture'}</Button><Button onClick={() => setPaste(!paste)}>Paste colour codes</Button><input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void picture(e.target.files?.[0]); e.target.value = ''; }} /></div>
      {paste && <div className="flex gap-2"><Input aria-label="Colour codes" placeholder="#95BAEB #FFF7E6 #17224D #930400" value={codes} onChange={(e) => setCodes(e.target.value)} /><Button onClick={use}>Use them</Button></div>}
      <Field label="Name"><Input value={t.name} placeholder="My theme" onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="The page"><div className="tints"><Dot label="Around" v={t.ground} set={(ground) => set({ ground })} /><Dot label="Paper" v={t.paper} set={(paper) => set({ paper })} /><Dot label="Ink" v={t.ink} set={(ink) => set({ ink })} /><Dot label="Accent" v={t.accent} set={(accent) => set({ accent })} /><Dot label="Second" v={t.second} set={(second) => set({ second })} /><Dot label="Lamplight" v={t.lamp} set={(lamp) => set({ lamp })} /></div></Field>
      <Field label="The sky"><div className="tints">{t.sky.map((c, i) => <Dot key={i} label={['High', 'Middle', 'Low', 'Horizon'][i] ?? 'More'} v={c} set={at('sky', i)} />)}<Dot label={t.orb === 'sun' ? 'Sun' : 'Moon'} v={t.orbColor} set={(orbColor) => set({ orbColor })} /></div></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Weather"><Select value={t.skyStyle} onChange={(skyStyle) => set({ skyStyle })} options={SKIES} /></Field><Field label="Up there"><Choice small label="Sun or moon" value={t.orb} onChange={(orb) => set({ orb })} options={[{ v: 'sun', t: 'Sun', icon: 'sun' }, { v: 'moon', t: 'Moon', icon: 'moon' }]} /></Field></div>
      <Field label="The books on your street" hint="Every building, cover and spine takes one of these."><div className="tints">{walls.map((c, i) => <Dot key={i} label={`Book ${i + 1}`} v={c} set={(x) => set({ walls: walls.map((o, j) => (j === i ? x : o)) })} />)}<span className="flex items-center gap-1">{walls.length < 12 && <IconButton icon="plus" label="Another book colour" onClick={() => set({ walls: [...walls, t.second] })} />}{walls.length > 4 && <IconButton icon="close" label="One fewer" onClick={() => set({ walls: walls.slice(0, -1) })} />}</span></div></Field>
      <Field label="Leaves, flowers and the road"><div className="tints">{t.leaf.map((c, i) => <Dot key={'l' + i} label="Leaf" v={c} set={at('leaf', i)} />)}{t.bloom.map((c, i) => <Dot key={'b' + i} label="Flower" v={c} set={at('bloom', i)} />)}<Dot label="Road" v={t.road} set={(road) => set({ road })} /><Dot label="Pavement" v={t.pavement} set={(pavement) => set({ pavement })} /></div></Field>
      <div className="grid gap-4 sm:grid-cols-3">{([['display', 'Titles', DISPLAY_FACES], ['body', 'Words', BODY_FACES], ['hand', 'Handwriting', HAND_FACES]] as const).map(([k, l, faces]) => <Field key={k} label={l}><Select value={t[k]} onChange={(v) => set({ [k]: v })} options={faces.map((f) => ({ v: f, t: f }))} /></Field>)}</div>
    </div></div></Sheet>;
}
const SKIES: { v: ThemeSeed['skyStyle']; t: string }[] = [{ v: 'bluehour', t: 'Blue hour' }, { v: 'morning', t: 'Clear morning' }, { v: 'rose', t: 'Rosy evening' }, { v: 'starry', t: 'Swirling and starry' }, { v: 'paper', t: 'Bare paper' }];

/* ---------- the town ---------- */
function TownPart() {
  const p = usePrefs(), t = p.town, set = (x: Partial<Prefs['town']>) => setPrefs((q) => ({ town: { ...q.town, ...x } }));
  return <><Part t="Home shows"><Choice label="Home shows" value={t.view} onChange={(view) => set({ view })} options={[{ v: 'town', t: 'The street', icon: 'town' }, { v: 'shelf', t: 'A bookshelf', icon: 'library' }, { v: 'catalogue', t: 'A catalogue', icon: 'list' }]} /></Part>
    <Part t="On the street"><Toggle label="Neighbourhoods" hint="Books stand together by kind: poems with poems, history with history." on={t.hoods} onChange={(hoods) => set({ hoods })} /><Toggle label="People" hint="Someone at a window, someone on the pavement." on={t.people} onChange={(people) => set({ people })} /><Toggle label="One small discovery a day" hint="A notice board with a single thing to be curious about. Nothing happens if you walk past." on={t.discovery} onChange={(discovery) => set({ discovery })} /></Part>
    <Part t="Weather"><Select label="Weather" value={t.sky ?? ''} onChange={(v) => set({ sky: v || undefined })} options={[{ v: '', t: 'As the theme' }, ...SKIES]} /></Part>
    <Part t="Your name" hint="Only used to say good morning."><Input aria-label="Your name" value={p.name ?? ''} placeholder="Leave it empty if you like" onChange={(e) => setPrefs({ name: e.target.value || undefined })} /></Part></>;
}

/* ---------- reading ---------- */
function ReadingPart() {
  const p = usePrefs(), r = p.reading, theme = useTheme(), paper = readingPaper(r.paper, theme), set = (x: Partial<Prefs['reading']>) => setPrefs((q) => ({ reading: { ...q.reading, ...x } })), phone = !useMedia('(min-width: 760px)');
  return <><section className="setting"><p className="specimen" style={{ background: paper.paper, color: paper.ink, fontFamily: `"${r.face}", serif`, fontSize: r.size, lineHeight: r.lead, textAlign: r.justify ? 'justify' : undefined }}>It was the kind of evening that makes a page feel lit from behind. Read as much as you like, or one line. The book will keep your place.</p>
      <Slider label="Letter size" min={13} max={36} step={1} value={r.size} onChange={(size) => set({ size })} /><Slider label="Line spacing" min={1.25} max={2.2} step={0.05} value={r.lead} onChange={(lead) => set({ lead })} show={(v) => v.toFixed(2)} />
      <Field label="Typeface"><Select value={r.face} onChange={(face) => set({ face })} options={BODY_FACES.map((f) => ({ v: f, t: f === 'OpenDyslexic' ? 'OpenDyslexic, for dyslexic readers' : f === 'Atkinson Hyperlegible' ? 'Atkinson Hyperlegible, very clear' : f }))} /></Field></section>
    <Part t="Moving through a book"><Choice label="Moving through a book" value={r.flow} onChange={(flow) => set({ flow })} options={[{ v: 'pages', t: 'Turn pages', icon: 'read' }, { v: 'scroll', t: 'Scroll', icon: 'down' }]} />{r.flow === 'pages' && <Toggle label="Pages turn" hint="Lifts each sheet away. Turn it off and pages simply change." on={r.turn} onChange={(turn) => set({ turn })} />}{r.flow === 'pages' && !phone && <Field label="Pages side by side"><Choice small label="Pages side by side" value={r.spread} onChange={(spread) => set({ spread })} options={[{ v: 'auto', t: 'When there is room' }, { v: 'one', t: 'One' }, { v: 'two', t: 'Two' }]} /></Field>}</Part>
    <Part t="Paper in the reading room"><Choice label="Paper in the reading room" value={r.paper} onChange={(x) => set({ paper: x })} options={[{ v: 'theme', t: 'As the theme' }, { v: 'white', t: 'White' }, { v: 'cream', t: 'Cream' }, { v: 'sepia', t: 'Sepia' }, { v: 'dark', t: 'Dark' }]} /><Toggle label="Page numbers" on={r.pageNumbers} onChange={(pageNumbers) => set({ pageNumbers })} /><Toggle label="Even right edge" on={r.justify} onChange={(justify) => set({ justify })} /><Toggle label="Trim the white edges of PDFs on a phone" on={r.trim !== false} onChange={(trim) => set({ trim })} /></Part>
    <Part t="Writing on the page"><Toggle label="Only the pencil writes" hint="Fingers scroll and turn pages. For an iPad with an Apple Pencil, or a tablet with a stylus." on={p.ink.penOnly} onChange={(penOnly) => setPrefs((q) => ({ ink: { ...q.ink, penOnly } }))} /><Toggle label="Tidy my shapes" hint="A wobbly circle becomes a round one when you hold still at the end." on={p.ink.snap} onChange={(snap) => setPrefs((q) => ({ ink: { ...q.ink, snap } }))} /></Part>
    <Part t="Reading aloud" hint="The voice itself is chosen in the listening panel of a book, because each device brings its own."><Slider label="Speed" min={0.6} max={2} step={0.05} value={p.voice.rate} onChange={(rate) => setPrefs((q) => ({ voice: { ...q.voice, rate } }))} show={(v) => v.toFixed(2) + '×'} /></Part></>;
}

/* ---------- marks ---------- */
function Marks() {
  const p = usePrefs(), marks = useAll('marks'), quotes = useAll('quotes'), list = p.meanings, used = (k: string) => marks.filter((m) => m.meaning === k).length + quotes.filter((q) => q.meaning === k).length, set = (k: string, x: Partial<(typeof list)[number]>) => setPrefs({ meanings: list.map((m) => (m.key === k ? { ...m, ...x } : m)) });
  return <><Part t="What your colours mean" hint="Rename them as you please. Marks you have already made keep their colour."><ul className="meanings">{list.map((m) => { const n = used(m.key), base = MEANINGS.some((x) => x.key === m.key); return <li key={m.key}><input type="color" aria-label={`Colour for ${m.name}`} value={m.color} onChange={(e) => set(m.key, { color: e.target.value })} /><Input aria-label="Meaning" value={m.name} onChange={(e) => set(m.key, { name: e.target.value })} /><small>{n ? plural(n, 'mark') : 'Not used yet'}</small>{!base && <IconButton icon="close" size={16} label={`Remove ${m.name}`} onClick={() => { const old = list; setPrefs({ meanings: list.filter((x) => x.key !== m.key) }); say('Colour removed. Its marks stay on their pages.', { act: { t: 'Undo', go: () => setPrefs({ meanings: old }) } }); }} />}</li>; })}</ul><div><Button icon="plus" onClick={() => setPrefs({ meanings: [...list, { key: 'own' + uid(), name: 'My own', color: '#F3A58B' }] })}>Add a colour</Button></div></Part>
    <Part t="Citations"><Choice label="Citations" value={p.cite} onChange={(cite) => setPrefs({ cite })} options={[{ v: 'notes', t: 'Chicago, notes and bibliography' }, { v: 'author-date', t: 'Chicago, author and date' }]} /></Part></>;
}

/* ---------- gentle help ---------- */
function Help() {
  const p = usePrefs(), f = p.fig, set = (x: Partial<Prefs['fig']>) => setPrefs((q) => ({ fig: { ...q.fig, ...x } }));
  return <><Part t="Fig, the bookworm" hint="Fig only speaks when you ask."><Toggle label="Keep Fig around" on={f.on} onChange={(on) => set({ on })} />{f.on && <Choice label="How Fig explains" value={f.tone} onChange={(tone) => set({ tone })} options={[{ v: 'simple', t: 'Simply' }, { v: 'academic', t: 'Like a seminar' }]} />}</Part>
    <Part t="Coming back"><Toggle label="Remind me where I was" hint="If you wander off in the middle of a chapter, one quiet line tells you what you were reading when you return." on={f.back === 'gentle'} onChange={(on) => set({ back: on ? 'gentle' : 'never' })} /><Toggle label="Offer a small memory question at the end" hint="One question about what you marked. You can always say no." on={f.recall} onChange={(recall) => set({ recall })} /></Part>
    <Part t="Short sessions"><Slider label="Usual length" min={2} max={60} step={1} value={p.session.mins} onChange={(mins) => setPrefs((q) => ({ session: { ...q.session, mins } }))} show={(v) => plural(v, 'minute')} /><Toggle label="A soft chime when the candle is out" on={p.session.chime} onChange={(chime) => setPrefs((q) => ({ session: { ...q.session, chime } }))} /></Part>
    <Part t="Bookworm’s Club"><Toggle label="Cards, stamps and acorns" hint="They can only be found, never lost. There are no streaks." on={p.club.on} onChange={(on) => setPrefs((q) => ({ club: { ...q.club, on } }))} />{p.club.on && <Toggle label="Small quests" hint="A few optional ideas for odd moods." on={p.club.quests} onChange={(quests) => setPrefs((q) => ({ club: { ...q.club, quests } }))} />}</Part></>;
}


/* ---------- private reading profile ---------- */
function Marginalia() {
  const books = useAll('books'), marks = useAll('marks'), quotes = useAll('quotes'), boards = useAll('boards'), poems = useAll('poems'), sessions = useAll('sessions'), prefs = usePrefs(), status = useStatus();
  const [name, setName] = useState(''), [username, setUsername] = useState(''), [bio, setBio] = useState(''), [saved, setSaved] = useState(false), [saveError, setSaveError] = useState('');
  const [photo, setPhoto] = useState('');
  const completed = books.filter((b) => b.state === 'completed').length;
  const minutes = Math.round(sessions.reduce((n, x) => n + x.secs, 0) / 60);
  const favAuthors = [...new Set(books.filter((b) => b.fav).map((b) => b.author).filter(Boolean))].slice(0, 4);
  const themes = [...new Set(books.flatMap((b) => b.tags || []).filter(Boolean))].slice(0, 6);
  const year = new Date().getFullYear();
  const yearSessions = sessions.filter((x) => new Date(x.start).getFullYear() === year);
  useEffect(() => {
    try { const p = JSON.parse(localStorage.getItem('marginalia-profile') || '{}'); setName(p.name || ''); setUsername(p.username || ''); setBio(p.bio || ''); setPhoto(p.photo || ''); } catch {}
  }, []);
  const saveProfile = () => {
    setSaved(false);
    setSaveError('');
    try {
      localStorage.setItem('marginalia-profile', JSON.stringify({ name: name.trim().slice(0, 80), username: username.trim().replace(/^@/, '').slice(0, 24), bio: bio.slice(0, 240), photo }));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch {
      setSaveError('Your profile could not be saved in this browser. The storage space may be full; try a smaller portrait or remove site data you no longer need.');
    }
  };
  const choosePhoto = (file?: File) => { if (!file) return; if (!file.type.startsWith('image/')) return; if (file.size > 2 * 1024 * 1024) { say('Choose an image smaller than 2 MB.', { kind: 'warn' }); return; } const reader = new FileReader(); reader.onload = () => setPhoto(String(reader.result || '')); reader.readAsDataURL(file); };
  return <Page title="Your Marginalia" wide>
    <div className="marginalia-profile">
      <header className="marginalia-cover">
        <div className="marginalia-cover-copy"><span className="eyebrow">A little place of your own</span><h1>Your Marginalia</h1><p>A shelf for the books you keep, the things you notice, and the thoughts that follow you home.</p></div>
        <div className="marginalia-stamp" aria-hidden="true">✳</div>
      </header>
      <section className="marginalia-person setting">
        <div className="marginalia-avatar">{photo ? <img src={photo} alt="Your profile" /> : <span>{(name || status.account || 'M').trim().slice(0,1).toUpperCase()}</span>}</div>
        <div className="marginalia-person-copy"><span className="eyebrow">Your reading identity</span><h2>{name || 'A reader, still becoming'}</h2><p>{username ? '@' + username.replace(/^@/, '') : 'Give this little corner a name.'}</p></div>
        <span className={'marginalia-sync ' + (status.cloud === 'ready' ? 'is-ready' : '')}>{status.cloud === 'ready' ? 'Private cloud · synced' : 'On this device'}</span>
      </section>
      <section className="marginalia-panel setting">
        <div className="marginalia-section-head"><div><span className="eyebrow">The person behind the pages</span><h2>Make yourself at home</h2></div></div>
        <div className="marginalia-edit-grid">
          <label className="marginalia-photo-pick">{photo ? <img src={photo} alt="Selected profile" /> : <span>＋</span>}<input type="file" accept="image/*" onChange={(e) => choosePhoto(e.target.files?.[0])} /><small>Add a portrait</small></label>
          <div className="marginalia-fields">
            <label>Name<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="What shall we call you?" /></label>
            <label>Username<Input value={username} onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0,24))} placeholder="your-reading-name" /></label>
            <label>A small biography<textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={240} placeholder="The things you read, collect, wonder about…" /></label>
            <div className="marginalia-save-row"><small>{bio.length}/240 characters</small><Button look="solid" onClick={saveProfile}>{saved ? 'Saved ✓' : 'Save profile'}</Button></div>
            {saveError && <p role="alert" className="text-warn">{saveError}</p>}
          </div>
        </div>
        <p className="text-soft">Your profile details are stored in this browser. Your reading records continue to sync privately through your signed-in account.</p>
      </section>
      <section className="marginalia-stats" aria-label="Your reading at a glance">
        <article><strong>{books.length}</strong><span>Books on your shelf</span></article><article><strong>{completed}</strong><span>Books finished</span></article><article><strong>{marks.length + quotes.length}</strong><span>Marks & quotations</span></article><article><strong>{Math.floor(minutes / 60)}h {minutes % 60}m</strong><span>Time in your pages</span></article>
      </section>
      <section className="marginalia-panel setting">
        <div className="marginalia-section-head"><div><span className="eyebrow">The living bookshelf</span><h2>Your books</h2></div><a href={href({ room: 'library' })} onClick={(e) => { e.preventDefault(); go({ room: 'library' }); }}>Open library ↗</a></div>
        {books.length ? <div className="marginalia-books">{[...books].sort((a,b) => (b.openedAt || b.up) - (a.openedAt || a.up)).slice(0,5).map((b) => <article className="marginalia-book" key={b.id}><div className="marginalia-book-cover" style={{ background: b.design?.wall ? `var(--${b.design.wall}, var(--glow))` : 'var(--glow)' }}><span>{b.title.slice(0,1)}</span></div><b>{b.title}</b><small>{b.author || 'Unknown author'}</small><span className="marginalia-book-state">{b.state === 'completed' ? 'Finished' : b.state === 'reading' ? 'Reading now' : 'On your shelf'}</span></article>)}</div> : <p className="text-soft">Your next book has a place waiting here.</p>}
      </section>
      <div className="marginalia-two">
        <section className="marginalia-panel setting"><span className="eyebrow">Collected in the margins</span><h2>Marks & quotations</h2><div className="marginalia-count-row"><b>{marks.length}</b><span>Highlights and annotations</span></div><div className="marginalia-count-row"><b>{quotes.length}</b><span>Quotations kept</span></div><div className="marginalia-count-row"><b>{poems.length}</b><span>Poems and fragments</span></div><a href={href({ room: 'collected' })} onClick={(e) => { e.preventDefault(); go({ room: 'collected' }); }}>Visit your commonplace book ↗</a></section>
        <section className="marginalia-panel setting"><span className="eyebrow">Ideas in progress</span><h2>Research & idea boards</h2><div className="marginalia-count-row"><b>{boards.length}</b><span>Boards made by you</span></div><p className="text-soft">A place for arguments, questions, connections and half-formed thoughts.</p><a href={href({ room: 'ideas' })} onClick={(e) => { e.preventDefault(); go({ room: 'ideas' }); }}>Open your boards ↗</a></section>
      </div>
      <section className="marginalia-panel setting">
        <div className="marginalia-section-head"><div><span className="eyebrow">A year between covers</span><h2>{year}, so far</h2></div><a href={href({ room: 'observatory' })} onClick={(e) => { e.preventDefault(); go({ room: 'observatory' }); }}>Reading observatory ↗</a></div>
        <p className="marginalia-year-note">{yearSessions.length ? `You have kept ${yearSessions.length} reading sessions this year. Every quiet return counts.` : 'A new year is a blank page. Your archive will begin with the next reading session.'}</p>
        <div className="marginalia-tags"><span>{prefs.mode} appearance</span>{favAuthors.map((a) => <span key={a}>♡ {a}</span>)}{themes.map((t) => <span key={t}>{t}</span>)}</div>
      </section>
      <section className="marginalia-panel setting"><span className="eyebrow">Your private reading world</span><h2>Preferences & your data</h2><p>Personalise the paper, type and reading room in Settings. Download a full backup or export your notes in Your data. You can sign out from Account and connections.</p><div className="marginalia-actions"><Button look="line" onClick={() => go({ room: 'settings', id: 'look' })}>Appearance & preferences</Button><Button look="line" onClick={() => go({ room: 'settings', id: 'data' })}>Export / backup</Button><Button look="line" onClick={() => go({ room: 'settings', id: 'account' })}>Account & sync</Button></div></section>
      <p className="marginalia-privacy">Your thoughts belong to you. This profile is private; nothing here is public or searchable.</p>
    </div>
  </Page>;
}

/* ---------- account and connections ---------- */
const REACH: Record<Reach, string> = { checking: 'Looking…', ready: 'Connected', connect: 'Ready to connect', setup: 'Needs setting up', off: 'Not available here' };
function AccountPart() {
  const s = useStatus(), rows: { t: string; r: Reach; d: string }[] = [
    { t: 'Fig', r: s.fig, d: s.fig === 'ready' ? 'Fig can answer questions about what you read.' : 'Fig uses Gemini through a key kept on the server.' },
    { t: 'Google Calendar', r: s.calendar, d: s.calendar === 'ready' ? 'The Almanac can see when you are free.' : s.calendar === 'connect' ? 'Connect it from the Almanac. Nothing is ever added without your yes.' : 'The Almanac plans sessions on this device. Google Calendar is intentionally left disconnected for now.' },
    { t: 'Links', r: s.links, d: s.links === 'ready' ? 'Pages, papers and feeds can be brought in from a link.' : 'Reading a page from its link needs the full app. You can still save a link as a bookmark, or paste its words.' },
    { t: 'Project Gutenberg and Open Library', r: s.books, d: s.books === 'ready' ? 'You can search both from the library.' : 'Searching them needs the full app or a direct connection.' }];
  return <><section className="setting"><Account /></section><Part t="Connections"><ul className="reach">{rows.map((x) => <li key={x.t} className={'is-' + x.r}><span><b>{x.t}</b>{x.d}</span><small>{REACH[x.r]}</small></li>)}</ul>{isPreview && <p className="text-soft">This is the light version of Marginalia, which runs entirely on your device. The setup guide in the project explains how to host the full one.</p>}</Part></>;
}

/* ---------- your data ---------- */
function Data() {
  const books = useAll('books'), marks = useAll('marks'), quotes = useAll('quotes'), sess = useAll('sessions'), [busy, setBusy] = useState(''), [space, setSpace] = useState<{ used: number; of: number; kept: boolean } | null>(null), [sure, setSure] = useState(false), [word, setWord] = useState(''), file = useRef<HTMLInputElement>(null), demo = demoCount(), days = sess.filter((s) => s.demo).length;
  const [size, setSize] = useState<(n: number) => string>(() => (n: number) => String(n)); useEffect(() => { let off = false; void import('../lib/backup').then(async (m) => { const r = await m.room(); if (!off) { setSize(() => m.sizeWord); setSpace(r); } }); return () => { off = true; }; }, [books.length]);
  const save = async () => { setBusy('Packing…'); try { const m = await import('../lib/backup'), z = await m.makeBackup((d, of) => setBusy(`Packing ${d} of ${of}…`)), ok = await saveFile(`Marginalia ${new Date().toISOString().slice(0, 10)}.zip`, z, 'application/zip'); say(ok ? 'Backup saved. Keep it somewhere safe.' : 'This browser would not save the file.', ok ? {} : { kind: 'warn' }); } catch { say('The backup could not be made. There may not be enough memory free; close other apps and try again.', { kind: 'warn' }); } finally { setBusy(''); } };
  const open = async (f?: File) => { if (!f) return; setBusy('Unpacking…'); try { const m = await import('../lib/backup'), r = await m.openBackup(f); say(r.books + r.marks ? `${plural(r.books, 'book')} and ${plural(r.marks, 'mark')} brought in.` : 'Everything in that backup was already here.'); } catch (e) { say((e as Error).message, { kind: 'warn' }); } finally { setBusy(''); } };
  const notes = async () => { const m = await import('../lib/backup'), ok = await saveFile('My margins.md', m.notesDocument(), 'text/markdown;charset=utf-8'); say(ok ? 'Notes saved.' : 'This browser would not save the file.', ok ? {} : { kind: 'warn' }); };
  return <><section className="setting"><p>{plural(books.length, 'book')}, {plural(marks.length, 'mark')} and {plural(quotes.length, 'quotation')} live on this device{space ? `, taking ${size(space.used)}` : ''}. {isDurable() ? 'They are saved as you go.' : 'This browser is not letting Marginalia save anything, which often means a private window. Open it in an ordinary one to keep your work.'}</p>
      <div className="flex flex-wrap gap-2"><Button look="solid" icon="download" disabled={!!busy} onClick={() => void save()}>{busy || 'Save a backup'}</Button><Button icon="upload" disabled={!!busy} onClick={() => file.current?.click()}>Open a backup</Button><Button icon="note" onClick={() => void notes()}>Save all my notes</Button><input ref={file} type="file" accept=".zip,application/zip" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /></div><p className="text-soft">A backup holds your books, marks, boards and themes. Open it on another phone or tablet and everything joins what is already there.</p></section>
    <Part t="Samples">{demo ? <><p>{plural(demo, 'sample book')} moved in so you could look around, with a few marks and some made-up reading days.</p><div className="flex flex-wrap gap-2"><Button onClick={() => { clearSamples(); say('The samples have moved out.'); }}>Move the samples out</Button>{days > 0 && <Button onClick={() => { clearDemoDays(); say('The made-up reading days are gone. The Observatory now shows only yours.'); }}>Only clear the made-up days</Button>}</div></> : <><p>There are no sample books in your town.</p><div><Button onClick={() => void seedSamples().then(() => say('The samples have moved back in.'), () => say('The sample books could not be fetched. Check your connection and try again.', { kind: 'warn' }))}>Bring them back</Button></div></>}</Part>
    <Part t="Start over"><p>Removes every book, mark, quotation and board from this device. Save a backup first if there is anything you might miss.</p><div><Button icon="trash" onClick={() => { setWord(''); setSure(true); }}>Erase everything</Button></div></Part>
    {sure && <Sheet title="Erase everything?" onClose={() => setSure(false)} foot={<><Button onClick={() => setSure(false)}>Keep it</Button><Button look="solid" disabled={word.trim().toLowerCase() !== 'erase'} onClick={() => void eraseEverything().then(() => { setSure(false); go('town'); say('Everything is gone. The street is yours to fill.'); })}>Erase everything</Button></>}><div className="grid gap-4"><p>{plural(all('books').length, 'book')} and {plural(all('marks').length, 'mark')} will be removed from this device. This cannot be undone.</p><Field label="Type “erase” to go ahead"><Input value={word} autoCapitalize="none" onChange={(e) => setWord(e.target.value)} /></Field></div></Sheet>}</>;
}
