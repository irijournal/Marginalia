'use client';
import { useState } from 'react';
import { useStatus } from '../lib/platform';
import { signInWithEmail, signOut } from '../lib/cloud-supabase';
import { Button, Input } from './kit';
/** Signing in, and what is being kept where. */
export function Account() {
  const s = useStatus(), [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState('');
  const connect = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); try { await signInWithEmail(email.trim()); setSent(true); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const leave = async () => { setBusy(true); setError(''); try { await signOut(); setSent(false); } catch (x) { setError((x as Error).message); } finally { setBusy(false); } };
  return <><h2>Where your things are kept</h2>
    {s.cloud === 'ready' ? <><p>Your reading records, progress, notes, marks, poems and boards are copied to your private Marginalia space as {s.account || 'your account'}, and stay on this device too.</p><p className="text-soft">Original PDFs, EPUBs and imported book text still live on this device. Keep a backup under “Your data” when moving those files to another device.</p><Button look="line" disabled={busy} onClick={() => void leave()}>{busy ? 'Signing out…' : 'Sign out'}</Button></>
      : <><p>Your books and notes stay on this device until you sign in. A private cloud copy lets you carry your reading records and progress between devices.</p>
        {s.cloud === 'off' ? <p className="text-soft">{s.note || 'Cloud sync is not configured yet.'}</p> : <form className="mt-3 grid max-w-sm gap-2" onSubmit={connect}><label htmlFor="marginalia-email">Email address</label><Input id="marginalia-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /><Button look="solid" type="submit" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Email me a sign-in link'}</Button>{sent && <p className="text-soft" role="status">Check your inbox for the sign-in link. Open it on this device to finish connecting.</p>}</form>}
        {error && <p className="mt-2 text-warn" role="alert">{error}</p>}
      </>}
    </>;
}
