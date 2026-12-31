'use client';
import dynamic from 'next/dynamic';
/** The world lives in the browser: your shelf is on your device before it is anywhere else. */
const Safe = () => import('../src/ui/World').then(async (w) => { const { Guard } = await import('../src/ui/Guard'); const World = w.default; return { default: () => <Guard><World /></Guard> }; });
export default dynamic(Safe, { ssr: false, loading: () => <p className="hand" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', fontSize: '1.3rem' }}>Lighting the lamps…</p> });
