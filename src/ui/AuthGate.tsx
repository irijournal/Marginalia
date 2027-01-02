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
    const finish = (nextSession: Session | null, nextError = '') => {
      if (!live || settled) return;
      settled = true;
      window.clearTimeout(timeout);
      setSession(nextSession);
      if (nextError) setError(nextError);
      if (window.location.hash.includes('type=recovery')) setRecovering(true);
      setLoading(false);
    };
    const timeout = window.setTimeout(() => {
      finish(null, 'The sign-in service is taking too long to respond. Check your connection and try again.');
    }, 4000);
    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!live) return;
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
      // A session event can resolve the gate before the initial lookup completes.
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
