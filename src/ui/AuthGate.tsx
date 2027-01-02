'use client';

import { Suspense, lazy, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getAuthClient, requestPasswordReset, signInWithEmailPassword, signUpWithEmailPassword, updateAccountPassword } from '../lib/cloud-supabase';
import { Guard } from './Guard';

const World = lazy(() => import('./World'));
type Mode = 'signin' | 'signup' | 'forgot';

const pageStyle = {
  minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: '28px 18px',
  position: 'relative' as const, overflow: 'hidden' as const,
  background: '#f1cf42', color: '#213d2d',
  fontFamily: 'Georgia, "Times New Roman", serif',
} as const;

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box' as const,
  border: '2px solid #eadde0',
  borderRadius: 13,
  background: '#fffefa',
  color: '#51465a',
  padding: '14px 15px',
  font: '16px system-ui, sans-serif',
  boxShadow: 'inset 0 2px 5px rgba(120,90,100,.04)',
  outlineOffset: 2,
};

function EntryCard({ children }: { children: ReactNode }) {
  return <main className="marginalia-card" style={{ position: 'relative', width: '100%', maxWidth: 440, padding: '42px 34px 30px', border: '2px solid #e9d9d2', borderRadius: 25, background: '#fffdf8', boxShadow: '0 14px 0 #f1d9d7, 0 24px 60px rgba(100,75,90,.15)', transform: 'rotate(-.5deg)' }}>{children}</main>;
}

function EntryMessage({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p role={error ? 'alert' : 'status'} style={{ margin: '14px 0 0', color: error ? '#9b352e' : '#42664e', font: '14px/1.55 system-ui, sans-serif' }}>{children}</p>;
}

function EntryButton({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return <button type="submit" disabled={disabled} style={{ width: '100%', marginTop: 8, border: 0, borderRadius: 9, padding: '13px 16px', background: disabled ? '#c9c2ca' : 'linear-gradient(135deg, #ff8eaa, #f28b77)', color: 'white', font: '700 15px system-ui, sans-serif', letterSpacing: '.3px', cursor: disabled ? 'wait' : 'pointer', boxShadow: disabled ? 'none' : '0 5px 0 #df7182, 0 9px 18px rgba(223,113,130,.18)', transition: 'transform .15s ease, box-shadow .15s ease' }}>{children}</button>;
}

export function AuthGate() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const client = getAuthClient();
    if (!client) {
      setConfigured(false);
      setLoading(false);
      return;
    }
    setConfigured(true);
    setLoading(true);
    setError('');
    let live = true;
    let settled = false;
    let timeout: number;
    const finish = (nextSession: Session | null, nextError = '') => {
      if (!live || settled) return;
      settled = true;
      window.clearTimeout(timeout);
      setSession(nextSession);
      if (nextError) setError(nextError);
      if (window.location.hash.includes('type=recovery')) setRecovering(true);
      setLoading(false);
    };
    timeout = window.setTimeout(() => {
      finish(null, 'The sign-in service is taking too long to respond. Check your connection and try again.');
    }, 4000);
    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!live) return;
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
      if (nextSession) finish(nextSession);
    });
    void client.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) finish(null, 'We could not check your sign-in. Please try again.');
      else finish(data.session);
    }).catch(() => {
      finish(null, 'The sign-in service could not be reached. Check your connection and try again.');
    });
    return () => {
      live = false;
      window.clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [retryCount]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (recovering) {
        if (password.length < 8) throw new Error('Choose a password with at least 8 characters.');
        if (password !== confirmation) throw new Error('The two passwords do not match.');
        await updateAccountPassword(password);
        setRecovering(false);
        setMode('signin');
        setPassword('');
        setConfirmation('');
        setMessage('Your password has been changed. You can now enter Marginalia.');
      } else if (mode === 'signin') {
        const next = await signInWithEmailPassword(email.trim(), password);
        setSession(next);
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Choose a password with at least 8 characters.');
        if (password !== confirmation) throw new Error('The two passwords do not match.');
        const next = await signUpWithEmailPassword(email.trim(), password);
        if (next) setSession(next);
        else setMessage('Your account has been created. Check your email to confirm the address, then sign in here.');
      } else {
        await requestPasswordReset(email.trim());
        setMessage('If an account exists for that address, a password-reset link is on its way. Check your inbox.');
      }
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : 'Something went wrong. Please try again.';
      setError(mode === 'signin' && !recovering ? 'That email and password combination did not work.' : detail);
    } finally {
      setBusy(false);
    }
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirmation('');
    setMessage('');
    setError('');
  };

  if (loading || configured === null) {
    return <div style={pageStyle}><p style={{ fontStyle: 'italic', fontSize: 20 }}>Opening the front door…</p></div>;
  }

  if (!configured) {
    return <div style={pageStyle}><EntryCard><p style={{ margin: 0, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' }}>Marginalia</p><h1 style={{ margin: '18px 0 10px', fontSize: 31, fontWeight: 500 }}>A little pause at the door</h1><p style={{ font: '15px/1.65 system-ui, sans-serif' }}>Sign-in is not configured for this deployment yet. The library is staying closed until its private account connection is ready.</p></EntryCard></div>;
  }

  if (recovering) {
    return <div style={pageStyle}><EntryCard>
      <p style={{ margin: 0, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' }}>Marginalia · Account recovery</p>
      <h1 style={{ margin: '18px 0 8px', fontSize: 31, fontWeight: 500 }}>Choose a new password</h1>
      <p style={{ margin: '0 0 22px', color: '#667386', font: '14px/1.6 system-ui, sans-serif' }}>A fresh key for your reading world.</p>
      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="new-password" style={{ display: 'block', margin: '0 0 7px', font: '600 13px system-ui, sans-serif' }}>New password</label>
        <input id="new-password" style={inputStyle} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        <label htmlFor="confirm-password" style={{ display: 'block', margin: '16px 0 7px', font: '600 13px system-ui, sans-serif' }}>Confirm password</label>
        <input id="confirm-password" style={inputStyle} type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        <EntryButton disabled={busy}>{busy ? 'Saving…' : 'Set new password'}</EntryButton>
      </form>
      {error && <EntryMessage error>{error}</EntryMessage>}
      {error && !session && <button type="button" onClick={() => setRetryCount((count) => count + 1)} style={{ marginTop: 12, border: '1px solid #9aa9ba', borderRadius: 8, padding: '9px 13px', background: '#fffefa', color: '#314b6c', cursor: 'pointer', font: '600 13px system-ui, sans-serif' }}>Try again</button>}
      {message && <EntryMessage>{message}</EntryMessage>}
      <button type="button" onClick={() => { setRecovering(false); setSession(null); changeMode('signin'); }} style={{ marginTop: 18, border: 0, padding: 0, background: 'none', color: '#314b6c', textDecoration: 'underline', cursor: 'pointer' }}>Back to sign in</button>
    </EntryCard></div>;
  }

  if (session) {
    return <Guard><Suspense fallback={<div style={pageStyle}><p style={{ fontStyle: 'italic', fontSize: 20 }}>Turning the key…</p></div>}><World /></Suspense></Guard>;
  }

  const heading = mode === 'signup' ? 'Make yourself at home' : mode === 'forgot' ? 'Find your way back' : 'Come on in';
  const subtitle = mode === 'signup' ? 'Create your own private Marginalia account.' : mode === 'forgot' ? 'We will send a password-reset link to your email.' : 'Your books, notes and margins are waiting inside.';
  return <div style={pageStyle}>
    <div className="desk-layout">
      <section className="desk-art" aria-label="A little illustrated writing desk">
        <span className="desk-stamp">READ · WRITE · REPEAT</span>
        <div className="desk-copy">
          <div style={{font:'700 11px system-ui,sans-serif',letterSpacing:3,color:'#f1cf42'}}>WELCOME TO YOUR LITTLE WORLD</div>
          <h1>Words are<br/>your kind<br/>of magic.</h1>
          <p>A home for dog-eared books, half-finished thoughts, favourite lines and the words you want to keep.</p>
        </div>
        <svg className="desk-type" viewBox="0 0 520 330" role="img" aria-label="A coral pink vintage typewriter with a note that says writing is the painting of the voice">
          <rect x="146" y="8" width="230" height="116" rx="3" fill="#fff6df" stroke="#243b2b" strokeWidth="5"/>
          <text x="261" y="48" textAnchor="middle" fontSize="20" fontFamily="Georgia" fill="#27372a">writing is the</text><text x="261" y="75" textAnchor="middle" fontSize="20" fontFamily="Georgia" fill="#27372a">painting of the voice</text><text x="320" y="101" fontSize="12" fontFamily="Georgia" fill="#27372a">— Voltaire</text>
          <path d="M85 112 Q260 82 435 112 L462 270 Q455 303 422 308 L97 308 Q62 302 59 270Z" fill="#ef8877" stroke="#243b2b" strokeWidth="6"/>
          <path d="M87 143 Q260 119 432 143 L440 211 Q260 229 78 211Z" fill="#f39a88" stroke="#243b2b" strokeWidth="4"/>
          <text x="260" y="184" textAnchor="middle" fontSize="24" fontWeight="bold" letterSpacing="8" fill="#26392c">ROYAL</text>
          <path d="M79 218 L441 218 L431 281 Q260 302 88 281Z" fill="#202a25" stroke="#243b2b" strokeWidth="4"/>
          <g fill="#fff1d9" stroke="#26392c" strokeWidth="2">{Array.from({length:12},(_,i)=><rect key={i} x={91+i*29} y="231" width="20" height="14" rx="3"/>)}{Array.from({length:11},(_,i)=><rect key={i} x={105+i*29} y="253" width="20" height="14" rx="3"/>)}{Array.from({length:10},(_,i)=><rect key={i} x={120+i*29} y="274" width="20" height="12" rx="3"/>)}</g>
          <path d="M65 296 Q260 322 455 296 L470 315 Q260 341 50 315Z" fill="#dc7668" stroke="#243b2b" strokeWidth="4"/>
        </svg>
        <svg className="desk-frog" viewBox="0 0 150 150" role="img" aria-label="A green frog reading a blue book">
          <path d="M18 142 Q6 83 31 55 Q42 40 56 43 Q73 22 92 43 Q130 48 132 94 L132 150Z" fill="#2d9a59" stroke="#173f2a" strokeWidth="4"/>
          <circle cx="52" cy="48" r="19" fill="#2d9a59" stroke="#173f2a" strokeWidth="4"/><circle cx="98" cy="48" r="19" fill="#2d9a59" stroke="#173f2a" strokeWidth="4"/>
          <circle cx="52" cy="48" r="10" fill="#fff8df"/><circle cx="98" cy="48" r="10" fill="#fff8df"/><circle cx="55" cy="48" r="4" fill="#172d2a"/><circle cx="101" cy="48" r="4" fill="#172d2a"/>
          <path d="M37 89 Q78 66 119 88 L113 121 Q76 136 43 117Z" fill="#2457a4" stroke="#173f2a" strokeWidth="4"/><path d="M43 93 L107 87 M45 102 L110 96 M47 111 L111 105" stroke="#fff3d5" strokeWidth="4"/>
        </svg>
      </section>
      <EntryCard>
        <div aria-hidden="true" style={{position:'absolute',top:17,right:20,fontSize:23,color:'#d97965'}}>✳</div>
        <div aria-hidden="true" style={{display:'flex',alignItems:'center',gap:8,marginBottom:16}}>
          <span style={{display:'inline-grid',placeItems:'center',width:38,height:38,background:'#f4d44b',border:'2px solid #31583e',borderRadius:4,fontSize:22,transform:'rotate(-7deg)'}}>✎</span>
          <span style={{font:'800 11px system-ui,sans-serif',letterSpacing:2,color:'#54704b'}}>MARGINALIA · EST. FOR READERS</span>
        </div>
        <p style={{margin:0,fontSize:12,letterSpacing:1.8,textTransform:'uppercase',color:'#b36c5b'}}>Your own little reading room</p>
        <h1 className="marginalia-title" style={{margin:'14px 0 8px',fontSize:35,lineHeight:1.08,fontWeight:700}}>{heading} <span aria-hidden="true" style={{color:'#d97864'}}>♡</span></h1>
        <p style={{margin:'0 0 23px',color:'#6d7460',font:'14px/1.6 system-ui,sans-serif'}}>{subtitle}</p>
        <form onSubmit={(event) => void submit(event)}>
          <label className="marginalia-label" htmlFor="marginalia-login-email" style={{display:'block',margin:'0 0 7px'}}>✳ Email address</label>
          <input id="marginalia-login-email" className="marginalia-input" style={{...inputStyle,borderRadius:4,border:'1.5px solid #c8c8aa',background:'#fffdf5'}} type="email" autoComplete="email" required value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="you@example.com"/>
          {mode !== 'forgot' && <><label className="marginalia-label" htmlFor="marginalia-login-password" style={{display:'block',margin:'15px 0 7px'}}>♡ Password</label><input id="marginalia-login-password" className="marginalia-input" style={{...inputStyle,borderRadius:4,border:'1.5px solid #c8c8aa',background:'#fffdf5'}} type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={mode==='signup'?8:undefined} required value={password} onChange={(event)=>setPassword(event.target.value)}/></>}
          {mode==='signup' && <><label htmlFor="marginalia-confirm-password" className="marginalia-label" style={{display:'block',margin:'15px 0 7px'}}>Confirm password</label><input id="marginalia-confirm-password" className="marginalia-input" style={{...inputStyle,borderRadius:4,border:'1.5px solid #c8c8aa',background:'#fffdf5'}} type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event)=>setConfirmation(event.target.value)}/></>}
          <EntryButton disabled={busy}>{busy?'One moment…':mode==='signup'?'Create account':mode==='forgot'?'Send reset link':'Sign in'}</EntryButton>
        </form>
        {error && <EntryMessage error>{error}</EntryMessage>}
        {error && !session && <button type="button" onClick={()=>setRetryCount((count)=>count+1)} style={{marginTop:12,border:'1px solid #9aa9ba',borderRadius:5,padding:'9px 13px',background:'#fffefa',color:'#314b6c',cursor:'pointer',font:'600 13px system-ui,sans-serif'}}>Try again</button>}
        {message && <EntryMessage>{message}</EntryMessage>}
        <div style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',gap:12,marginTop:19,font:'13px system-ui,sans-serif'}}>
          {mode==='signin'?<><button type="button" className="marginalia-link" onClick={()=>changeMode('signup')}>Create an account ✿</button><button type="button" className="marginalia-link" onClick={()=>changeMode('forgot')}>Forgot password?</button></>:<button type="button" onClick={()=>changeMode('signin')} style={{border:0,padding:0,background:'none',color:'#2357a0',textDecoration:'underline',cursor:'pointer'}}>Back to sign in</button>}
        </div>
        <p style={{margin:'23px 0 0',paddingTop:15,borderTop:'1px solid #ddd7bd',color:'#78806d',font:'12px/1.6 system-ui,sans-serif'}}>A place for books, quotations & unfinished thoughts. Made with ink, imagination and a little love. ♡</p>
      </EntryCard>
    </div>
  </div>;
}
