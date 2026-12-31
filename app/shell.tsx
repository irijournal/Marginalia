'use client';
import dynamic from 'next/dynamic';
/** The world lives in the browser: your shelf is on your device before it is anywhere else. */
export default dynamic(() => import('../src/ui/World'), { ssr: false, loading: () => <p className="hand" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', fontSize: '1.3rem' }}>Lighting the lamps…</p> });
