import { json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export async function GET() {
  const supabase = !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return json({
    where: 'web',
    fig: process.env.GEMINI_API_KEY ? 'ready' : 'setup',
    calendar: 'off',
    links: 'ready',
    books: 'ready',
    cloud: supabase ? 'setup' : 'off',
    note: !supabase ? 'Cloud sync needs Supabase URL and publishable key.' : undefined,
  });
}
