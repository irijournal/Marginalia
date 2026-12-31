'use client';
import { isPreview, setStatus } from './platform';
/** Starts the cloud copy if one has been set up. Everything works without it. */
export async function startCloud() {
  try { if (isPreview) await (await import('./cloud-preview')).start(); else await (await import('./cloud-supabase')).start(); }
  catch { setStatus({ cloud: 'off' }); }
}
