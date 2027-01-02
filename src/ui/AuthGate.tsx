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
  background: 'radial-gradient(ellipse at 15% 10%, #dce9f8 0, transparent 42%), radial-gradient(ellipse at 90% 90%, #f5e7d6 0, transparent 38%), #f7f4ed',
  color: '#26344b',
  fontFamily: 'Georgia, "Times New Roman", serif',
} as const;

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box' as const,
  border: '1px solid #c9d1d9',
  borderRadius: 9,
  background: '#fffefa',
  color: '#243247',
  padding: '13px 14px',
  font: '16px system-ui, sans-serif',
  outlineOffset: 2,
};

function EntryCard({ children }: { children: ReactNode }) {
  return <main style={{ width: '100%', maxWidth: 430, padding: '34px 30px 30px', border: '1px solid #d9d8d1', borderRadius: 18, background: 'rgba(255,254,250,.94)', boxShadow: '0 18px 60px rgba(48,59,76,.12)' }}>{children}</main>;
}

function EntryMessage({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p role={error ? 'alert' : 'status'} style={{ margin: '14px 0 0', color: error ? '#9b352e' : '#42664e', font: '14px/1.55 system-ui, sans-serif' }}>{children}</p>;
}

function EntryButton({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return <button type="submit" disabled={disabled} style={{ width: '100%', marginTop: 8, border: 0, borderRadius: 9, padding: '13px 16px', background: disabled ? '#9eafc2' : '#314b6c', color: 'white', font: '600 15px system-ui, sans-serif', cursor: disabled ? 'wait' : 'pointer' }}>{children}</button>;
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
    <EntryCard>
      <p style={{ margin: 0, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase', color: '#536b86' }}>Marginalia · A reading world</p>
      <h1 style={{ margin: '18px 0 8px', fontSize: 35, lineHeight: 1.12, fontWeight: 500 }}>{heading}</h1>
      <p style={{ margin: '0 0 25px', color: '#667386', font: '14px/1.6 system-ui, sans-serif' }}>{subtitle}</p>
      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="marginalia-login-email" style={{ display: 'block', margin: '0 0 7px', font: '600 13px system-ui, sans-serif' }}>Email address</label>
        <input id="marginalia-login-email" style={inputStyle} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
        {mode !== 'forgot' && <>
          <label htmlFor="marginalia-login-password" style={{ display: 'block', margin: '16px 0 7px', font: '600 13px system-ui, sans-serif' }}>Password</label>
          <input id="marginalia-login-password" style={inputStyle} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} />
        </>}
        {mode === 'signup' && <>
          <label htmlFor="marginalia-confirm-password" style={{ display: 'block', margin: '16px 0 7px', font: '600 13px system-ui, sans-serif' }}>Confirm password</label>
          <input id="marginalia-confirm-password" style={inputStyle} type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </>}
        <EntryButton disabled={busy}>{busy ? 'One moment…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Sign in'}</EntryButton>
      </form>
      {error && <EntryMessage error>{error}</EntryMessage>}
      {error && !session && <button type="button" onClick={() => setRetryCount((count) => count + 1)} style={{ marginTop: 12, border: '1px solid #9aa9ba', borderRadius: 8, padding: '9px 13px', background: '#fffefa', color: '#314b6c', cursor: 'pointer', font: '600 13px system-ui, sans-serif' }}>Try again</button>}
      {message && <EntryMessage>{message}</EntryMessage>}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginTop: 20, font: '13px system-ui, sans-serif' }}>
        {mode === 'signin' ? <>
          <button type="button" onClick={() => changeMode('signup')} style={{ border: 0, padding: 0, background: 'none', color: '#314b6c', textDecoration: 'underline', cursor: 'pointer' }}>Create an account</button>
          <button type="button" onClick={() => changeMode('forgot')} style={{ border: 0, padding: 0, background: 'none', color: '#314b6c', textDecoration: 'underline', cursor: 'pointer' }}>Forgot password?</button>
        </> : <button type="button" onClick={() => changeMode('signin')} style={{ border: 0, padding: 0, background: 'none', color: '#314b6c', textDecoration: 'underline', cursor: 'pointer' }}>Back to sign in</button>}
      </div>
      <p style={{ margin: '26px 0 0', paddingTop: 17, borderTop: '1px solid #e4e2da', color: '#7a8491', font: '12px/1.6 system-ui, sans-serif' }}>A quiet place for books, quotations and unfinished thoughts. Your account keeps your reading records private.</p>
    </EntryCard>
  </div>;
}
