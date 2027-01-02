'use client';

import { Suspense, lazy, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getAuthClient, requestPasswordReset, signInWithEmailPassword, signUpWithEmailPassword, updateAccountPassword } from '../lib/cloud-supabase';
import { Guard } from './Guard';

const World = lazy(() => import('./World'));
type Mode = 'signin' | 'signup' | 'forgot';

const pageStyle = {
  minHeight: '100dvh',
  display: 'grid',
  placeItems: 'center',
  padding: '28px 18px',
  position: 'relative' as const,
  overflow: 'hidden' as const,
  background: 'radial-gradient(circle at 12% 18%, #ffdce8 0 8%, transparent 24%), radial-gradient(circle at 88% 78%, #d8edff 0 9%, transparent 25%), radial-gradient(circle at 80% 10%, #fff0b8 0 7%, transparent 20%), repeating-linear-gradient(0deg, rgba(181,157,127,.07) 0 1px, transparent 1px 28px), #fffaf1',
  color: '#4b4050',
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
    <style>{`
      .marginalia-card:before { content: ''; position: absolute; width: 112px; height: 27px; top: -13px; left: calc(50% - 56px); background: rgba(255,211,126,.72); transform: rotate(-2deg); border-left: 1px dashed rgba(185,135,74,.25); border-right: 1px dashed rgba(185,135,74,.25); }
      .marginalia-sticker { position: absolute; z-index: 2; display: grid; place-items: center; border-radius: 16px; filter: drop-shadow(0 4px 2px rgba(90,70,80,.12)); user-select: none; pointer-events: none; }
      .marginalia-title { font-family: 'Trebuchet MS', 'Comic Sans MS', cursive; color: #51445c; letter-spacing: -.8px; }
      .marginalia-label { color: #6e6171; font: 700 13px system-ui, sans-serif; }
      .marginalia-link { border: 0; padding: 0; background: none; color: #8c668c; text-decoration: underline; text-decoration-style: wavy; text-underline-offset: 3px; cursor: pointer; font: 600 13px system-ui, sans-serif; }
      .marginalia-input:focus { outline: 3px solid #f8d3df; border-color: #e995ad; }
      @media (max-width: 520px) { .marginalia-card { padding: 36px 23px 25px !important; } .marginalia-sticker { transform: scale(.82); } }
    `}</style>
    <div aria-hidden="true" className="marginalia-sticker" style={{ top: '8%', left: 'max(5%, calc(50% - 330px))', fontSize: 42, transform: 'rotate(-13deg)' }}>🌼</div>
    <div aria-hidden="true" className="marginalia-sticker" style={{ top: '13%', right: 'max(5%, calc(50% - 340px))', fontSize: 39, transform: 'rotate(12deg)' }}>🖍️</div>
    <div aria-hidden="true" className="marginalia-sticker" style={{ bottom: '12%', left: 'max(6%, calc(50% - 350px))', fontSize: 38, transform: 'rotate(10deg)' }}>📚</div>
    <div aria-hidden="true" className="marginalia-sticker" style={{ bottom: '10%', right: 'max(6%, calc(50% - 340px))', fontSize: 39, transform: 'rotate(-12deg)' }}>🍓</div>
    <EntryCard>
      <div aria-hidden="true" style={{ position: 'absolute', top: 19, right: 22, fontSize: 25, transform: 'rotate(12deg)' }}>✦</div>
      <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
        <span style={{ display: 'inline-grid', placeItems: 'center', width: 38, height: 38, borderRadius: 13, background: '#fce2e8', fontSize: 22, transform: 'rotate(-8deg)' }}>📖</span>
        <span style={{ font: '700 12px system-ui, sans-serif', letterSpacing: 2, textTransform: 'uppercase', color: '#a47b91' }}>A tiny reading nook</span>
        <span style={{ color: '#efad68', fontSize: 17 }}>✿</span>
      </div>
      <p style={{ margin: 0, fontSize: 13, letterSpacing: 1.7, textTransform: 'uppercase', color: '#a47b91' }}>Marginalia · A reading world</p>
      <h1 className="marginalia-title" style={{ margin: '15px 0 9px', fontSize: 37, lineHeight: 1.13, fontWeight: 700 }}>{heading} <span aria-hidden="true" style={{ display: 'inline-block', fontSize: 25, color: '#f3a6b7', transform: 'rotate(12deg)' }}>♡</span></h1>
      <p style={{ margin: '0 0 25px', color: '#667386', font: '14px/1.6 system-ui, sans-serif' }}>{subtitle}</p>
      <form onSubmit={(event) => void submit(event)}>
        <label className="marginalia-label" htmlFor="marginalia-login-email" style={{ display: 'block', margin: '0 0 7px' }}>✿ Email address</label>
        <input id="marginalia-login-email" className="marginalia-input" style={inputStyle} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
        {mode !== 'forgot' && <>
          <label className="marginalia-label" htmlFor="marginalia-login-password" style={{ display: 'block', margin: '16px 0 7px' }}>♡ Password</label>
          <input id="marginalia-login-password" className="marginalia-input" style={inputStyle} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} />
        </>}
        {mode === 'signup' && <>
          <label htmlFor="marginalia-confirm-password" style={{ display: 'block', margin: '16px 0 7px', font: '600 13px system-ui, sans-serif' }}>Confirm password</label>
          <input id="marginalia-confirm-password" className="marginalia-input" style={inputStyle} type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </>}
        <EntryButton disabled={busy}>{busy ? 'One moment…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Sign in'}</EntryButton>
      </form>
      {error && <EntryMessage error>{error}</EntryMessage>}
      {error && !session && <button type="button" onClick={() => setRetryCount((count) => count + 1)} style={{ marginTop: 12, border: '1px solid #9aa9ba', borderRadius: 8, padding: '9px 13px', background: '#fffefa', color: '#314b6c', cursor: 'pointer', font: '600 13px system-ui, sans-serif' }}>Try again</button>}
      {message && <EntryMessage>{message}</EntryMessage>}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginTop: 20, font: '13px system-ui, sans-serif' }}>
        {mode === 'signin' ? <>
          <button type="button" className="marginalia-link" onClick={() => changeMode('signup')}>Create an account ✿</button>
          <button type="button" className="marginalia-link" onClick={() => changeMode('forgot')}>Forgot password?</button>
        </> : <button type="button" onClick={() => changeMode('signin')} style={{ border: 0, padding: 0, background: 'none', color: '#314b6c', textDecoration: 'underline', cursor: 'pointer' }}>Back to sign in</button>}
      </div>
      <p style={{ margin: '26px 0 0', paddingTop: 17, borderTop: '1px solid #e4e2da', color: '#7a8491', font: '12px/1.6 system-ui, sans-serif' }}>A little corner for books, quotations & unfinished thoughts. Made with a little love and a lot of crayons. ♡</p>
    </EntryCard>
  </div>;
}
