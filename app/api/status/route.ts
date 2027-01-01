import { NextResponse } from 'next/server';
import { getGoogleConfig, readGoogleSession } from '@/lib/server/google-calendar';
import { noStore } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const [configured, session] = [Boolean(getGoogleConfig()), await readGoogleSession()];
  return NextResponse.json({
    where: 'web',
    fig: 'off',
    links: 'off',
    books: 'off',
    calendar: session ? 'ready' : configured ? 'connect' : 'setup',
    cloud: 'off',
    ...(session ? { account: session.email } : {}),
    ...(!configured ? { note: 'google-config' } : {}),
  }, { headers: noStore });
}
