'use client';
import dynamic from 'next/dynamic';
/** Load the account gate first; the reading world is downloaded only after sign-in. */
const Safe = () => import('../src/ui/AuthGate').then((m) => ({ default: m.AuthGate }));
export default dynamic(Safe, { ssr: false, loading: () => <p className="hand" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', fontSize: '1.3rem' }}>Opening the front door…</p> });
