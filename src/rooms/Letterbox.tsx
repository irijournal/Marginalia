'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { drop, get, patch, put, setPrefs, useAll, usePrefs } from '../lib/store';
import { addBook, findTwin } from '../lib/books';
import { go } from '../lib/router';
import { openLink } from '../lib/platform';
import { canShare, codeIn, draftBook, letterId, linkTo, mail, openName, pass, seal, sealName, tidyLetter, unseal, whatsapp, type Letter } from '../lib/letters';
import type { Recommendation } from '../lib/types';
import { getAuthClient } from '../lib/cloud-supabase';
import { Front, SolidBook } from '../ui/BookArt';
import { Button, Demo, Empty, Field, Input, Menu, Page, Sheet, TextArea, say, when } from '../ui/kit';

/** Books other people think you should meet. */
export default function Letterbox({ id, sub }: { id?: string; sub?: string }) { return id === 'write' ? <Write code={sub} /> : id === 'in' ? <Arrived key={sub} code={sub} /> : <Box />; }

function Box() {
  const list = useAll('recommendations'), [open, setOpen] = useState<'ask' | 'jot' | 'paste' | null>(null), waiting = list.filter((r) => r.status === 'new').sort((a, b) => b.at - a.at), done = list.filter((r) => r.status !== 'new').sort((a, b) => b.up - a.up);
  return <Page title="Letterbox" lead="Books other people think you should meet." act={<Button look="solid" icon="letterbox" onClick={() => setOpen('ask')}>Ask someone for a book</Button>}>\n    <ReaderExchange />
    {waiting.length ? <div className="letters">{waiting.map((r) => <Paper key={r.id} r={r} />)}</div> : <Empty motif="letter" title="No letters waiting" act={<Button onClick={() => setOpen('ask')}>Ask someone for a book</Button>}>Ask a friend what you should read next. They write it on a small page, without an account, and it arrives here with its own cover.</Empty>}
    <div className="letter-more"><Button icon="pencil" onClick={() => setOpen('jot')}>Write one down yourself</Button><Button look="text" onClick={() => setOpen('paste')}>Paste a letter someone sent</Button></div>
    {done.length > 0 && <section className="mt-8"><div className="index-head"><h2>Answered</h2></div><ul className="answered">{done.map((r) => <Answered key={r.id} r={r} />)}</ul></section>}
    {open === 'ask' && <Ask onClose={() => setOpen(null)} />}{open === 'jot' && <Jot onClose={() => setOpen(null)} />}{open === 'paste' && <Paste onClose={() => setOpen(null)} />}
  </Page>;
}


function ReaderExchange() {
  const p = usePrefs(), client = getAuthClient();
  const [name, setName] = useState(p.name ?? ''), [query, setQuery] = useState(''), [matches, setMatches] = useState<{user_id:string;display_name:string}[]>([]);
  const [selected, setSelected] = useState<{user_id:string;display_name:string}|null>(null), [title,setTitle]=useState(''), [author,setAuthor]=useState(''), [note,setNote]=useState('');
  const [incoming,setIncoming]=useState<any[]>([]), [sent,setSent]=useState<any[]>([]), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  const refresh = async () => {
    if (!client) return;
    const {data:{user}} = await client.auth.getUser(); if (!user) return;
    if (name.trim().length >= 2) await client.from('reader_profiles').upsert({user_id:user.id,display_name:name.trim(),updated_at:new Date().toISOString()});
    const [received, delivered] = await Promise.all([
      client.from('book_recommendations').select('id,title,author,note,created_at,status,sender_id').eq('recipient_id',user.id).order('created_at',{ascending:false}).limit(50),
      client.from('book_recommendations').select('id,title,author,note,created_at,status,recipient_id').eq('sender_id',user.id).order('created_at',{ascending:false}).limit(30)
    ]);
    if (!received.error) setIncoming(received.data ?? []); if (!delivered.error) setSent(delivered.data ?? []);
  };
  useEffect(()=>{ void refresh(); },[name]);
  useEffect(()=>{const timer=setTimeout(async()=>{if(!client||query.trim().length<2){setMatches([]);return;} const {data:{user}}=await client.auth.getUser(); if(!user)return; const {data}=await client.from('reader_profiles').select('user_id,display_name').ilike('display_name',`%${query.trim().replace(/[%_]/g,'')}%`).neq('user_id',user.id).order('display_name').limit(12);setMatches(data??[]);},250);return()=>clearTimeout(timer);},[query]);
  const send=async()=>{if(!client||!selected||!title.trim())return;setBusy(true);setMessage('');try{const {data:{user}}=await client.auth.getUser();if(!user)throw new Error('Please sign in again.');const {error}=await client.from('book_recommendations').insert({sender_id:user.id,recipient_id:selected.user_id,title:title.trim(),author:author.trim(),note:note.trim()});if(error)throw error;setMessage(`Sent to ${selected.display_name}!`);setTitle('');setAuthor('');setNote('');setSelected(null);await refresh();}catch(e){setMessage((e as Error).message||'Could not send this recommendation.');}finally{setBusy(false);}};
  const status=async(id:string,next:'kept'|'passed')=>{if(!client)return;const {error}=await client.from('book_recommendations').update({status:next}).eq('id',id);if(error){setMessage('Could not update this recommendation.');return;}await refresh();};
  return <section className="setting" style={{marginBottom:24}}>
    <h2>Find a reader ✿</h2><p className="text-soft">Look up a Marginalia reader by their display name and send a little book recommendation.</p>
    <Field label="Your display name" hint="This is the name other readers can find. Your email stays private."><Input value={name} maxLength={60} placeholder="The name friends know you by" onChange={e=>{setName(e.target.value);setPrefs({name:e.target.value});}} /></Field>
    <Field label="Find someone by name"><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search readers…" /></Field>
    {matches.length>0&&<div className="stack">{matches.map(m=><Button key={m.user_id} look={selected?.user_id===m.user_id?'solid':'line'} onClick={()=>setSelected(m)}>{m.display_name}</Button>)}</div>}
    {selected&&<div className="stack"><p>Recommend a book to <b>{selected.display_name}</b></p><Field label="Book title"><Input value={title} onChange={e=>setTitle(e.target.value)} maxLength={200}/></Field><Field label="Author"><Input value={author} onChange={e=>setAuthor(e.target.value)} maxLength={120}/></Field><Field label="A little note"><TextArea value={note} onChange={e=>setNote(e.target.value)} maxLength={1200}/></Field><Button look="solid" disabled={!title.trim()||busy} onClick={()=>void send()}>{busy?'Sending…':'Send recommendation'}</Button></div>}
    {message&&<p role="status" className="text-soft">{message}</p>}
    {incoming.length>0&&<div className="stack mt-5"><h3>Books sent to you</h3>{incoming.map(r=><article key={r.id} className="letter"><div className="letter-words"><h2>{r.title}</h2>{r.author&&<p className="letter-by">{r.author}</p>}{r.note&&<p className="letter-why">{r.note}</p>}<p className="letter-from">A fellow Marginalia reader</p>{r.status==='new'?<div className="letter-acts"><Button look="solid" onClick={()=>void status(r.id,'kept')}>Keep it</Button><Button look="text" onClick={()=>void status(r.id,'passed')}>Not now</Button></div>:<p className="text-soft">{r.status==='kept'?'Kept':'Put aside'}</p>}</div></article>)}</div>}
    {sent.length>0&&<div className="stack mt-5"><h3>Your recommendations</h3>{sent.map(r=><p key={r.id} className="text-soft">{r.title} · {r.status==='new'?'Sent':r.status==='kept'?'Kept':'Put aside'}</p>)}</div>}
  </section>;
}
\n/* ---------- a letter ---------- */
async function keep(r: Recommendation) {
  const twin = findTwin(r.title, r.author, r.url); patch('recommendations', r.id, { status: 'kept' }); if (twin) { say(`${twin.title} already lives in your library.`, { act: { t: 'Open it', go: () => go({ room: 'library', id: twin.id }) } }); return; }
  const d = draftBook(r), b = await addBook({ title: r.title, author: r.author, hood: d.hood, design: d.design, about: r.why, kind: 'book', format: 'bookmark', shelves: ['Inbox'], source: { kind: 'friend', url: r.url, note: [r.from && `${r.from} recommended it.`, r.quote && `They like the line “${r.quote}”.`].filter(Boolean).join(' ') } });
  say(`${b.title} is in your inbox, with a cover and a house of its own.`, { act: { t: 'See it', go: () => go({ room: 'library', id: b.id }) } });
}
const passOn = (r: Recommendation) => { patch('recommendations', r.id, { status: 'passed' }); say('Put aside, no harm done.', { act: { t: 'Bring it back', go: () => patch('recommendations', r.id, { status: 'new' }) } }); };
function Paper({ r, big }: { r: Recommendation; big?: boolean }) {
  const b = useMemo(() => draftBook({ title: r.title, author: r.author, why: r.why }), [r.title, r.author, r.why]);
  return <article className="letter"><div className="letter-book"><SolidBook b={b} w={big ? 148 : 116} /></div>
    <div className="letter-words">
      <h2>{r.title}</h2>{r.author && <p className="letter-by">{r.author}</p>}
      {r.why && <p className="letter-why">{r.why}</p>}{r.quote && <blockquote>“{r.quote.replace(/^[“"]|[”"]$/g, '')}”</blockquote>}
      <p className="letter-from">{r.from || 'Someone who did not sign'}{r.demo && <> <Demo /></>}</p>
      <div className="letter-acts"><Button look={big ? 'solid' : 'line'} icon="check" onClick={() => void keep(r)}>Keep it</Button><Button look="text" onClick={() => passOn(r)}>Not now</Button>{r.url && <Button look="text" icon="link" onClick={() => openLink(r.url)}>Their link</Button>}</div>
    </div></article>;
}
function Answered({ r }: { r: Recommendation }) {
  const b = useMemo(() => draftBook({ title: r.title, author: r.author, why: r.why }), [r.title, r.author, r.why]), twin = r.status === 'kept' ? findTwin(r.title, r.author, r.url) : undefined;
  return <li><Front b={twin ?? b} style={{ width: 40, height: 60, flex: 'none' }} /><span><b>{twin ? <button type="button" onClick={() => go({ room: 'library', id: twin.id })}>{r.title}</button> : r.title}</b><small>{[r.from && `From ${r.from}`, r.status === 'kept' ? (twin ? 'kept' : 'kept, since moved out') : 'put aside', when(r.up)].filter(Boolean).join(', ')}</small></span>
    <Menu label={`More for ${r.title}`} small items={[{ t: 'Put it back in the box', icon: 'letterbox', go: () => patch('recommendations', r.id, { status: 'new' }) }, { t: 'Throw the letter away', icon: 'trash', danger: true, go: () => { const was = { ...r }; drop('recommendations', r.id); say('Letter thrown away.', { act: { t: 'Undo', go: () => put('recommendations', was) } }); } }]} /></li>;
}

/* ---------- asking, writing down, pasting ---------- */
function Ways({ text, url, subject, main = 'Send the link', recipient }: { text: string; url: string; subject: string; main?: string; recipient?: string }) {
  const send = async () => { const how = await pass(text, url); if (how === 'copied') say('Copied. Paste it into any chat.'); };
  return <div className="ways"><Button look="solid" icon={canShare() ? 'share' : 'copy'} onClick={() => void send()}>{canShare() ? main : 'Copy the message'}</Button><a className="btn btn-line" href={whatsapp(text, url)} target="_blank" rel="noopener noreferrer">WhatsApp</a><a className="btn btn-line" href={mail(subject, text, url, recipient)}>Email</a></div>;
}
function Ask({ onClose }: { onClose: () => void }) {
  const p = usePrefs(), [name, setName] = useState(p.name ?? ''), [email, setEmail] = useState(''), url = useMemo(() => linkTo('write', sealName(name)), [name]), text = 'Which book should I read next? You can write it here, no account needed:';
  return <Sheet title="Ask someone for a book" onClose={onClose}><div className="stack">
    <p>They open a small page, write down a book and why, and send you a link back. Open that link and the letter lands here.</p>
    <Field label="Your name, as they know you" hint="It goes into the link so they can see who is asking. Leave it empty if you like."><Input value={name} maxLength={60} autoComplete="given-name" onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== p.name && setPrefs({ name: name.trim() })} /></Field>
    <Field label="Their email address" hint="Optional. The Email button opens your mail app with the invitation addressed to them."><Input type="email" inputMode="email" autoComplete="email" placeholder="friend@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
    <p className="message">{text}</p><Ways text={text} url={url} subject="Which book should I read next?" recipient={email.trim()} />
    <p className="text-soft">Nothing is stored on a server. The question and the answer travel inside the links.</p>
  </div></Sheet>;
}
const EMPTY = { title: '', author: '', why: '', quote: '', from: '', url: '' };
function Fields({ l, set, friend }: { l: typeof EMPTY; set: (p: Partial<typeof EMPTY>) => void; friend?: boolean }) {
  const f = (k: keyof typeof EMPTY) => ({ value: l[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });
  return <><Field label="The book"><Input {...f('title')} maxLength={200} data-autofocus placeholder="Its title" /></Field><Field label="Who wrote it"><Input {...f('author')} maxLength={120} /></Field>
    <Field label={friend ? 'Why this one, for them?' : 'What they said about it'}><TextArea {...f('why')} maxLength={1200} className="hand" /></Field>
    {friend && <Field label="A line you like" hint="Only if you remember one. It will be shown as your memory of it."><Input {...f('quote')} maxLength={600} /></Field>}
    <Field label={friend ? 'Your name' : 'Who told you'}><Input {...f('from')} maxLength={60} autoComplete={friend ? 'given-name' : 'off'} /></Field>
    {!friend && <Field label="A link, if there was one"><Input {...f('url')} type="url" inputMode="url" maxLength={500} placeholder="https://" /></Field>}</>;
}
function Jot({ onClose }: { onClose: () => void }) {
  const [l, set] = useState(EMPTY), ok = !!l.title.trim(), save = () => { if (!ok) return; const t = tidyLetter(l); put('recommendations', { id: letterId(t), ...t, status: 'new' }); onClose(); say('Letter added to the box.'); };
  return <Sheet title="Write one down yourself" onClose={onClose} foot={<Button look="solid" disabled={!ok} onClick={save}>Add the letter</Button>}><form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}><p className="text-soft">For a book someone mentioned over tea, before it slips away.</p><Fields l={l} set={(p) => set({ ...l, ...p })} /><button type="submit" hidden /></form></Sheet>;
}
function Paste({ onClose }: { onClose: () => void }) {
  const [t, setT] = useState(''), code = codeIn(t), l = code ? unseal(code) : null;
  return <Sheet title="Paste a letter" onClose={onClose} foot={<Button look="solid" disabled={!l} onClick={() => { onClose(); go({ room: 'letterbox', id: 'in', sub: code }); }}>Open the letter</Button>}><div className="stack"><p>If a letter opened in another browser, copy its whole link and paste it here.</p><Field label="The link"><TextArea value={t} onChange={(e) => setT(e.target.value)} data-autofocus className="break-all" /></Field>{t.trim() && !l && <p role="alert" className="text-warn">No letter in there. Copy the whole link, from https to the last letter.</p>}{l && <p>A letter from {l.from || 'someone'} about {l.title}.</p>}</div></Sheet>;
}

/* ---------- a letter arriving ---------- */
function Arrived({ code }: { code?: string }) {
  const l = useMemo(() => unseal(code), [code]), id = l ? letterId(l) : '', list = useAll('recommendations'), r = list.find((x) => x.id === id), first = useRef(!!l && !get('recommendations', id));
  useEffect(() => { if (l && !get('recommendations', id)) put('recommendations', { id, ...l, status: 'new' }); }, [l, id]);
  if (!l) return <Page title="Letterbox"><Empty motif="letter" title="This letter lost its last page" act={<Button look="solid" onClick={() => go('letterbox')}>Go to the letterbox</Button>}>The link is incomplete, which happens when a chat cuts it short. Ask for it again, or copy the whole link and paste it in the letterbox.</Empty></Page>;
  const back = <Button look="text" onClick={() => go('letterbox')}>Go to the letterbox</Button>;
  return <Page title={first.current ? 'A letter for you' : 'A letter you have opened before'} lead={l.from ? `${l.from} has a book in mind.` : 'Someone has a book in mind.'}>{r?.status === 'new' ? <><Paper r={r} big /><div className="letter-more">{back}</div></> : r && <Empty motif={r.status === 'kept' ? 'house' : 'letter'} title={r.status === 'kept' ? 'Kept' : 'Put aside'} act={back}>{r.status === 'kept' ? `${r.title} is waiting in your inbox shelf.` : 'It stays in the letterbox under Answered, in case you change your mind.'}</Empty>}</Page>;
}

/* ---------- a friend, writing ---------- */
function Write({ code }: { code?: string }) {
  const who = useMemo(() => openName(code), [code]), [l, set] = useState(EMPTY), [slow, setSlow] = useState(EMPTY), [sealed, setSealed] = useState<string>();
  useEffect(() => { const t = setTimeout(() => setSlow(l), 450); return () => clearTimeout(t); }, [l]);
  const b = useMemo(() => draftBook({ title: slow.title.trim(), author: slow.author.trim(), why: slow.why }), [slow.title, slow.author, slow.why]), ok = !!l.title.trim(), them = who || 'them';
  if (sealed) return <Page title="Sealed and ready"><div className="sealed"><Envelope b={b} /><div className="stack"><p className="lead">Send this back to {them}. The letter is inside the link.</p><Ways main="Send the letter" text={`A book for you: ${l.title.trim()}.`} url={linkTo('in', sealed)} subject={`A book for you: ${l.title.trim()}`} /><Button look="text" onClick={() => setSealed(undefined)}>Change something</Button></div></div></Page>;
  return <Page title={who ? `${who} would like a book from you` : 'Someone would like a book from you'} lead="Which one should they read next? The cover draws itself while you write."><form className="writing-desk" onSubmit={(e) => { e.preventDefault(); if (ok) { setSealed(seal(tidyLetter(l))); scrollTo({ top: 0 }); } }}><div className="writing-book"><SolidBook b={b} w={168} /></div><div className="stack"><Fields friend l={l} set={(p) => set({ ...l, ...p })} /><Button look="solid" type="submit" disabled={!ok}>Seal the letter</Button><p className="text-soft">No account, and nothing is stored on a server. You send the letter yourself.</p></div></form></Page>;
}
function Envelope({ b }: { b: ReturnType<typeof draftBook> }) { return <div className="envelope" aria-hidden><Front b={b} eager style={{ width: 118, height: 177 }} /><svg viewBox="0 0 300 170"><path d="M4 6Q80 2 150 5T296 6L295 166Q150 169 5 165Z" fill="var(--lift)" stroke="var(--line)" strokeWidth="2.2" strokeLinejoin="round" /><path d="M5 7Q96 74 150 101Q210 70 295 7M5 164L118 84M295 165L183 84" fill="none" stroke="var(--line)" strokeWidth="1.8" strokeLinecap="round" /><circle cx="150" cy="101" r="18" fill="var(--accent)" stroke="var(--line)" strokeWidth="2" /><text x="150" y="108.5" textAnchor="middle" fontSize="22" fill="var(--accent-ink)" style={{ fontFamily: 'var(--display), serif' }}>M</text></svg></div>; }
