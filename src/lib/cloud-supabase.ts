'use client';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { all, getPrefs, onChange, onPrefs, receive, receivePrefs, switchAccountScope, type Change } from './store';
import { COLLS, type CollName, type Collections } from './types';
import type { Prefs } from './prefs';
import { setStatus } from './platform';

let client: SupabaseClient | undefined;
let started = false;
let userId = '';
let syncEpoch = 0;
let stopChanges: (() => void) | undefined;
let stopPrefs: (() => void) | undefined;
const getClient = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return client ??= createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
};
const row = (collection: string, record_id: string, payload: unknown, updated_at: number, deleted = false) => ({ collection, record_id, payload, updated_at, deleted });
async function writeRows(list: ReturnType<typeof row>[], owner = userId) {
  if (!client || !owner || !list.length) return;
  const batch = list.map((x) => ({ ...x, user_id: owner }));
  const { error } = await client.from('marginalia_records').upsert(batch, { onConflict: 'user_id,collection,record_id' });
  if (error) throw error;
}
async function saveChange(c: Change, owner: string) {
  await writeRows([row(c.coll, c.id, c.rec, c.rec?.up ?? Date.now(), !c.rec)], owner);
}
async function savePreferences(p: Prefs, owner: string) {
  await writeRows([row('_prefs', 'root', p, p.up || Date.now())], owner);
}
async function syncUser(session: Session | null) {
  const epoch = ++syncEpoch;
  if (!session?.user) {
    stopChanges?.(); stopPrefs?.(); stopChanges = undefined; stopPrefs = undefined; userId = '';
    await switchAccountScope(null);
    if (epoch !== syncEpoch) return;
    setStatus({ cloud: 'connect', account: undefined }); return;
  }
  if (userId === session.user.id) return;
  stopChanges?.(); stopPrefs?.(); stopChanges = undefined; stopPrefs = undefined;
  userId = session.user.id;
  const owner = userId;
  await switchAccountScope(owner);
  if (epoch !== syncEpoch || userId !== owner) return;
  setStatus({ cloud: 'checking', account: session.user.email });
  try {
    const { data, error } = await client!.from('marginalia_records').select('collection,record_id,payload,updated_at,deleted');
    if (error) throw error;
    if (epoch !== syncEpoch || userId !== owner) return;
    const remote = new Map<string, any>();
    for (const item of data || []) {
      remote.set(item.collection + '/' + item.record_id, item);
      if (item.collection === '_prefs') {
        if (!item.deleted && item.payload) receivePrefs(item.payload as Prefs);
        continue;
      }
      if (!COLLS.includes(item.collection as CollName)) continue;
      const coll = item.collection as CollName, id = item.record_id;
      if (item.deleted) receive(coll, id, null, Number(item.updated_at));
      else if (item.payload) receive(coll, id, item.payload as Collections[typeof coll]);
    }
    const pending: ReturnType<typeof row>[] = [];
    for (const coll of COLLS) for (const rec of all(coll)) {
      const previous = remote.get(coll + '/' + rec.id);
      if (!previous || Number(previous.updated_at) < rec.up || previous.deleted) pending.push(row(coll, rec.id, rec, rec.up));
    }
    const prefs = getPrefs(), oldPrefs = remote.get('_prefs/root');
    if (!oldPrefs || Number(oldPrefs.updated_at) < prefs.up || oldPrefs.deleted) pending.push(row('_prefs', 'root', prefs, prefs.up || Date.now()));
    for (let i = 0; i < pending.length; i += 100) {
      if (epoch !== syncEpoch || userId !== owner) return;
      await writeRows(pending.slice(i, i + 100), owner);
    }
    if (epoch !== syncEpoch || userId !== owner) return;
    stopChanges = onChange((c) => { void saveChange(c, owner).catch(() => { if (epoch === syncEpoch) setStatus({ cloud: 'off', note: 'Cloud sync paused. Your local copy is safe.' }); }); });
    stopPrefs = onPrefs((p) => { void savePreferences(p, owner).catch(() => { if (epoch === syncEpoch) setStatus({ cloud: 'off', note: 'Cloud sync paused. Your local copy is safe.' }); }); });
    setStatus({ cloud: 'ready', account: session.user.email });
  } catch {
    if (epoch !== syncEpoch) return;
    stopChanges?.(); stopPrefs?.(); stopChanges = undefined; stopPrefs = undefined;
    userId = ''; await switchAccountScope(null);
    if (epoch === syncEpoch) setStatus({ cloud: 'off', account: session.user.email, note: 'Could not sync. Your books remain saved on this device.' });
  }
}
export async function start() {
  if (started) return; started = true;
  const c = getClient();
  if (!c) { setStatus({ cloud: 'off', note: 'Add the Supabase URL and publishable key to enable private sync.' }); return; }
  setStatus({ cloud: 'connect' });
  const { data } = await c.auth.getSession();
  await syncUser(data.session);
  c.auth.onAuthStateChange((_event, session) => { void syncUser(session); });
}
export async function signInWithEmail(email: string) {
  const c = getClient(); if (!c) throw new Error('Supabase is not configured on the hosted app yet.');
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
  if (error) throw error;
}
export async function signOut() {
  const c = getClient(); if (!c) return;
  const { error } = await c.auth.signOut(); if (error) throw error;
}


/** Shared browser client for the entry gate and the private cloud sync. */
export const getAuthClient = () => getClient();

export async function signInWithEmailPassword(email: string, password: string) {
  const c = getClient();
  if (!c) throw new Error('Marginalia sign-in is not configured yet.');
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

export async function signUpWithEmailPassword(email: string, password: string) {
  const c = getClient();
  if (!c) throw new Error('Marginalia sign-in is not configured yet.');
  const { data, error } = await c.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
  return data.session;
}

export async function requestPasswordReset(email: string) {
  const c = getClient();
  if (!c) throw new Error('Marginalia sign-in is not configured yet.');
  const { error } = await c.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw error;
}

export async function updateAccountPassword(password: string) {
  const c = getClient();
  if (!c) throw new Error('Marginalia sign-in is not configured yet.');
  const { error } = await c.auth.updateUser({ password });
  if (error) throw error;
}
