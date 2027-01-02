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
     and case when search_subject then b.subject_vector @@ q.tsq
              else b.search_vector @@ q.tsq end
   order by case when search_subject then ts_rank(b.subject_vector, q.tsq)
                 else ts_rank(b.search_vector, q.tsq) end desc,
            b.download_count desc, b.title asc
   limit greatest(1, least(coalesce(result_limit, 20), 50))
   offset greatest(0, least(coalesce(result_offset, 0), 1000));
$$;
revoke all on function public.search_gutenberg(text, boolean, text, integer, integer) from public;
grant execute on function public.search_gutenberg(text, boolean, text, integer, integer) to anon, authenticated;
