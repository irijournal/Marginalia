create table if not exists public.gutenberg_books (
  id integer primary key,
  title text not null,
  authors text[] not null default '{}',
  subjects text[] not null default '{}',
  bookshelves text[] not null default '{}',
  languages text[] not null default '{}',
  download_count integer not null default 0,
  search_vector tsvector not null default ''::tsvector,
  subject_vector tsvector not null default ''::tsvector,
  updated_at timestamptz not null default now()
);
create or replace function public.set_gutenberg_search_vectors()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  new.search_vector :=
    setweight(to_tsvector('simple'::regconfig, coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, array_to_string(new.authors, ' ')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, array_to_string(new.subjects, ' ')), 'C') ||
    setweight(to_tsvector('simple'::regconfig, array_to_string(new.bookshelves, ' ')), 'D');
  new.subject_vector :=
    setweight(to_tsvector('simple'::regconfig, array_to_string(new.subjects, ' ')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, array_to_string(new.bookshelves, ' ')), 'B');
  return new;
end;
$$;
revoke all on function public.set_gutenberg_search_vectors() from public, anon, authenticated;
create trigger gutenberg_books_search_vectors
before insert or update of title, authors, subjects, bookshelves on public.gutenberg_books
for each row execute function public.set_gutenberg_search_vectors();

create index if not exists gutenberg_books_search_gin on public.gutenberg_books using gin (search_vector);
create index if not exists gutenberg_books_subject_gin on public.gutenberg_books using gin (subject_vector);
create index if not exists gutenberg_books_language_gin on public.gutenberg_books using gin (languages);
alter table public.gutenberg_books enable row level security;
drop policy if exists "Gutenberg catalogue is publicly searchable" on public.gutenberg_books;
create policy "Gutenberg catalogue is publicly searchable" on public.gutenberg_books for select to anon, authenticated using (true);
grant select on public.gutenberg_books to anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.gutenberg_books from anon, authenticated;
create table if not exists public.gutenberg_catalog_state (
  singleton boolean primary key default true check (singleton),
  status text not null default 'idle' check (status in ('idle', 'syncing', 'ready', 'error')),
  started_at timestamptz, completed_at timestamptz, book_count integer not null default 0, error_message text
);
alter table public.gutenberg_catalog_state enable row level security;
revoke all on public.gutenberg_catalog_state from anon, authenticated;
insert into public.gutenberg_catalog_state (singleton) values (true) on conflict (singleton) do nothing;
create or replace function public.begin_gutenberg_catalog_sync()
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.gutenberg_catalog_state
     set status = 'syncing', started_at = now(), error_message = null
   where singleton = true
     and (status <> 'syncing' or started_at < now() - interval '30 minutes')
     and (completed_at is null or completed_at < now() - interval '20 hours');
  return found;
end;
$$;
revoke all on function public.begin_gutenberg_catalog_sync() from public, anon, authenticated;
grant execute on function public.begin_gutenberg_catalog_sync() to service_role;
create or replace function public.search_gutenberg(
  search_query text, search_subject boolean default false, language_filter text default null,
  result_limit integer default 20, result_offset integer default 0
)
returns table (id integer, title text, author text, subjects text[], languages text[], downloads integer, epub boolean, text boolean)
language sql stable security invoker set search_path = public, pg_temp as $$
  with q as (
    select btrim(left(coalesce(search_query, ''), 180)) as term,
           websearch_to_tsquery('simple', btrim(left(coalesce(search_query, ''), 180))) as tsq
  )
  select b.id, b.title, coalesce(array_to_string(b.authors, ', '), ''), b.subjects, b.languages,
         b.download_count, true, true
    from public.gutenberg_books b cross join q
   where length(q.term) >= 2
     and (language_filter is null or language_filter = any(b.languages))
     and (
       (search_subject and (b.subject_vector @@ q.tsq
         or position(lower(q.term) in lower(array_to_string(b.subjects, ' '))) > 0
         or position(lower(q.term) in lower(array_to_string(b.bookshelves, ' '))) > 0))
       or (not search_subject and (b.search_vector @@ q.tsq
         or position(lower(q.term) in lower(b.title)) > 0
         or position(lower(q.term) in lower(array_to_string(b.authors, ' '))) > 0))
     )
   order by case when search_subject then ts_rank(b.subject_vector, q.tsq)
                 else ts_rank(b.search_vector, q.tsq) end desc,
            b.download_count desc, b.title asc
   limit greatest(1, least(coalesce(result_limit, 20), 50))
   offset greatest(0, least(coalesce(result_offset, 0), 1000));
$$;
revoke all on function public.search_gutenberg(text, boolean, text, integer, integer) from public;
grant execute on function public.search_gutenberg(text, boolean, text, integer, integer) to anon, authenticated;
