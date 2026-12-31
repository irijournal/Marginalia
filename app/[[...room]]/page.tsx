import { notFound } from 'next/navigation';
import Shell from '../shell';

const ROOMS = new Set(['library', 'read', 'poetry', 'collected', 'ideas', 'settings', 'observatory', 'club', 'almanac', 'letterbox', 'town']);
/** Every room is one client-side world; the server only decides whether the address exists. */
export default async function Page({ params }: { params: Promise<{ room?: string[] }> }) { const { room } = await params; if (room && !ROOMS.has(room[0])) notFound(); return <Shell />; }
