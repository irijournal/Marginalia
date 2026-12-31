'use client';
import { useStatus } from '../lib/platform';
/** Signing in, and what is being kept where. */
export function Account() {
  const s = useStatus();
  return <><h2>Where your things are kept</h2><p>{s.cloud === 'ready' ? `Everything is copied to your private space${s.account ? ` as ${s.account}` : ''}, and stays on this device too.` : 'Everything is kept on this device. To carry it to another one, save a backup under “Your data” and open it there.'}</p>{s.cloud !== 'ready' && s.cloud !== 'checking' && <p className="text-soft">Keeping phone and tablet in step by themselves needs an account, which the full app offers once Supabase is set up.</p>}</>;
}
