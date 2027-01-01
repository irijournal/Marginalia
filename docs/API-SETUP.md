# Marginalia API and connection setup

The non-calendar backend is on branch `feat/non-calendar-backend`. Google Calendar is deliberately excluded.

## Public providers (no API key)

- Project Gutenberg via Gutendex: `GET /api/gutenberg?q=...` or `?topic=...`; download via `GET /api/gutenberg/file?id=...&kind=epub|text`.
- Open Library: `GET /api/openlibrary?q=...`; covers via `GET /api/openlibrary/cover?id=...&size=S|M|L`.
- Article extraction: `POST /api/import` with `{"url":"https://..." }`.
- RSS/Atom: `GET /api/feed?url=...`.
- Random poem feed: `GET /api/poems/random`.

These providers are proxied through the Next.js server. Article and feed URL fetching checks DNS and redirect destinations to block private-network targets. Provider availability and copyright vary; Gutenberg's U.S. rights statement is not a substitute for checking the law where the reader lives.

## Gemini (Fig)

Create a Gemini API key in Google AI Studio and add it as a server-only Vercel environment variable:

```env
GEMINI_API_KEY=your_key
```

Never prefix it with `NEXT_PUBLIC_` and never commit the value. Fig uses `gemini-3.8-flash`. The route streams answers and converts source markers into the citations the Marginalia UI understands.

## Supabase (private cloud sync)

Project: `Marginalia`
Project ref: `qyngnbakqocpjhbmqpfh`
Project URL: `https://qyngnbakqocpjhbmqpfh.supabase.co`

These two variables are already configured in the `marginalia` Vercel project's Preview environment for this branch only; Production is unchanged. Add the same values to any other Vercel project only if it is the one you intend to use:

```env
NEXT_PUBLIC_SUPABASE_URL=https://qyngnbakqocpjhbmqpfh.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Use the project's **publishable** key, not a secret/service-role key. The database schema is tracked in `supabase/migrations/20270101000000_marginalia_private_cloud_records.sql`; it creates `public.marginalia_records` with RLS policies scoped to `auth.uid()`. The separate `20270101000001_restrict_rls_auto_enable_rpc.sql` migration restricts client RPC execution of the existing DDL event-trigger helper. Email magic-link sign-in is exposed under Settings → Account and connections. In Supabase Auth, set the Site URL to the deployed Marginalia origin and add that origin to the allowed redirect URLs.

Cloud sync includes reading records, progress, notes, marks, poems, boards and preferences. Original PDFs, EPUBs and imported book-text blobs remain in IndexedDB on the device; use Marginalia's backup/export to move those files between devices. Blob storage sync is a separate follow-up.

## Verify after setting variables

1. Open the Vercel Preview deployment for this branch.
2. Visit `/api/status`: Fig should be `setup` until `GEMINI_API_KEY` is set; cloud should be `connect` once the two Supabase variables are present.
3. In Settings → Account and connections, request a magic link and open it on the same device.
4. Check that Cloud changes to Connected.
5. Test Gutenberg search, Open Library search, article import and RSS feed from Add books.
