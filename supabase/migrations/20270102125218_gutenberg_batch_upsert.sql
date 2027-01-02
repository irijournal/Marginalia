create or replace function public.upsert_gutenberg_batch(p_books jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare affected integer;
begin
  if jsonb_typeof(p_books) <> 'array' then
    raise exception 'p_books must be a JSON array';
  end if;
  insert into public.gutenberg_books (id, title, authors, subjects, bookshelves, languages, download_count)
  select x.id, x.title, coalesce(x.authors, '{}'::text[]), coalesce(x.subjects, '{}'::text[]),
         coalesce(x.bookshelves, '{}'::text[]), coalesce(x.languages, '{}'::text[]), coalesce(x.download_count, 0)
    from jsonb_to_recordset(p_books) as x(
      id integer, title text, authors text[], subjects text[], bookshelves text[], languages text[], download_count integer
    )
  on conflict (id) do update
    set title = excluded.title, authors = excluded.authors, subjects = excluded.subjects,
        bookshelves = excluded.bookshelves, languages = excluded.languages,
        download_count = excluded.download_count, updated_at = now()
  where (gutenberg_books.title, gutenberg_books.authors, gutenberg_books.subjects,
         gutenberg_books.bookshelves, gutenberg_books.languages, gutenberg_books.download_count)
        is distinct from
        (excluded.title, excluded.authors, excluded.subjects, excluded.bookshelves,
         excluded.languages, excluded.download_count);
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.upsert_gutenberg_batch(jsonb) from public, anon, authenticated;
grant execute on function public.upsert_gutenberg_batch(jsonb) to service_role;
