drop index if exists public.gutenberg_books_language_gin;
drop policy if exists "Gutenberg sync state is private" on public.gutenberg_catalog_state;
create policy "Gutenberg sync state is private"
  on public.gutenberg_catalog_state
  for all to anon, authenticated
  using (false) with check (false);
