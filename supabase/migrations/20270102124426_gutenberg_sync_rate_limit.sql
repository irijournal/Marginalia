create or replace function public.begin_gutenberg_catalog_sync()
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.gutenberg_catalog_state
     set status = 'syncing', started_at = now(), error_message = null
   where singleton = true
     and (status <> 'syncing' or started_at < now() - interval '30 minutes')
     and (started_at is null or started_at < now() - interval '20 hours');
  return found;
end;
$$;
revoke all on function public.begin_gutenberg_catalog_sync() from public, anon, authenticated;
grant execute on function public.begin_gutenberg_catalog_sync() to service_role;
