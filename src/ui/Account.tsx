'use client';
import { useState } from 'react';
import { useStatus } from '../lib/platform';
import { signOut } from '../lib/cloud-supabase';
import { Button } from './kit';

/** Shows the signed-in account and where its reading records are kept. */
export function Account() {
  const s = useStatus(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const leave = async () => {
    setBusy(true);
    setError('');
    try { await signOut(); }
    catch (caught) { setError((caught as Error).message || 'Could not sign out. Please try again.'); }
    finally { setBusy(false); }
  };
  return <>
    <h2>Your Marginalia account</h2>
    <p>You are signed in as <b>{s.account || 'your account'}</b>. Your reading records, progress, notes, marks, poems and boards are kept in your private account and on this device.</p>
    <p className="text-soft">Original PDFs, EPUBs and imported book text still live on this device. Keep a backup under “Your data” when moving those files to another device.</p>
    {s.cloud === 'off' && <p className="text-soft">{s.note || 'Cloud sync is paused. Your local copy is still available on this device.'}</p>}
    <Button look="line" disabled={busy} onClick={() => void leave()}>{busy ? 'Signing out…' : 'Sign out'}</Button>
    {error && <p className="mt-2 text-warn" role="alert">{error}</p>}
  </>;
}
